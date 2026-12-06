from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
import models
from routers.auth import hash_password

router = APIRouter(prefix="/api/admin", tags=["Administración"])

DEFAULT_ADMIN_EMAIL = "admin@nexusapp.com"
DEFAULT_ADMIN_PASSWORD = "admin123"


def verify_admin(admin_id: int, db: Session) -> models.Usuario:
    admin = db.query(models.Usuario).filter(models.Usuario.id == admin_id).first()
    if not admin or admin.rol != models.RolUsuario.ADMIN.value:
        raise HTTPException(
            status_code=403,
            detail="Acceso denegado. Se requiere rol de Administrador.",
        )
    return admin


def _serialize_admin_user(usuario: models.Usuario) -> dict:
    return {
        "id": usuario.id,
        "nombre": usuario.nombre,
        "correo": usuario.correo,
        "rol": usuario.rol,
        "plan_suscripcion": usuario.plan_suscripcion,
        "fecha_registro": usuario.fecha_ultima_actividad,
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


@router.get("/stats")
def get_dashboard_stats(admin_id: int, db: Session = Depends(get_db)):
    verify_admin(admin_id, db)

    total_usuarios = db.query(models.Usuario).count()
    total_vendedores = db.query(models.Usuario).filter(
        models.Usuario.rol == models.RolUsuario.VENDEDOR.value
    ).count()
    total_compradores = db.query(models.Usuario).filter(
        models.Usuario.rol == models.RolUsuario.COMPRADOR.value
    ).count()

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
    }


@router.get("/apps")
def get_all_apps(admin_id: int, db: Session = Depends(get_db)):
    verify_admin(admin_id, db)
    return db.query(models.Aplicacion).order_by(models.Aplicacion.fecha_publicacion.desc()).all()


@router.get("/usuarios")
def get_all_users(admin_id: int, db: Session = Depends(get_db)):
    verify_admin(admin_id, db)
    usuarios = db.query(models.Usuario).order_by(models.Usuario.id.desc()).all()
    return [_serialize_admin_user(usuario) for usuario in usuarios]


@router.put("/apps/{app_id}/sello")
def toggle_sello_calidad(app_id: int, admin_id: int, db: Session = Depends(get_db)):
    verify_admin(admin_id, db)
    app = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="App no encontrada")

    app.sello_calidad = not bool(app.sello_calidad)
    db.commit()
    db.refresh(app)
    return {"message": "Sello de calidad actualizado", "sello_calidad": app.sello_calidad}


@router.get("/reportes")
def get_all_reports(admin_id: int, db: Session = Depends(get_db)):
    verify_admin(admin_id, db)
    reportes = db.query(models.Reporte).order_by(models.Reporte.fecha_creacion.desc()).all()
    return [_serialize_admin_report(reporte) for reporte in reportes]


@router.put("/reportes/{reporte_id}/estado")
def update_report_status(reporte_id: int, estado: str, admin_id: int, db: Session = Depends(get_db)):
    verify_admin(admin_id, db)
    reporte = db.query(models.Reporte).filter(models.Reporte.id == reporte_id).first()
    if not reporte:
        raise HTTPException(status_code=404, detail="Reporte no encontrado")

    reporte.estado = estado
    db.commit()
    return {"message": "Estado del reporte actualizado", "estado": estado}


@router.post("/init-admin")
def init_admin(db: Session = Depends(get_db)):
    admin = db.query(models.Usuario).filter(models.Usuario.correo == DEFAULT_ADMIN_EMAIL).first()
    if admin:
        return {"message": "Admin ya existe", "email": admin.correo}

    new_admin = models.Usuario(
        nombre="Super Admin",
        correo=DEFAULT_ADMIN_EMAIL,
        password_hash=hash_password(DEFAULT_ADMIN_PASSWORD),
        rol=models.RolUsuario.ADMIN.value,
    )
    db.add(new_admin)
    db.commit()
    return {
        "message": "Admin creado exitosamente",
        "email": DEFAULT_ADMIN_EMAIL,
        "password": DEFAULT_ADMIN_PASSWORD,
    }
