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

router = APIRouter(prefix="/api/stripe", tags=["Pagos con Stripe"])

stripe.api_key = os.getenv("STRIPE_SECRET_KEY", "sk_test_placeholder")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
PREMIUM_MONTHLY_PRICE_CENTS = 1000
SUBSCRIPTION_PREFIX = "SUB_"


class PortalRequest(BaseModel):
    usuario_id: int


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


def _activate_premium_subscription(
    db: Session,
    usuario_id: int,
    customer_id: Optional[str] = None,
) -> None:
    usuario = db.query(models.Usuario).filter(models.Usuario.id == usuario_id).first()
    if not usuario:
        return
    usuario.plan_suscripcion = models.PlanSuscripcion.PREMIUM.value
    if customer_id:
        usuario.stripe_customer = customer_id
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

    try:
        return json.loads(payload.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=400, detail="Payload JSON inválido") from exc


@router.post("/create-checkout-session")
def create_checkout_session(app_id: int, comprador_id: int, db: Session = Depends(get_db)):
    aplicacion = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not aplicacion:
        raise HTTPException(status_code=404, detail="App no encontrada")

    comprador = _get_user_or_404(db, comprador_id, detail="Comprador no encontrado")

    try:
        nueva_tx = models.Transaccion(
            monto_pagado=aplicacion.precio_venta,
            estado_pago=models.EstadoPago.PENDIENTE.value,
            aplicacion_id=aplicacion.id,
            comprador_id=comprador.id,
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
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/create-subscription-session")
def create_subscription_session(usuario_id: int, db: Session = Depends(get_db)):
    usuario = _get_user_or_404(db, usuario_id)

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
            success_url=f"{FRONTEND_URL}/perfil?premium=true",
            cancel_url=f"{FRONTEND_URL}/perfil?canceled=true",
            client_reference_id=f"{SUBSCRIPTION_PREFIX}{usuario.id}",
        )
        return {"checkout_url": session.url}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/simulate-upgrade/{usuario_id}")
async def simulate_upgrade(usuario_id: int, db: Session = Depends(get_db)):
    usuario = _get_user_or_404(db, usuario_id)
    usuario.plan_suscripcion = models.PlanSuscripcion.PREMIUM.value
    usuario.stripe_customer = f"cus_simulated_{usuario.id}"
    db.commit()

    await enviar_notificacion(
        db,
        usuario.id,
        "¡Bienvenido a Premium!",
        "Tu suscripción ha sido activada correctamente. Ya puedes subir apps ilimitadas.",
    )
    return {"status": "success", "message": "Usuario actualizado a PREMIUM exitosamente."}


@router.post("/create-portal-session")
def create_portal_session(req: PortalRequest, db: Session = Depends(get_db)):
    usuario = _get_user_or_404(db, req.usuario_id)
    if not usuario.stripe_customer:
        raise HTTPException(
            status_code=400,
            detail="No tienes un registro de facturación en Stripe activo.",
        )

    try:
        session = stripe.billing_portal.Session.create(
            customer=usuario.stripe_customer,
            return_url=f"{FRONTEND_URL}/perfil",
        )
        return {"url": session.url}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/simulate-purchase/{tx_id}")
async def simulate_purchase(tx_id: int, db: Session = Depends(get_db)):
    tx = db.query(models.Transaccion).filter(models.Transaccion.id == tx_id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transacción no encontrada")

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
async def verify_session(session_id: str, db: Session = Depends(get_db)):
    try:
        session = stripe.checkout.Session.retrieve(session_id)
        if session.payment_status == "paid":
            tx_id_str = session.client_reference_id
            if tx_id_str and not tx_id_str.startswith(SUBSCRIPTION_PREFIX):
                tx_id = _parse_int_reference(tx_id_str)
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
                        seller_title="¡Nueva Venta!",
                        seller_message=f"**{buyer_name}** ha comprado tu app '{app_title}'.",
                        buyer_title="¡Compra Exitosa!",
                        buyer_message=f"Ya tienes '{app_title}' en tu biblioteca.",
                        only_if_pending=True,
                    )
            return {"status": "ok", "message": "Sesión verificada y compra confirmada."}
    except Exception as exc:
        return {"status": "error", "message": str(exc)}
    return {"status": "pending"}


@router.post("/webhook")
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    payload = await request.body()
    sig_header = request.headers.get("stripe-signature")
    event = _parse_stripe_webhook_event(payload, sig_header)

    if event.get("type") == "checkout.session.completed":
        session = event.get("data", {}).get("object", {})
        tx_id_str = session.get("client_reference_id")
        if tx_id_str:
            if tx_id_str.startswith(SUBSCRIPTION_PREFIX):
                usuario_id = _parse_int_reference(tx_id_str.replace(SUBSCRIPTION_PREFIX, "", 1))
                if usuario_id is not None:
                    _activate_premium_subscription(db, usuario_id, session.get("customer"))
            else:
                tx_id = _parse_int_reference(tx_id_str)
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

    return {"status": "success"}
