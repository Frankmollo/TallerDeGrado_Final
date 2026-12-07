from datetime import timedelta
from typing import List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
import models
from routers.notificaciones import enviar_notificacion
import schemas
from services.security_service import require_admin

router = APIRouter(prefix="/api/admin", tags=["Administración"])

VALID_REPORT_STATES = {"PENDIENTE", "REVISADO", "RESUELTO", "DESCARTADO"}
ACTIVITY_WINDOW_DAYS = 30
AUDIT_LOG_LIMIT = 50


def _record_admin_audit(
    db: Session,
    admin_id: int,
    entidad: str,
    entidad_id: int,
    accion: str,
    motivo: Optional[str] = None,
) -> models.AuditoriaAdmin:
    registro = models.AuditoriaAdmin(
        admin_id=admin_id,
        entidad=entidad,
        entidad_id=entidad_id,
        accion=accion,
        motivo=motivo,
    )
    db.add(registro)
    return registro


def _build_estado_notification(
    app_titulo: str,
    nuevo_estado: str,
    motivo: Optional[str],
) -> Tuple[str, str]:
    motivo_suffix = f" Motivo: {motivo}" if motivo else ""
    if nuevo_estado == models.EstadoApp.ACTIVA.value:
        return (
            "Aplicación aprobada",
            f"Tu aplicación '{app_titulo}' ha sido aprobada y ya está publicada en el marketplace.{motivo_suffix}",
        )
    if nuevo_estado == models.EstadoApp.INACTIVA.value:
        return (
            "Aplicación suspendida",
            f"Tu aplicación '{app_titulo}' fue marcada como inactiva por un administrador.{motivo_suffix}",
        )
    return (
        "Aplicación en revisión",
        f"Tu aplicación '{app_titulo}' fue enviada a revisión por un administrador.{motivo_suffix}",
    )


def _serialize_admin_user(usuario: models.Usuario) -> dict:
    return {
        "id": usuario.id,
        "nombre": usuario.nombre,
        "correo": usuario.correo,
        "rol": usuario.rol,
        "plan_suscripcion": usuario.plan_suscripcion,
        "fecha_registro": usuario.fecha_registro,
        "telefono": usuario.telefono,
        "descripcion": usuario.descripcion,
        "consultas_ia": usuario.consultas_ia,
        "manuales_generados_mes": usuario.manuales_generados_mes,
        "sugerencias_precio_diarias": usuario.sugerencias_precio_diarias,
        "stripe_customer": usuario.stripe_customer,
    }


def _serialize_admin_report(reporte: models.Reporte) -> dict:
    return {
        "id": reporte.id,
        "motivo": reporte.motivo,
        "descripcion": reporte.descripcion,
        "estado": reporte.estado,
        "fecha_creacion": reporte.fecha_creacion,
        "app_id": reporte.aplicacion.id if reporte.aplicacion else None,
        "app_titulo": reporte.aplicacion.titulo if reporte.aplicacion else "Desconocida",
        "usuario_id": reporte.usuario_id,
        "usuario_nombre": reporte.usuario.nombre if reporte.usuario else "Desconocido",
    }


def _serialize_admin_audit(registro: models.AuditoriaAdmin) -> dict:
    return {
        "id": registro.id,
        "admin_id": registro.admin_id,
        "admin_nombre": registro.admin.nombre if registro.admin else "Administrador",
        "entidad": registro.entidad,
        "entidad_id": registro.entidad_id,
        "accion": registro.accion,
        "motivo": registro.motivo,
        "fecha": registro.fecha,
    }


@router.get("/stats")
def get_dashboard_stats(
    db: Session = Depends(get_db),
    _: models.Usuario = Depends(require_admin),
):
    total_usuarios = db.query(models.Usuario).count()
    total_vendedores = db.query(models.Usuario).filter(
        models.Usuario.rol == models.RolUsuario.VENDEDOR.value
    ).count()
    total_compradores = db.query(models.Usuario).filter(
        models.Usuario.rol == models.RolUsuario.COMPRADOR.value
    ).count()

    limite_actividad = models.utc_now() - timedelta(days=ACTIVITY_WINDOW_DAYS)
    usuarios_activos = (
        db.query(models.Usuario)
        .filter(models.Usuario.fecha_ultima_actividad >= limite_actividad)
        .count()
    )
    tasa_actividad = (
        round((usuarios_activos / total_usuarios) * 100, 1)
        if total_usuarios > 0
        else 0.0
    )

    total_apps = db.query(models.Aplicacion).count()
    apps_activas = db.query(models.Aplicacion).filter(
        models.Aplicacion.estado == models.EstadoApp.ACTIVA.value
    ).count()
    apps_revision = db.query(models.Aplicacion).filter(
        models.Aplicacion.estado == models.EstadoApp.EN_REVISION.value
    ).count()

    ingresos_totales = (
        db.query(func.sum(models.Transaccion.monto_pagado))
        .filter(models.Transaccion.estado_pago == models.EstadoPago.COMPLETADO.value)
        .scalar()
        or 0
    )

    apps_grado_a = db.query(models.Aplicacion).filter(
        models.Aplicacion.sello_calidad == True
    ).count()
    total_auditorias = db.query(models.AuditoriaCalidad).count()
    puntaje_promedio_raw = db.query(func.avg(models.AuditoriaCalidad.puntaje_total)).scalar()
    puntaje_promedio_ast = round(float(puntaje_promedio_raw), 1) if puntaje_promedio_raw is not None else 0.0
    consultas_busqueda_ia = int(db.query(func.sum(models.Usuario.consultas_ia)).scalar() or 0)
    mensajes_chat_rag = int(db.query(func.sum(models.Usuario.mensajes_chat_ia)).scalar() or 0)
    manuales_generados = int(db.query(func.sum(models.Usuario.manuales_generados_mes)).scalar() or 0)

    return {
        "usuarios": {
            "total": total_usuarios,
            "vendedores": total_vendedores,
            "compradores": total_compradores,
        },
        "apps": {
            "total": total_apps,
            "activas": apps_activas,
            "en_revision": apps_revision,
        },
        "ingresos_totales": ingresos_totales,
        "tasa_actividad": tasa_actividad,
        "ia": {
            "apps_grado_a": apps_grado_a,
            "total_auditorias": total_auditorias,
            "puntaje_promedio_ast": puntaje_promedio_ast,
            "consultas_busqueda_ia": consultas_busqueda_ia,
            "mensajes_chat_rag": mensajes_chat_rag,
            "manuales_generados": manuales_generados,
        },
    }


