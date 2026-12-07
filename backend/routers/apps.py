import json
import os
import shutil
from typing import List, Optional, Tuple
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
import models
from routers.notificaciones import enviar_notificacion
import schemas
from services import ai_service, code_analyzer
from services.security_service import (
    ensure_owner_or_admin,
    get_current_user,
    get_optional_current_user,
    require_admin,
    require_seller,
)

router = APIRouter(prefix="/api/apps", tags=["Aplicaciones (Marketplace)"])

UPLOADS_IMG = "uploads/images"
UPLOADS_ZIP = "uploads/zips"
LIMITE_BASIC = 5
MAX_APP_IMAGES = 5
ALLOWED_ARCHIVE_EXTENSIONS = (".zip",)
ALLOWED_IMAGE_EXTENSIONS = ("jpg", "jpeg", "png", "webp", "gif")
MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024
ALLOWED_SELLER_STATES = {
    models.EstadoApp.ACTIVA.value,
    models.EstadoApp.INACTIVA.value,
}
ALLOWED_APP_STATES = {
    models.EstadoApp.ACTIVA.value,
    models.EstadoApp.INACTIVA.value,
    models.EstadoApp.EN_REVISION.value,
}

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


def _get_owned_app_or_404(
    db: Session,
    app_id: int,
    current_user: models.Usuario,
) -> models.Aplicacion:
    db_app = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not db_app:
        raise HTTPException(status_code=404, detail="App no encontrada")
    ensure_owner_or_admin(current_user, db_app.vendedor_id)
    return db_app


def _can_download_app(
    db: Session,
    app: models.Aplicacion,
    current_user: models.Usuario,
) -> bool:
    if current_user.rol == models.RolUsuario.ADMIN.value:
        return True
    if app.vendedor_id == current_user.id:
        return True
    return (
        db.query(models.Transaccion)
        .filter(
            models.Transaccion.aplicacion_id == app.id,
            models.Transaccion.comprador_id == current_user.id,
            models.Transaccion.estado_pago == models.EstadoPago.COMPLETADO.value,
        )
        .first()
        is not None
    )


def _resolve_existing_zip_path(url_codigo: Optional[str]) -> Optional[Tuple[str, str]]:
    if not url_codigo:
        return None
    safe_name = os.path.basename(url_codigo)
    if not safe_name:
        return None
    uploads_root = os.path.abspath(UPLOADS_ZIP)
    full_path = os.path.abspath(os.path.join(uploads_root, safe_name))
    if os.path.commonpath([uploads_root, full_path]) != uploads_root or not os.path.isfile(full_path):
        return None
    return full_path, safe_name


def _resolve_zip_path_or_404(url_codigo: Optional[str]) -> Tuple[str, str]:
    if not url_codigo:
        raise HTTPException(status_code=404, detail="Archivo de código no disponible")
    resolved = _resolve_existing_zip_path(url_codigo)
    if not resolved:
        raise HTTPException(status_code=404, detail="Archivo de código no encontrado")
    return resolved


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


def _save_and_validate_zip(upload: UploadFile, zip_filename: str) -> Tuple[str, str, int]:
    saved_path = _save_upload_file(upload, UPLOADS_ZIP, zip_filename)
    try:
        code_analyzer.validate_zip_archive(saved_path)
    except ValueError as exc:
        _remove_stored_file(saved_path)
        raise HTTPException(status_code=400, detail=str(exc))
    checksum_sha256, tamano_bytes = code_analyzer.compute_file_sha256(saved_path)
    return saved_path, checksum_sha256, tamano_bytes


def _validate_image_extension(filename: str) -> str:
    safe_name = os.path.basename(filename)
    if "." not in safe_name:
        raise HTTPException(
            status_code=400,
            detail="Las imágenes deben tener extensión válida (jpg, jpeg, png, webp, gif)",
        )
    img_ext = safe_name.rsplit(".", 1)[-1].lower()
    if img_ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Formato de imagen no permitido. Usa jpg, jpeg, png, webp o gif",
        )
    return img_ext


