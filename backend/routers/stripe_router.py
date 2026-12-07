import json
import os
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session
import stripe

from database import get_db
import models
from routers.notificaciones import enviar_notificacion
import schemas
from services.security_service import ensure_owner_or_admin, get_current_user, require_buyer

router = APIRouter(prefix="/api/stripe", tags=["Pagos con Stripe"])

stripe.api_key = os.getenv("STRIPE_SECRET_KEY", "sk_test_placeholder")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
PREMIUM_MONTHLY_PRICE_CENTS = 1000
SUBSCRIPTION_PREFIX = "SUB_"


class PortalRequest(BaseModel):
    usuario_id: Optional[int] = None


def _get_user_or_404(db: Session, usuario_id: int, detail: str = "Usuario no encontrado") -> models.Usuario:
    usuario = db.query(models.Usuario).filter(models.Usuario.id == usuario_id).first()
    if not usuario:
        raise HTTPException(status_code=404, detail=detail)
    return usuario


def _parse_int_reference(raw_value: Optional[str]) -> Optional[int]:
    if not raw_value:
        return None
    try:
        return int(raw_value)
    except ValueError:
        return None


def _session_field(session, key: str):
    if isinstance(session, dict):
        return session.get(key)
    return getattr(session, key, None)


def _ensure_simulation_enabled() -> None:
    if os.getenv("ENABLE_PAYMENT_SIMULATION", "false").lower() != "true":
        raise HTTPException(status_code=403, detail="Simulación de pagos deshabilitada")


def _upsert_active_subscription(
    db: Session,
    usuario_id: int,
    stripe_subscription_id: Optional[str] = None,
) -> models.Suscripcion:
    suscripcion = None
    if stripe_subscription_id:
        suscripcion = (
            db.query(models.Suscripcion)
            .filter(models.Suscripcion.stripe_subscription_id == stripe_subscription_id)
            .first()
        )
    if not suscripcion:
        suscripcion = (
            db.query(models.Suscripcion)
            .filter(
                models.Suscripcion.usuario_id == usuario_id,
                models.Suscripcion.estado == models.EstadoSuscripcion.ACTIVA.value,
            )
            .order_by(models.Suscripcion.id.desc())
            .first()
        )

    if suscripcion:
        suscripcion.usuario_id = usuario_id
        suscripcion.plan = models.PlanSuscripcion.PREMIUM.value
        suscripcion.estado = models.EstadoSuscripcion.ACTIVA.value
        suscripcion.cancelar_al_final = False
        if stripe_subscription_id:
            suscripcion.stripe_subscription_id = stripe_subscription_id
    else:
        suscripcion = models.Suscripcion(
            usuario_id=usuario_id,
            plan=models.PlanSuscripcion.PREMIUM.value,
            estado=models.EstadoSuscripcion.ACTIVA.value,
            stripe_subscription_id=stripe_subscription_id,
            cancelar_al_final=False,
        )
        db.add(suscripcion)

    return suscripcion


def _activate_premium_subscription(
    db: Session,
    usuario_id: int,
    customer_id: Optional[str] = None,
    stripe_subscription_id: Optional[str] = None,
) -> Optional[models.Usuario]:
    usuario = db.query(models.Usuario).filter(models.Usuario.id == usuario_id).first()
    if not usuario:
        return None
    usuario.plan_suscripcion = models.PlanSuscripcion.PREMIUM.value
    if customer_id:
        usuario.stripe_customer = customer_id
    _upsert_active_subscription(db, usuario.id, stripe_subscription_id)
    db.commit()
    return usuario


