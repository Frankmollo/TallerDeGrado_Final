import datetime
import os
import shutil
from typing import List, Optional, Tuple
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
import models
from routers.notificaciones import enviar_notificacion
import schemas

router = APIRouter(prefix="/api/apps", tags=["Aplicaciones (Marketplace)"])

UPLOADS_IMG = "uploads/images"
UPLOADS_ZIP = "uploads/zips"
LIMITE_BASIC = 5
MAX_APP_IMAGES = 5
ALLOWED_ARCHIVE_EXTENSIONS = (".zip", ".rar")

CATEGORIAS_SEED = [
    {"nombre": "Gestión Empresarial", "descripcion": "Sistemas ERP, CRM, contabilidad", "icono": "fa-briefcase"},
    {"nombre": "Inventario y Ventas", "descripcion": "Control de stock y punto de venta", "icono": "fa-boxes"},
    {"nombre": "Salud y Farmacia", "descripcion": "Clínicas, farmacias, médicos", "icono": "fa-heartbeat"},
    {"nombre": "Educación", "descripcion": "Plataformas académicas y e-learning", "icono": "fa-graduation-cap"},
    {"nombre": "Recursos Humanos", "descripcion": "Nómina, asistencia, RRHH", "icono": "fa-users"},
    {"nombre": "Restaurantes", "descripcion": "Comandas, mesas, delivery", "icono": "fa-utensils"},
    {"nombre": "Logística", "descripcion": "Transporte, rutas, entregas", "icono": "fa-truck"},
    {"nombre": "Otros", "descripcion": "Otras categorías", "icono": "fa-cube"},
]


def _get_owned_app_or_404(db: Session, app_id: int, seller_id: int) -> models.Aplicacion:
    db_app = db.query(models.Aplicacion).filter(
        models.Aplicacion.id == app_id,
        models.Aplicacion.vendedor_id == seller_id,
    ).first()
    if not db_app:
        raise HTTPException(status_code=404, detail="App no encontrada o sin permisos")
    return db_app


def _validate_archive_extension(filename: Optional[str], error_detail: str) -> str:
    if not filename or not filename.lower().endswith(ALLOWED_ARCHIVE_EXTENSIONS):
        raise HTTPException(status_code=400, detail=error_detail)
    safe_name = os.path.basename(filename)
    return safe_name.rsplit(".", 1)[-1].lower()


def _save_upload_file(upload: UploadFile, directory: str, filename: str) -> str:
    os.makedirs(directory, exist_ok=True)
    file_path = os.path.join(directory, filename)
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(upload.file, buffer)
    return file_path


def _save_app_images(
    imagenes: Optional[List[UploadFile]],
    vendedor_id: int,
) -> Tuple[Optional[str], List[str]]:
    valid_images = [img for img in (imagenes or []) if img and img.filename]
    primary_image = None
    saved_web_paths: List[str] = []

    for index, img in enumerate(valid_images[:MAX_APP_IMAGES]):
        safe_name = os.path.basename(img.filename)
        img_ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else "jpg"
        img_filename = f"{vendedor_id}_{uuid.uuid4().hex[:8]}_{index}.{img_ext}"
        _save_upload_file(img, UPLOADS_IMG, img_filename)
        web_path = f"/uploads/images/{img_filename}"
        saved_web_paths.append(web_path)
        if index == 0:
            primary_image = web_path

    return primary_image, saved_web_paths


def _remove_stored_file(url_path: Optional[str]) -> None:
    if not url_path:
        return
    local_path = url_path.lstrip("/")
    if os.path.exists(local_path):
        try:
            os.remove(local_path)
        except OSError:
            pass