@router.get("/apps")
def get_all_apps(
    db: Session = Depends(get_db),
    _: models.Usuario = Depends(require_admin),
):
    return db.query(models.Aplicacion).order_by(models.Aplicacion.fecha_publicacion.desc()).all()


@router.get("/usuarios")
def get_all_users(
    db: Session = Depends(get_db),
    _: models.Usuario = Depends(require_admin),
):
    usuarios = db.query(models.Usuario).order_by(models.Usuario.id.desc()).all()
    return [_serialize_admin_user(usuario) for usuario in usuarios]


@router.put("/apps/{app_id}/estado")
async def update_app_estado(
    app_id: int,
    payload: schemas.AplicacionEstadoUpdate,
    db: Session = Depends(get_db),
    current_admin: models.Usuario = Depends(require_admin),
):
    app = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="App no encontrada")

    app.estado = payload.estado
    _record_admin_audit(
        db,
        admin_id=current_admin.id,
        entidad="aplicacion",
        entidad_id=app.id,
        accion=f"CAMBIO_ESTADO_{payload.estado}",
        motivo=payload.motivo,
    )
    db.commit()
    db.refresh(app)

    titulo_notif, mensaje_notif = _build_estado_notification(
        app.titulo,
        payload.estado,
        payload.motivo,
    )
    await enviar_notificacion(db, app.vendedor_id, titulo_notif, mensaje_notif)
    return {"message": "Estado de aplicación actualizado", "estado": app.estado}


@router.put("/apps/{app_id}/sello")
def toggle_sello_calidad(
    app_id: int,
    db: Session = Depends(get_db),
    current_admin: models.Usuario = Depends(require_admin),
):
    app = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="App no encontrada")

    app.sello_calidad = not bool(app.sello_calidad)
    accion = "OTORGAR_SELLO" if app.sello_calidad else "REVOCAR_SELLO"
    _record_admin_audit(
        db,
        admin_id=current_admin.id,
        entidad="aplicacion",
        entidad_id=app.id,
        accion=accion,
    )
    db.commit()
    db.refresh(app)
    return {"message": "Sello de calidad actualizado", "sello_calidad": app.sello_calidad}


@router.get("/reportes")
def get_all_reports(
    db: Session = Depends(get_db),
    _: models.Usuario = Depends(require_admin),
):
    reportes = db.query(models.Reporte).order_by(models.Reporte.fecha_creacion.desc()).all()
    return [_serialize_admin_report(reporte) for reporte in reportes]


@router.put("/reportes/{reporte_id}/estado")
def update_report_status(
    reporte_id: int,
    estado: str,
    db: Session = Depends(get_db),
    current_admin: models.Usuario = Depends(require_admin),
):
    if estado not in VALID_REPORT_STATES:
        raise HTTPException(status_code=400, detail="Estado de reporte no válido")

    reporte = db.query(models.Reporte).filter(models.Reporte.id == reporte_id).first()
    if not reporte:
        raise HTTPException(status_code=404, detail="Reporte no encontrado")

    reporte.estado = estado
    _record_admin_audit(
        db,
        admin_id=current_admin.id,
        entidad="reporte",
        entidad_id=reporte.id,
        accion=f"REPORTE_{estado}",
    )
    db.commit()
    return {"message": "Estado del reporte actualizado", "estado": estado}


@router.get("/auditoria", response_model=List[schemas.AuditoriaAdminResponse])
def get_admin_audit_logs(
    db: Session = Depends(get_db),
    _: models.Usuario = Depends(require_admin),
):
    registros = (
        db.query(models.AuditoriaAdmin)
        .order_by(models.AuditoriaAdmin.fecha.desc())
        .limit(AUDIT_LOG_LIMIT)
        .all()
    )
    return [_serialize_admin_audit(registro) for registro in registros]