def _save_app_images(
    imagenes: Optional[List[UploadFile]],
    vendedor_id: int,
) -> Tuple[Optional[str], List[str]]:
    valid_images = [img for img in (imagenes or []) if img and img.filename]
    primary_image = None
    saved_web_paths: List[str] = []

    try:
        os.makedirs(UPLOADS_IMG, exist_ok=True)
        for index, img in enumerate(valid_images[:MAX_APP_IMAGES]):
            img_ext = _validate_image_extension(img.filename)
            payload = img.file.read(MAX_IMAGE_SIZE_BYTES + 1)
            if len(payload) > MAX_IMAGE_SIZE_BYTES:
                raise HTTPException(
                    status_code=400,
                    detail="Cada imagen debe pesar como máximo 5 MB",
                )
            img_filename = f"{vendedor_id}_{uuid.uuid4().hex[:8]}_{index}.{img_ext}"
            file_path = os.path.join(UPLOADS_IMG, img_filename)
            with open(file_path, "wb") as buffer:
                buffer.write(payload)
            web_path = f"/uploads/images/{img_filename}"
            saved_web_paths.append(web_path)
            if index == 0:
                primary_image = web_path
    except HTTPException:
        for web_path in saved_web_paths:
            _remove_stored_file(web_path)
        raise

    return primary_image, saved_web_paths


def _safe_index_app(app: models.Aplicacion) -> None:
    try:
        ai_service.index_app_for_search(
            app.id,
            app.titulo,
            app.descripcion,
            app.tecnologia,
            app.manual_markdown or "",
        )
    except Exception:
        pass


def _serialize_version(version: models.AplicacionVersion) -> dict:
    return {
        "id": version.id,
        "numero_version": version.numero_version,
        "notas_cambio": version.notas_cambio,
        "checksum_sha256": version.checksum_sha256,
        "tamano_bytes": version.tamano_bytes,
        "es_actual": version.es_actual,
        "fecha_creacion": version.fecha_creacion,
    }


def _serialize_quality_audit(audit: Optional[models.AuditoriaCalidad]) -> Optional[dict]:
    if not audit:
        return None
    try:
        hallazgos = json.loads(audit.hallazgos_seguridad_json or "[]")
        if not isinstance(hallazgos, list):
            hallazgos = []
    except (json.JSONDecodeError, TypeError):
        hallazgos = []

    return {
        "id": audit.id,
        "puntaje_total": audit.puntaje_total,
        "complejidad_promedio": float(audit.complejidad_promedio),
        "total_archivos": audit.total_archivos,
        "total_funciones": audit.total_funciones,
        "tiene_readme": audit.tiene_readme,
        "tiene_tests": audit.tiene_tests,
        "tiene_dependencias": audit.tiene_dependencias,
        "hallazgos_seguridad": hallazgos,
        "informe_llm": audit.informe_llm,
        "aprobado_grado_a": audit.aprobado_grado_a,
        "fecha_auditoria": audit.fecha_auditoria,
    }


def _remove_stored_file(url_path: Optional[str]) -> None:
    if not url_path:
        return
    local_path = url_path.lstrip("/")
    if os.path.exists(local_path):
        try:
            os.remove(local_path)
        except OSError:
            pass


def _validate_seller_app_limit(db: Session, vendedor: models.Usuario) -> None:
    if vendedor.plan_suscripcion == models.PlanSuscripcion.PREMIUM.value:
        return
    total_apps = db.query(models.Aplicacion).filter(
        models.Aplicacion.vendedor_id == vendedor.id
    ).count()
    if total_apps >= LIMITE_BASIC:
        raise HTTPException(
            status_code=403,
            detail=f"Plan BÁSICO permite máximo {LIMITE_BASIC} aplicaciones. Actualiza a PREMIUM para subir más.",
        )


def _validate_app_estado_change(
    db_app: models.Aplicacion,
    new_estado: str,
    current_user: models.Usuario,
) -> None:
    is_admin = current_user.rol == models.RolUsuario.ADMIN.value
    if not is_admin and db_app.estado == models.EstadoApp.EN_REVISION.value:
        raise HTTPException(
            status_code=403,
            detail="Solo un administrador puede aprobar una aplicación en revisión.",
        )
    if not is_admin and new_estado not in ALLOWED_SELLER_STATES:
        raise HTTPException(
            status_code=400,
            detail="Solo puedes cambiar el estado entre ACTIVA e INACTIVA.",
        )
    if is_admin and new_estado not in ALLOWED_APP_STATES:
        raise HTTPException(
            status_code=400,
            detail="Estado de aplicación no válido.",
        )