def _validate_and_consume_seller_quotas(db: Session, vendedor: models.Usuario) -> None:
    is_premium = vendedor.plan_suscripcion == models.PlanSuscripcion.PREMIUM.value

    if not is_premium:
        total_apps = db.query(models.Aplicacion).filter(
            models.Aplicacion.vendedor_id == vendedor.id
        ).count()
        if total_apps >= LIMITE_BASIC:
            raise HTTPException(
                status_code=403,
                detail=f"Plan BÁSICO permite máximo {LIMITE_BASIC} aplicaciones. Actualiza a PREMIUM para subir más.",
            )

    limit_manuales = 10 if is_premium else 1
    hoy = datetime.datetime.utcnow().date()
    if vendedor.fecha_ultima_actividad:
        last_date = vendedor.fecha_ultima_actividad.date()
        if last_date.month != hoy.month or last_date.year != hoy.year:
            vendedor.manuales_generados_mes = 0

    if vendedor.manuales_generados_mes >= limit_manuales:
        raise HTTPException(
            status_code=403,
            detail=f"Has alcanzado el límite de {limit_manuales} manual(es) autogenerado(s) este mes.",
        )

    vendedor.manuales_generados_mes += 1
    vendedor.fecha_ultima_actividad = datetime.datetime.utcnow()


def _serialize_portfolio_app(db: Session, app: models.Aplicacion) -> dict:
    completed_sales = db.query(models.Transaccion).filter(
        models.Transaccion.aplicacion_id == app.id,
        models.Transaccion.estado_pago == models.EstadoPago.COMPLETADO.value,
    ).all()
    ingresos = sum(tx.monto_pagado for tx in completed_sales)

    return {
        "id": app.id,
        "titulo": app.titulo,
        "descripcion": app.descripcion,
        "tecnologia": app.tecnologia,
        "precio_venta": app.precio_venta,
        "precio_sugerido": app.precio_sugerido,
        "url_codigo": app.url_codigo,
        "url_manual": app.url_manual,
        "imagenes_urls": app.imagenes_urls,
        "estado": app.estado,
        "visitas": app.visitas,
        "sello_calidad": app.sello_calidad,
        "manual_markdown": app.manual_markdown,
        "fecha_publicacion": app.fecha_publicacion,
        "vendedor_id": app.vendedor_id,
        "categoria_id": app.categoria_id,
        "ventas": len(completed_sales),
        "ingresos": ingresos,
    }


def _record_unique_visit(
    db: Session,
    app: models.Aplicacion,
    request: Request,
    usuario_id: Optional[int],
) -> None:
    if usuario_id and usuario_id == app.vendedor_id:
        return

    client_ip = request.client.host if request.client else "unknown"
    visit_query = db.query(models.VisitaApp).filter(models.VisitaApp.aplicacion_id == app.id)
    if usuario_id:
        visit_query = visit_query.filter(models.VisitaApp.usuario_id == usuario_id)
    else:
        visit_query = visit_query.filter(models.VisitaApp.ip_visitante == client_ip)

    if visit_query.first():
        return

    app.visitas += 1
    nueva_visita = models.VisitaApp(
        aplicacion_id=app.id,
        ip_visitante=client_ip if not usuario_id else None,
        usuario_id=usuario_id,
    )
    db.add(nueva_visita)
    db.commit()
    db.refresh(app)


async def _notify_buyers_of_new_version(db: Session, db_app: models.Aplicacion) -> None:
    compras = db.query(models.Transaccion).filter(
        models.Transaccion.aplicacion_id == db_app.id,
        models.Transaccion.estado_pago == models.EstadoPago.COMPLETADO.value,
    ).all()
    seller_name = db_app.vendedor.nombre if db_app.vendedor else "El vendedor"
    notified_buyer_ids = set()

    for compra in compras:
        if compra.comprador_id not in notified_buyer_ids:
            notified_buyer_ids.add(compra.comprador_id)
            await enviar_notificacion(
                db,
                compra.comprador_id,
                "¡Actualización Disponible!",
                f"**{seller_name}** ha subido una nueva versión de '{db_app.titulo}'. ¡Descárgala ahora!",
            )