def _handle_subscription_deleted(db: Session, subscription_obj: dict) -> None:
    stripe_sub_id = subscription_obj.get("id")
    customer_id = subscription_obj.get("customer")

    suscripcion = None
    if stripe_sub_id:
        suscripcion = (
            db.query(models.Suscripcion)
            .filter(models.Suscripcion.stripe_subscription_id == stripe_sub_id)
            .first()
        )

    usuario = None
    if suscripcion:
        suscripcion.estado = models.EstadoSuscripcion.CANCELADA.value
        usuario = db.query(models.Usuario).filter(models.Usuario.id == suscripcion.usuario_id).first()
    elif customer_id:
        usuario = db.query(models.Usuario).filter(models.Usuario.stripe_customer == customer_id).first()
        if usuario:
            active_sub = (
                db.query(models.Suscripcion)
                .filter(
                    models.Suscripcion.usuario_id == usuario.id,
                    models.Suscripcion.estado == models.EstadoSuscripcion.ACTIVA.value,
                )
                .order_by(models.Suscripcion.id.desc())
                .first()
            )
            if active_sub:
                active_sub.estado = models.EstadoSuscripcion.CANCELADA.value

    if not usuario and not suscripcion:
        return

    db.flush()

    if usuario:
        other_active = (
            db.query(models.Suscripcion)
            .filter(
                models.Suscripcion.usuario_id == usuario.id,
                models.Suscripcion.estado == models.EstadoSuscripcion.ACTIVA.value,
            )
            .first()
        )
        if not other_active:
            usuario.plan_suscripcion = models.PlanSuscripcion.BASICO.value

    db.commit()


async def _complete_purchase_transaction(
    db: Session,
    tx: models.Transaccion,
    seller_title: str,
    seller_message: str,
    buyer_title: str,
    buyer_message: str,
    only_if_pending: bool = True,
) -> None:
    if only_if_pending and tx.estado_pago != models.EstadoPago.PENDIENTE.value:
        return

    tx.estado_pago = models.EstadoPago.COMPLETADO.value
    if not tx.clave_licencia:
        tx.clave_licencia = models.generate_license_key()
    db.commit()

    if tx.aplicacion:
        await enviar_notificacion(db, tx.aplicacion.vendedor_id, seller_title, seller_message)
    await enviar_notificacion(db, tx.comprador_id, buyer_title, buyer_message)

    interaccion = models.HistorialInteraccion(
        usuario_id=tx.comprador_id,
        aplicacion_id=tx.aplicacion_id,
        tipo_accion="compra",
        peso=models.PESOS_INTERACCION.get("compra", 5),
    )
    db.add(interaccion)
    db.commit()


def _parse_stripe_webhook_event(payload: bytes, sig_header: Optional[str]) -> dict:
    endpoint_secret = os.getenv("STRIPE_WEBHOOK_SECRET")
    if endpoint_secret:
        try:
            return stripe.Webhook.construct_event(payload, sig_header, endpoint_secret)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Firma de webhook inválida: {exc}") from exc

    if os.getenv("APP_ENV", "development").lower() != "development":
        raise HTTPException(
            status_code=503,
            detail="Webhook de Stripe no configurado en este entorno",
        )

    try:
        return json.loads(payload.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=400, detail="Payload JSON inválido") from exc


@router.post("/create-checkout-session")
def create_checkout_session(
    app_id: int,
    comprador_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_buyer),
):
    aplicacion = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not aplicacion:
        raise HTTPException(status_code=404, detail="App no encontrada")
    if aplicacion.estado != models.EstadoApp.ACTIVA.value:
        raise HTTPException(status_code=400, detail="La aplicación no está disponible para compra")
    if float(aplicacion.precio_venta) <= 0:
        raise HTTPException(status_code=400, detail="El precio de venta debe ser mayor a cero")

    try:
        nueva_tx = models.Transaccion(
            monto_pagado=aplicacion.precio_venta,
            estado_pago=models.EstadoPago.PENDIENTE.value,
            aplicacion_id=aplicacion.id,
            comprador_id=current_user.id,
        )
        db.add(nueva_tx)
        db.commit()
        db.refresh(nueva_tx)

        precio_centavos = round(float(aplicacion.precio_venta) * 100)
        session = stripe.checkout.Session.create(
            payment_method_types=["card"],
            line_items=[
                {
                    "price_data": {
                        "currency": "bob",
                        "product_data": {
                            "name": aplicacion.titulo,
                            "description": f"Compra de aplicación: {aplicacion.titulo}",
                        },
                        "unit_amount": precio_centavos,
                    },
                    "quantity": 1,
                }
            ],
            mode="payment",
            success_url=f"{FRONTEND_URL}/compras?success=true&session_id={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"{FRONTEND_URL}/app/{aplicacion.id}?canceled=true",
            client_reference_id=str(nueva_tx.id),
        )

        nueva_tx.stripe_session_id = session.id
        db.commit()
        return {"checkout_url": session.url}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/create-subscription-session")
