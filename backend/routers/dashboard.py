import calendar

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from database import get_db
import models
from services.security_service import (
    ensure_owner_or_admin,
    get_current_user,
    require_seller,
)

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard (Compras y Ventas)"])


def _serialize_purchase(transaccion: models.Transaccion) -> dict:
    download_endpoint = f"/api/apps/{transaccion.aplicacion.id}/download"
    return {
        "id_transaccion": transaccion.id,
        "monto": float(transaccion.monto_pagado),
        "fecha": transaccion.fecha,
        "estado": transaccion.estado_pago,
        "clave_licencia": transaccion.clave_licencia,
        "tipo_licencia": transaccion.tipo_licencia or "COMERCIAL",
        "aplicacion": {
            "id": transaccion.aplicacion.id,
            "titulo": transaccion.aplicacion.titulo,
            "url_codigo": download_endpoint if transaccion.aplicacion.url_codigo else None,
            "download_url": download_endpoint,
            "url_manual": transaccion.aplicacion.url_manual,
        },
    }


def _serialize_sale(transaccion: models.Transaccion, app_titulo: str) -> dict:
    buyer_name = transaccion.comprador.nombre if transaccion.comprador else "Desconocido"
    return {
        "id_venta": transaccion.id,
        "fecha": transaccion.fecha,
        "monto": float(transaccion.monto_pagado),
        "app_titulo": app_titulo,
        "comprador": buyer_name,
    }


def _build_monthly_sales(ventas: list) -> list:
    mensuales = {month: 0.0 for month in range(1, 13)}
    for venta in ventas:
        if venta.fecha:
            mensuales[venta.fecha.month] = round(
                mensuales[venta.fecha.month] + float(venta.monto_pagado),
                2,
            )
    return [
        {"name": calendar.month_abbr[month], "Ventas": amount}
        for month, amount in mensuales.items()
    ]


def _build_top_apps(ventas: list) -> list:
    ingresos_por_app = {}
    for venta in ventas:
        if not venta.aplicacion:
            continue
        titulo = venta.aplicacion.titulo
        ingresos_por_app[titulo] = round(
            ingresos_por_app.get(titulo, 0.0) + float(venta.monto_pagado),
            2,
        )

    top_sorted = sorted(ingresos_por_app.items(), key=lambda item: item[1], reverse=True)[:3]
    return [{"name": app_name, "Ingresos": amount} for app_name, amount in top_sorted]


def _build_sales_by_category(ventas: list) -> list:
    ingresos_por_categoria = {}
    for venta in ventas:
        if not venta.aplicacion:
            continue
        categoria_nombre = (
            venta.aplicacion.categoria.nombre if venta.aplicacion.categoria else "Sin categoría"
        )
        ingresos_por_categoria[categoria_nombre] = round(
            ingresos_por_categoria.get(categoria_nombre, 0.0) + float(venta.monto_pagado),
            2,
        )

    return [
        {"name": categoria, "value": amount}
        for categoria, amount in ingresos_por_categoria.items()
    ]


@router.get("/compras/{comprador_id}")
def ver_mis_compras(
    comprador_id: int,
    current_user: models.Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_owner_or_admin(current_user, comprador_id)
    transacciones = db.query(models.Transaccion).filter(
        models.Transaccion.comprador_id == comprador_id,
        models.Transaccion.estado_pago == models.EstadoPago.COMPLETADO.value,
    ).all()
    compras = []
    updated_keys = False
    for transaccion in transacciones:
        if not transaccion.aplicacion:
            continue
        if not transaccion.clave_licencia:
            transaccion.clave_licencia = models.generate_license_key()
            updated_keys = True
        compras.append(_serialize_purchase(transaccion))
    if updated_keys:
        db.commit()
    return compras


@router.get("/ventas/{vendedor_id}")
def ver_mis_ventas(
    vendedor_id: int,
    current_user: models.Usuario = Depends(require_seller),
    db: Session = Depends(get_db),
):
    ensure_owner_or_admin(current_user, vendedor_id)
    aplicaciones = db.query(models.Aplicacion).filter(
        models.Aplicacion.vendedor_id == vendedor_id
    ).all()

    ventas_totales = 0.0
    historial = []

    for app in aplicaciones:
        transacciones = db.query(models.Transaccion).filter(
            models.Transaccion.aplicacion_id == app.id,
            models.Transaccion.estado_pago == models.EstadoPago.COMPLETADO.value,
        ).all()

        for transaccion in transacciones:
            ventas_totales = round(ventas_totales + float(transaccion.monto_pagado), 2)
            historial.append(_serialize_sale(transaccion, app.titulo))

    total_visitas = sum(app.visitas or 0 for app in aplicaciones)
    tasa_conversion = (
        round((len(historial) / total_visitas) * 100, 1)
        if total_visitas > 0
        else 0.0
    )

    return {
        "ventas_totales": ventas_totales,
        "cantidad_ventas": len(historial),
        "total_visitas": total_visitas,
        "tasa_conversion": tasa_conversion,
        "historial": sorted(historial, key=lambda item: item["fecha"], reverse=True),
    }


@router.get("/metricas/{vendedor_id}")
def metricas_avanzadas(
    vendedor_id: int,
    current_user: models.Usuario = Depends(require_seller),
    db: Session = Depends(get_db),
):
    ensure_owner_or_admin(current_user, vendedor_id)
    aplicaciones = db.query(models.Aplicacion).filter(
        models.Aplicacion.vendedor_id == vendedor_id
    ).all()
    app_ids = [app.id for app in aplicaciones]

    if not app_ids:
        return {"ventas_mensuales": [], "top_apps": [], "ventas_por_categoria": []}

    ventas = db.query(models.Transaccion).filter(
        models.Transaccion.aplicacion_id.in_(app_ids),
        models.Transaccion.estado_pago == models.EstadoPago.COMPLETADO.value,
    ).all()

    return {
        "ventas_mensuales": _build_monthly_sales(ventas),
        "top_apps": _build_top_apps(ventas),
        "ventas_por_categoria": _build_sales_by_category(ventas),
    }