@router.get("/", response_model=List[schemas.AplicacionResponse])
def explore_marketplace(
    categoria_id: Optional[int] = Query(None),
    q: Optional[str] = Query(None, description="Búsqueda por título"),
    ordering: Optional[str] = Query(
        "fecha_desc",
        description="Ordenamiento (fecha_desc, precio_asc, precio_desc, valoracion_desc)",
    ),
    solo_grado_a: Optional[bool] = Query(False, description="Filtrar solo código verificado"),
    usuario_id: Optional[int] = Query(None, description="ID del usuario actual"),
    db: Session = Depends(get_db),
):
    query = (
        db.query(models.Aplicacion)
        .join(models.Usuario, models.Aplicacion.vendedor_id == models.Usuario.id)
        .filter(models.Aplicacion.estado == models.EstadoApp.ACTIVA.value)
    )
    if categoria_id:
        query = query.filter(models.Aplicacion.categoria_id == categoria_id)
    if q:
        query = query.filter(models.Aplicacion.titulo.ilike(f"%{q}%"))
    if solo_grado_a:
        query = query.filter(models.Aplicacion.sello_calidad == True)

    if ordering == "precio_asc":
        query = query.order_by(models.Aplicacion.precio_venta.asc())
    elif ordering == "precio_desc":
        query = query.order_by(models.Aplicacion.precio_venta.desc())
    elif ordering == "valoracion_desc":
        query = (
            query.outerjoin(models.Resena)
            .group_by(models.Aplicacion.id)
            .order_by(func.avg(models.Resena.estrellas).desc().nullslast())
        )
    else:
        query = query.order_by(models.Aplicacion.fecha_publicacion.desc())

    return query.all()


@router.get("/categorias", response_model=List[schemas.CategoriaResponse])
def get_categorias(db: Session = Depends(get_db)):
    return db.query(models.Categoria).all()


@router.get("/portfolio/{seller_id}")
def get_portfolio(seller_id: int, db: Session = Depends(get_db)):
    apps = (
        db.query(models.Aplicacion)
        .filter(models.Aplicacion.vendedor_id == seller_id)
        .order_by(models.Aplicacion.fecha_publicacion.desc())
        .all()
    )
    return [_serialize_portfolio_app(db, app) for app in apps]