def create_subscription_session(
    usuario_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    try:
        session = stripe.checkout.Session.create(
            payment_method_types=["card"],
            line_items=[
                {
                    "price_data": {
                        "currency": "usd",
                        "product_data": {
                            "name": "Plan Premium",
                            "description": "Suscripción Premium para subir apps ilimitadas",
                        },
                        "unit_amount": PREMIUM_MONTHLY_PRICE_CENTS,
                        "recurring": {"interval": "month"},
                    },
                    "quantity": 1,
                }
            ],
            mode="subscription",
            success_url=f"{FRONTEND_URL}/perfil?premium=true&session_id={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"{FRONTEND_URL}/perfil?canceled=true",
            client_reference_id=f"{SUBSCRIPTION_PREFIX}{current_user.id}",
        )
        return {"checkout_url": session.url}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/subscription", response_model=Optional[schemas.SuscripcionResponse])
def get_active_subscription(
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    return (
        db.query(models.Suscripcion)
        .filter(
            models.Suscripcion.usuario_id == current_user.id,
            models.Suscripcion.estado == models.EstadoSuscripcion.ACTIVA.value,
        )
        .order_by(models.Suscripcion.fecha_inicio.desc(), models.Suscripcion.id.desc())
        .first()
    )


@router.post("/simulate-upgrade/{usuario_id}")
async def simulate_upgrade(
    usuario_id: int,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    _ensure_simulation_enabled()
    ensure_owner_or_admin(current_user, usuario_id)
    usuario = _get_user_or_404(db, usuario_id)

    _activate_premium_subscription(
        db=db,
        usuario_id=usuario.id,
        customer_id=f"cus_simulated_{usuario.id}",
    )

    await enviar_notificacion(
        db,
        usuario.id,
        "¡Bienvenido a Premium!",
        "Tu suscripción ha sido activada correctamente. Ya puedes subir apps ilimitadas.",
    )
    return {"status": "success", "message": "Usuario actualizado a PREMIUM exitosamente."}


@router.post("/create-portal-session")
def create_portal_session(
    req: Optional[PortalRequest] = None,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    if req and req.usuario_id is not None:
        ensure_owner_or_admin(current_user, req.usuario_id)

    if not current_user.stripe_customer:
        raise HTTPException(
            status_code=400,
            detail="No tienes un registro de facturación en Stripe activo.",
        )

    try:
        session = stripe.billing_portal.Session.create(
            customer=current_user.stripe_customer,
            return_url=f"{FRONTEND_URL}/perfil",
        )
        return {"url": session.url}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/simulate-purchase/{tx_id}")
async def simulate_purchase(
    tx_id: int,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    _ensure_simulation_enabled()
    tx = db.query(models.Transaccion).filter(models.Transaccion.id == tx_id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transacción no encontrada")
    ensure_owner_or_admin(current_user, tx.comprador_id)

    buyer_name = tx.comprador.nombre if tx.comprador else "Un comprador"
    app_title = tx.aplicacion.titulo if tx.aplicacion else "tu aplicación"

    await _complete_purchase_transaction(
        db=db,
        tx=tx,
        seller_title="¡Nueva Venta!",
        seller_message=f"**{buyer_name}** ha comprado tu app '{app_title}' por Bs. {tx.monto_pagado}.",
        buyer_title="¡Compra Exitosa!",
        buyer_message=f"Ya tienes '{app_title}' en tu biblioteca. ¡Ve a Mis Compras para descargarla!",
        only_if_pending=False,
    )
    return {"status": "success", "message": "Compra simulada exitosamente."}


@router.post("/verify-session/{session_id}")
async def verify_session(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    try:
        session = stripe.checkout.Session.retrieve(session_id)
        if _session_field(session, "payment_status") == "paid":
            ref_id = _session_field(session, "client_reference_id")
            if ref_id and ref_id.startswith(SUBSCRIPTION_PREFIX):
                user_id = _parse_int_reference(ref_id.replace(SUBSCRIPTION_PREFIX, "", 1))
                if user_id is None:
                    raise HTTPException(status_code=400, detail="Referencia de suscripción inválida")
                ensure_owner_or_admin(current_user, user_id)
                usuario = _activate_premium_subscription(
                    db=db,
                    usuario_id=user_id,
                    customer_id=_session_field(session, "customer"),
                    stripe_subscription_id=_session_field(session, "subscription"),
                )
                if not usuario:
                    raise HTTPException(status_code=404, detail="Usuario no encontrado")
                await enviar_notificacion(
                    db,
                    user_id,
                    "¡Bienvenido a Premium!",
                    "Tu suscripción ha sido activada correctamente. Ya puedes subir apps ilimitadas.",
                )
                return {"status": "ok", "message": "Sesión verificada y suscripción activada."}

            if ref_id:
                tx_id = _parse_int_reference(ref_id)
                tx = (
                    db.query(models.Transaccion).filter(models.Transaccion.id == tx_id).first()
                    if tx_id is not None
                    else None
                )
                if tx:
                    ensure_owner_or_admin(current_user, tx.comprador_id)
                    buyer_name = tx.comprador.nombre if tx.comprador else "Un comprador"
                    app_title = tx.aplicacion.titulo if tx.aplicacion else "tu aplicación"
                    await _complete_purchase_transaction(
                        db=db,
                        tx=tx,
                        seller_title="¡Nueva Venta!",
                        seller_message=f"**{buyer_name}** ha comprado tu app '{app_title}'.",
                        buyer_title="¡Compra Exitosa!",
                        buyer_message=f"Ya tienes '{app_title}' en tu biblioteca.",
                        only_if_pending=True,
                    )
            return {"status": "ok", "message": "Sesión verificada y compra confirmada."}
    except HTTPException:
        raise
    except Exception as exc:
        return {"status": "error", "message": str(exc)}
    return {"status": "pending"}


@router.post("/webhook")
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    payload = await request.body()
    sig_header = request.headers.get("stripe-signature")
    event = _parse_stripe_webhook_event(payload, sig_header)

    event_type = event.get("type")
    event_object = event.get("data", {}).get("object", {})

    if event_type == "checkout.session.completed":
        ref_id = event_object.get("client_reference_id")
        if ref_id:
            if ref_id.startswith(SUBSCRIPTION_PREFIX):
                usuario_id = _parse_int_reference(ref_id.replace(SUBSCRIPTION_PREFIX, "", 1))
                if usuario_id is not None:
                    _activate_premium_subscription(
                        db=db,
                        usuario_id=usuario_id,
                        customer_id=event_object.get("customer"),
                        stripe_subscription_id=event_object.get("subscription"),
                    )
            else:
                tx_id = _parse_int_reference(ref_id)
                tx = (
                    db.query(models.Transaccion).filter(models.Transaccion.id == tx_id).first()
                    if tx_id is not None
                    else None
                )
                if tx:
                    buyer_name = tx.comprador.nombre if tx.comprador else "Un comprador"
                    app_title = tx.aplicacion.titulo if tx.aplicacion else "tu aplicación"
                    await _complete_purchase_transaction(
                        db=db,
                        tx=tx,
                        seller_title="¡Nueva Venta! 🎉",
                        seller_message=f"**{buyer_name}** ha comprado tu app '{app_title}'.",
                        buyer_title="¡Compra Exitosa! 📦",
                        buyer_message=f"Ya tienes '{app_title}' en tu biblioteca.",
                        only_if_pending=True,
                    )
    elif event_type == "customer.subscription.deleted":
        _handle_subscription_deleted(db, event_object)

    return {"status": "success"}