def _serialize_portfolio_app(db: Session, app: models.Aplicacion) -> dict:
    completed_sales = db.query(models.Transaccion).filter(
        models.Transaccion.aplicacion_id == app.id,
        models.Transaccion.estado_pago == models.EstadoPago.COMPLETADO.value,
    ).all()
    ingresos = round(sum(float(tx.monto_pagado) for tx in completed_sales), 2)

    return {
        "id": app.id,
        "titulo": app.titulo,
        "descripcion": app.descripcion,
        "tecnologia": app.tecnologia,
        "precio_venta": float(app.precio_venta),
        "precio_sugerido": float(app.precio_sugerido),
        "url_codigo": app.url_codigo,
        "url_manual": app.url_manual,
        "demo_url": app.demo_url,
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


@router.get("/licenses/verify/{clave}")
def verify_license_key(clave: str, db: Session = Depends(get_db)):
    normalized = clave.strip().upper()
    tx = (
        db.query(models.Transaccion)
        .filter(
            models.Transaccion.clave_licencia == normalized,
            models.Transaccion.estado_pago == models.EstadoPago.COMPLETADO.value,
        )
        .first()
    )
    if not tx or not tx.aplicacion:
        return {
            "valida": False,
            "clave_licencia": normalized,
            "mensaje": "Clave de licencia no encontrada o inactiva.",
        }

    buyer_name = tx.comprador.nombre if tx.comprador else "Comprador"
    masked_buyer = f"{buyer_name[:2]}***" if len(buyer_name) > 2 else "***"
    return {
        "valida": True,
        "clave_licencia": tx.clave_licencia,
        "tipo_licencia": tx.tipo_licencia or "COMERCIAL",
        "fecha_emision": tx.fecha,
        "titular": masked_buyer,
        "aplicacion": {
            "id": tx.aplicacion.id,
            "titulo": tx.aplicacion.titulo,
        },
    }


@router.get("/developer/{seller_id}")
def get_developer_public_profile(seller_id: int, db: Session = Depends(get_db)):
    seller = db.query(models.Usuario).filter(models.Usuario.id == seller_id).first()
    if not seller:
        raise HTTPException(status_code=404, detail="Desarrollador no encontrado")

    active_apps = (
        db.query(models.Aplicacion)
        .filter(
            models.Aplicacion.vendedor_id == seller_id,
            models.Aplicacion.estado == models.EstadoApp.ACTIVA.value,
        )
        .order_by(models.Aplicacion.fecha_publicacion.desc())
        .all()
    )
    rated_scores = [app.promedio_resenas for app in active_apps if app.promedio_resenas > 0]
    promedio_global = round(sum(rated_scores) / len(rated_scores), 1) if rated_scores else 0.0
    apps_grado_a = sum(1 for app in active_apps if app.sello_calidad)

    return {
        "desarrollador": {
            "id": seller.id,
            "nombre": seller.nombre,
            "descripcion": seller.descripcion,
            "foto_url": seller.foto_url,
            "plan_suscripcion": seller.plan_suscripcion,
            "fecha_registro": seller.fecha_registro,
        },
        "metricas": {
            "total_apps": len(active_apps),
            "apps_grado_a": apps_grado_a,
            "promedio_resenas": promedio_global,
        },
        "aplicaciones": [
            {
                "id": app.id,
                "titulo": app.titulo,
                "descripcion": app.descripcion,
                "tecnologia": app.tecnologia,
                "precio_venta": float(app.precio_venta),
                "sello_calidad": bool(app.sello_calidad),
                "promedio_resenas": app.promedio_resenas,
                "imagenes_urls": app.imagenes_urls,
                "imagenes": [
                    {
                        "id": img.id,
                        "url": img.url,
                        "orden": img.orden,
                        "es_principal": img.es_principal,
                    }
                    for img in app.imagenes
                ],
            }
            for app in active_apps
        ],
    }


@router.get("/portfolio/{seller_id}")
def get_portfolio(
    seller_id: int,
    current_user: models.Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_owner_or_admin(current_user, seller_id)
    apps = (
        db.query(models.Aplicacion)
        .filter(models.Aplicacion.vendedor_id == seller_id)
        .order_by(models.Aplicacion.fecha_publicacion.desc())
        .all()
    )
    return [_serialize_portfolio_app(db, app) for app in apps]


@router.get("/{app_id}/structure")
def get_app_structure(
    app_id: int,
    db: Session = Depends(get_db),
):
    app = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Aplicación no encontrada")

    estructura = {
        "total_archivos": 0,
        "tamano_total_bytes": 0,
        "extensiones": {},
        "archivos": [],
    }
    sbom = []
    sandbox_entry = None
    resolved_zip = _resolve_existing_zip_path(app.url_codigo)
    if resolved_zip:
        try:
            estructura = code_analyzer.extract_archive_structure(resolved_zip[0])
        except ValueError:
            pass
        sbom = code_analyzer.extract_sbom_from_zip(resolved_zip[0])
        sandbox_entry = code_analyzer.find_sandbox_entry_in_zip(resolved_zip[0])

    versiones = (
        db.query(models.AplicacionVersion)
        .filter(models.AplicacionVersion.aplicacion_id == app_id)
        .order_by(models.AplicacionVersion.fecha_creacion.desc())
        .all()
    )
    ultima_auditoria = (
        db.query(models.AuditoriaCalidad)
        .filter(models.AuditoriaCalidad.aplicacion_id == app_id)
        .order_by(models.AuditoriaCalidad.fecha_auditoria.desc())
        .first()
    )
    trl = code_analyzer.compute_trl_level(
        has_code=estructura["total_archivos"] > 0,
        has_readme=bool(ultima_auditoria.tiene_readme) if ultima_auditoria else False,
        has_tests=bool(ultima_auditoria.tiene_tests) if ultima_auditoria else False,
        has_deps=bool(sbom) or (bool(ultima_auditoria.tiene_dependencias) if ultima_auditoria else False),
        has_demo=bool(app.demo_url) or bool(sandbox_entry),
        audit_score=ultima_auditoria.puntaje_total if ultima_auditoria else None,
        has_grade_a=bool(app.sello_calidad),
    )

    return {
        "estructura": estructura,
        "versiones": [_serialize_version(version) for version in versiones],
        "ultima_auditoria": _serialize_quality_audit(ultima_auditoria),
        "sbom": sbom,
        "trl": trl,
        "sandbox_disponible": bool(sandbox_entry),
        "sandbox_url": f"/api/apps/{app_id}/sandbox/" if sandbox_entry else None,
    }


def _serve_sandbox_asset(app_id: int, asset_path: str, db: Session) -> Response:
    app = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not app or app.estado != models.EstadoApp.ACTIVA.value:
        raise HTTPException(status_code=404, detail="Sandbox no disponible para esta aplicación")

    resolved_zip = _resolve_existing_zip_path(app.url_codigo)
    if not resolved_zip:
        raise HTTPException(status_code=404, detail="Archivo de aplicación no disponible")

    asset = code_analyzer.read_sandbox_asset_from_zip(resolved_zip[0], asset_path)
    if not asset:
        raise HTTPException(status_code=404, detail="Recurso no encontrado en el sandbox")

    content, media_type = asset
    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Security-Policy": "sandbox allow-scripts allow-forms",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )


@router.get("/{app_id}/sandbox")
@router.get("/{app_id}/sandbox/")
def get_app_sandbox_index(app_id: int, db: Session = Depends(get_db)):
    return _serve_sandbox_asset(app_id, "index.html", db)


@router.get("/{app_id}/sandbox/{asset_path:path}")
def get_app_sandbox_asset(app_id: int, asset_path: str, db: Session = Depends(get_db)):
    return _serve_sandbox_asset(app_id, asset_path, db)


@router.post("/{app_id}/inquiries")
async def create_customization_inquiry(
    app_id: int,
    payload: schemas.InquiryCreate,
    current_user: models.Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    app = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Aplicación no encontrada")

    budget_part = (
        f" | Presupuesto estimado: {payload.presupuesto_estimado.strip()}"
        if payload.presupuesto_estimado and payload.presupuesto_estimado.strip()
        else ""
    )
    message_text = (
        f"**{current_user.nombre}** ({current_user.correo}) solicitó personalización para "
        f"'{app.titulo}'{budget_part}: {payload.mensaje.strip()}"
    )
    await enviar_notificacion(
        db,
        app.vendedor_id,
        "Solicitud de Personalización",
        message_text,
    )
    return {
        "status": "sent",
        "message": "Tu solicitud fue enviada al desarrollador.",
    }


@router.get("/{app_id}/download")
def download_app_code(
    app_id: int,
    current_user: models.Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    app = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Aplicación no encontrada")

    if not _can_download_app(db, app, current_user):
        raise HTTPException(
            status_code=403,
            detail="No tienes permiso para descargar esta aplicación",
        )

    full_path, safe_name = _resolve_zip_path_or_404(app.url_codigo)
    return FileResponse(
        path=full_path,
        filename=safe_name,
        media_type="application/octet-stream",
    )


@router.get("/{app_id}", response_model=schemas.AplicacionResponse)
def view_app_detail(
    app_id: int,
    request: Request,
    current_user: Optional[models.Usuario] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    app = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Aplicación no encontrada")

    resolved_user_id = current_user.id if current_user else None
    _record_unique_visit(db, app, request, resolved_user_id)
    return app


@router.post("/", response_model=schemas.AplicacionResponse, status_code=201)
async def upload_new_app(
    titulo: str = Form(...),
    descripcion: str = Form(...),
    tecnologia: str = Form(...),
    precio_venta: float = Form(...),
    categoria_id: int = Form(...),
    vendedor_id: Optional[int] = Form(None),
    demo_url: Optional[str] = Form(None),
    numero_version: str = Form("1.0.0"),
    notas_cambio: Optional[str] = Form(None),
    codigo_zip: UploadFile = File(...),
    imagenes: List[UploadFile] = File(default=[]),
    current_user: models.Usuario = Depends(require_seller),
    db: Session = Depends(get_db),
):
    resolved_seller_id = current_user.id
    _validate_seller_app_limit(db, current_user)
    zip_ext = _validate_archive_extension(
        codigo_zip.filename,
        "El archivo de código debe ser .zip",
    )

    zip_filename = f"{resolved_seller_id}_{uuid.uuid4().hex[:8]}.{zip_ext}"
    saved_zip_path, checksum_sha256, tamano_bytes = _save_and_validate_zip(
        codigo_zip,
        zip_filename,
    )
    try:
        primary_image, all_image_paths = _save_app_images(imagenes, resolved_seller_id)
    except HTTPException:
        _remove_stored_file(saved_zip_path)
        raise

    resolved_version = (numero_version or "").strip() or "1.0.0"
    new_app = models.Aplicacion(
        titulo=titulo,
        descripcion=descripcion,
        tecnologia=tecnologia,
        precio_sugerido=precio_venta,
        precio_venta=precio_venta,
        url_codigo=f"/uploads/zips/{zip_filename}",
        url_manual=primary_image,
        demo_url=demo_url,
        imagenes_urls=",".join(all_image_paths),
        vendedor_id=resolved_seller_id,
        categoria_id=categoria_id,
        estado=models.EstadoApp.EN_REVISION.value,
    )
    db.add(new_app)
    db.flush()
    for idx, web_path in enumerate(all_image_paths):
        db.add(
            models.AplicacionImagen(
                aplicacion_id=new_app.id,
                url=web_path,
                orden=idx,
                es_principal=(idx == 0),
            )
        )
    db.add(
        models.AplicacionVersion(
            aplicacion_id=new_app.id,
            numero_version=resolved_version,
            url_codigo=new_app.url_codigo,
            notas_cambio=notas_cambio or "Versión inicial",
            checksum_sha256=checksum_sha256,
            tamano_bytes=tamano_bytes,
            es_actual=True,
        )
    )
    db.commit()
    db.refresh(new_app)
    _safe_index_app(new_app)
    return new_app


@router.put("/{app_id}", response_model=schemas.AplicacionResponse)
def update_app(
    app_id: int,
    app_update: schemas.AplicacionUpdate,
    seller_id: Optional[int] = Query(None),
    current_user: models.Usuario = Depends(require_seller),
    db: Session = Depends(get_db),
):
    db_app = _get_owned_app_or_404(db, app_id, current_user)

    if app_update.titulo is not None:
        db_app.titulo = app_update.titulo
    if app_update.descripcion is not None:
        db_app.descripcion = app_update.descripcion
    if app_update.precio_venta is not None:
        db_app.precio_venta = app_update.precio_venta
    if app_update.tecnologia is not None:
        db_app.tecnologia = app_update.tecnologia
    if app_update.demo_url is not None:
        db_app.demo_url = app_update.demo_url
    if app_update.estado is not None:
        _validate_app_estado_change(db_app, app_update.estado, current_user)
        db_app.estado = app_update.estado
    if app_update.manual_markdown is not None:
        db_app.manual_markdown = app_update.manual_markdown

    db.commit()
    db.refresh(db_app)
    _safe_index_app(db_app)
    return db_app


@router.post("/{app_id}/update-zip", response_model=schemas.AplicacionResponse)
async def update_app_zip(
    app_id: int,
    seller_id: Optional[int] = Form(None),
    numero_version: Optional[str] = Form(None),
    notas_cambio: Optional[str] = Form(None),
    codigo_zip: UploadFile = File(...),
    current_user: models.Usuario = Depends(require_seller),
    db: Session = Depends(get_db),
):
    db_app = _get_owned_app_or_404(db, app_id, current_user)
    zip_ext = _validate_archive_extension(
        codigo_zip.filename,
        "El archivo debe ser .zip",
    )

    zip_filename = f"{db_app.vendedor_id}_{uuid.uuid4().hex[:8]}_v2.{zip_ext}"
    _, checksum_sha256, tamano_bytes = _save_and_validate_zip(codigo_zip, zip_filename)
    new_url_codigo = f"/uploads/zips/{zip_filename}"

    existing_count = (
        db.query(models.AplicacionVersion)
        .filter(models.AplicacionVersion.aplicacion_id == app_id)
        .count()
    )
    db.query(models.AplicacionVersion).filter(
        models.AplicacionVersion.aplicacion_id == app_id,
        models.AplicacionVersion.es_actual == True,
    ).update({"es_actual": False})

    resolved_version = (
        numero_version.strip()
        if numero_version and numero_version.strip()
        else f"1.{max(existing_count, 1)}.0"
    )
    db.add(
        models.AplicacionVersion(
            aplicacion_id=db_app.id,
            numero_version=resolved_version,
            url_codigo=new_url_codigo,
            notas_cambio=notas_cambio or "Actualización de código fuente",
            checksum_sha256=checksum_sha256,
            tamano_bytes=tamano_bytes,
            es_actual=True,
        )
    )

    db_app.url_codigo = new_url_codigo
    db_app.sello_calidad = False
    db_app.fecha_actualizacion = models.utc_now()
    db.commit()
    db.refresh(db_app)

    _safe_index_app(db_app)
    await _notify_buyers_of_new_version(db, db_app)
    return db_app


@router.patch("/{app_id}/toggle", response_model=schemas.AplicacionResponse)
def toggle_app_estado(
    app_id: int,
    seller_id: Optional[int] = Query(None),
    current_user: models.Usuario = Depends(require_seller),
    db: Session = Depends(get_db),
):
    db_app = _get_owned_app_or_404(db, app_id, current_user)

    if (
        db_app.estado == models.EstadoApp.EN_REVISION.value
        and current_user.rol != models.RolUsuario.ADMIN.value
    ):
        raise HTTPException(
            status_code=403,
            detail="La aplicación está en revisión y debe ser aprobada por un administrador.",
        )

    if db_app.estado == models.EstadoApp.ACTIVA.value:
        db_app.estado = models.EstadoApp.INACTIVA.value
    else:
        db_app.estado = models.EstadoApp.ACTIVA.value

    db.commit()
    db.refresh(db_app)
    return db_app


@router.delete("/{app_id}")
def delete_app(
    app_id: int,
    seller_id: Optional[int] = Query(None),
    current_user: models.Usuario = Depends(require_seller),
    db: Session = Depends(get_db),
):
    db_app = _get_owned_app_or_404(db, app_id, current_user)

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
def seed_categorias(
    current_user: models.Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
):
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
    current_user: models.Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = await request.json()
    motivo = data.get("motivo")
    descripcion = data.get("descripcion")

    app = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="App no encontrada")

    nuevo_reporte = models.Reporte(
        aplicacion_id=app_id,
        usuario_id=current_user.id,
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

    admins = (
        db.query(models.Usuario)
        .filter(models.Usuario.rol == models.RolUsuario.ADMIN.value)
        .all()
    )
    for admin in admins:
        await enviar_notificacion(
            db,
            admin.id,
            "Nuevo reporte de aplicación",
            f"Se reportó '{app.titulo}' por: {motivo}.",
        )

    return {"status": "ok", "message": "Reporte enviado exitosamente."}