@router.get("/{app_id}", response_model=schemas.AplicacionResponse)
def view_app_detail(
    app_id: int,
    request: Request,
    usuario_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    app = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Aplicación no encontrada")

    _record_unique_visit(db, app, request, usuario_id)
    return app


@router.post("/", response_model=schemas.AplicacionResponse, status_code=201)
async def upload_new_app(
    titulo: str = Form(...),
    descripcion: str = Form(...),
    tecnologia: str = Form(...),
    precio_venta: float = Form(...),
    categoria_id: int = Form(...),
    vendedor_id: int = Form(...),
    codigo_zip: UploadFile = File(...),
    imagenes: List[UploadFile] = File(default=[]),
    db: Session = Depends(get_db),
):
    vendedor = db.query(models.Usuario).filter(models.Usuario.id == vendedor_id).first()
    if not vendedor:
        raise HTTPException(status_code=404, detail="Vendedor no encontrado")

    _validate_and_consume_seller_quotas(db, vendedor)
    zip_ext = _validate_archive_extension(
        codigo_zip.filename,
        "El archivo de código debe ser .zip o .rar",
    )

    zip_filename = f"{vendedor_id}_{uuid.uuid4().hex[:8]}.{zip_ext}"
    _save_upload_file(codigo_zip, UPLOADS_ZIP, zip_filename)
    primary_image, all_image_paths = _save_app_images(imagenes, vendedor_id)

    new_app = models.Aplicacion(
        titulo=titulo,
        descripcion=descripcion,
        tecnologia=tecnologia,
        precio_sugerido=precio_venta,
        precio_venta=precio_venta,
        url_codigo=f"/uploads/zips/{zip_filename}",
        url_manual=primary_image,
        imagenes_urls=",".join(all_image_paths),
        vendedor_id=vendedor_id,
        categoria_id=categoria_id,
        estado=models.EstadoApp.EN_REVISION.value,
    )
    db.add(new_app)
    db.commit()
    db.refresh(new_app)
    return new_app


@router.put("/{app_id}", response_model=schemas.AplicacionResponse)
def update_app(
    app_id: int,
    app_update: schemas.AplicacionUpdate,
    seller_id: int = Query(...),
    db: Session = Depends(get_db),
):
    db_app = _get_owned_app_or_404(db, app_id, seller_id)

    if app_update.titulo is not None:
        db_app.titulo = app_update.titulo
    if app_update.descripcion is not None:
        db_app.descripcion = app_update.descripcion
    if app_update.precio_venta is not None:
        db_app.precio_venta = app_update.precio_venta
    if app_update.tecnologia is not None:
        db_app.tecnologia = app_update.tecnologia
    if app_update.estado is not None:
        db_app.estado = app_update.estado
    if app_update.manual_markdown is not None:
        db_app.manual_markdown = app_update.manual_markdown

    db.commit()
    db.refresh(db_app)
    return db_app


@router.post("/{app_id}/update-zip", response_model=schemas.AplicacionResponse)
async def update_app_zip(
    app_id: int,
    seller_id: int = Form(...),
    codigo_zip: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    db_app = _get_owned_app_or_404(db, app_id, seller_id)
    zip_ext = _validate_archive_extension(
        codigo_zip.filename,
        "El archivo debe ser .zip o .rar",
    )

    zip_filename = f"{seller_id}_{uuid.uuid4().hex[:8]}_v2.{zip_ext}"
    _save_upload_file(codigo_zip, UPLOADS_ZIP, zip_filename)
    _remove_stored_file(db_app.url_codigo)

    db_app.url_codigo = f"/uploads/zips/{zip_filename}"
    db_app.fecha_actualizacion = datetime.datetime.utcnow()
    db.commit()
    db.refresh(db_app)

    await _notify_buyers_of_new_version(db, db_app)
    return db_app


@router.patch("/{app_id}/toggle", response_model=schemas.AplicacionResponse)
def toggle_app_estado(app_id: int, seller_id: int = Query(...), db: Session = Depends(get_db)):
    db_app = _get_owned_app_or_404(db, app_id, seller_id)

    if db_app.estado == models.EstadoApp.ACTIVA.value:
        db_app.estado = models.EstadoApp.INACTIVA.value
    else:
        db_app.estado = models.EstadoApp.ACTIVA.value

    db.commit()
    db.refresh(db_app)
    return db_app


@router.delete("/{app_id}")
def delete_app(app_id: int, seller_id: int = Query(...), db: Session = Depends(get_db)):
    db_app = _get_owned_app_or_404(db, app_id, seller_id)

    tiene_ventas = db.query(models.Transaccion).filter(
        models.Transaccion.aplicacion_id == app_id
    ).count()
    if tiene_ventas > 0:
        raise HTTPException(
            status_code=400,
            detail="No puedes eliminar una app que ya tiene ventas registradas.",
        )

    _remove_stored_file(db_app.url_codigo)
    db.delete(db_app)
    db.commit()
    return {"message": "Aplicación eliminada correctamente"}


@router.post("/admin/seed-categorias")
def seed_categorias(db: Session = Depends(get_db)):
    creadas = 0
    for cat in CATEGORIAS_SEED:
        existe = db.query(models.Categoria).filter(models.Categoria.nombre == cat["nombre"]).first()
        if not existe:
            db.add(models.Categoria(**cat))
            creadas += 1
    db.commit()
    return {"message": f"{creadas} categorías creadas"}


@router.post("/{app_id}/reportar")
async def reportar_aplicacion(
    app_id: int,
    request: Request,
    db: Session = Depends(get_db),
):
    data = await request.json()
    usuario_id = data.get("usuario_id")
    motivo = data.get("motivo")
    descripcion = data.get("descripcion")

    app = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="App no encontrada")

    nuevo_reporte = models.Reporte(
        aplicacion_id=app_id,
        usuario_id=usuario_id,
        motivo=motivo,
        descripcion=descripcion,
    )
    db.add(nuevo_reporte)
    db.commit()

    await enviar_notificacion(
        db,
        app.vendedor_id,
        "Advertencia: App Reportada",
        f"Tu aplicación '{app.titulo}' ha sido reportada por '{motivo}'. Por favor revisa que cumpla los lineamientos.",
    )

    return {"status": "ok", "message": "Reporte enviado exitosamente."}
