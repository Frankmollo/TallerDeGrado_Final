import json
import os
import re
from typing import Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from pywebpush import WebPushException, webpush
from sqlalchemy.orm import Session

from database import get_db
import models
from services.security_service import (
    authenticate_websocket_token,
    ensure_owner_or_admin,
    get_current_user,
)

router = APIRouter(prefix="/api/notificaciones", tags=["Notificaciones"])

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
DEFAULT_VAPID_EMAIL = "mailto:admin@uagrm.edu.bo"
MAX_NOTIFICATIONS_LIMIT = 50


class ConnectionManager:
    def __init__(self) -> None:
        self.active_connections: Dict[int, WebSocket] = {}

    async def connect(self, websocket: WebSocket, user_id: int) -> None:
        await websocket.accept()
        self.active_connections[user_id] = websocket

    def disconnect(self, user_id: int, websocket: Optional[WebSocket] = None) -> None:
        current = self.active_connections.get(user_id)
        if current is None:
            return
        if websocket is None or current is websocket:
            del self.active_connections[user_id]

    async def send_personal_message(self, message: str, user_id: int) -> None:
        websocket = self.active_connections.get(user_id)
        if not websocket:
            return
        try:
            await websocket.send_text(message)
        except Exception:
            self.disconnect(user_id, websocket)


manager = ConnectionManager()


def _persist_notification(
    db: Session,
    usuario_id: int,
    titulo: str,
    mensaje: str,
) -> models.Notificacion:
    notif = models.Notificacion(usuario_id=usuario_id, titulo=titulo, mensaje=mensaje)
    db.add(notif)
    db.commit()
    db.refresh(notif)
    return notif


def _send_web_push_notifications(
    db: Session,
    usuario_id: int,
    titulo: str,
    mensaje: str,
) -> None:
    vapid_private_key = os.getenv("VAPID_PRIVATE_KEY")
    if not vapid_private_key:
        return

    subs = db.query(models.SuscripcionPush).filter(
        models.SuscripcionPush.usuario_id == usuario_id
    ).all()
    if not subs:
        return

    vapid_claims = {"sub": os.getenv("VAPID_CLAIMS_EMAIL", DEFAULT_VAPID_EMAIL)}
    mensaje_push = re.sub(r"\*\*(.*?)\*\*", r"\1", mensaje)
    payload = json.dumps(
        {
            "title": titulo,
            "body": mensaje_push,
            "url": f"{FRONTEND_URL}/dashboard",
        }
    )

    for sub in subs:
        subscription_info = {
            "endpoint": sub.endpoint,
            "keys": {
                "p256dh": sub.p256dh,
                "auth": sub.auth,
            },
        }
        try:
            webpush(
                subscription_info=subscription_info,
                data=payload,
                vapid_private_key=vapid_private_key,
                vapid_claims=vapid_claims,
            )
        except WebPushException as exc:
            if exc.response and exc.response.status_code in (404, 410):
                db.delete(sub)
                db.commit()
        except Exception:
            continue


async def enviar_notificacion(db: Session, usuario_id: int, titulo: str, mensaje: str) -> None:
    notif = _persist_notification(db, usuario_id, titulo, mensaje)
    fecha_iso = notif.fecha_creacion.isoformat() if notif.fecha_creacion else None

    await manager.send_personal_message(
        json.dumps(
            {
                "type": "NEW_NOTIFICATION",
                "id": notif.id,
                "titulo": titulo,
                "mensaje": mensaje,
                "fecha": fecha_iso,
            }
        ),
        usuario_id,
    )

    _send_web_push_notifications(db, usuario_id, titulo, mensaje)


@router.websocket("/ws/{user_id}")
async def websocket_endpoint(
    websocket: WebSocket,
    user_id: int,
    token: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    user = authenticate_websocket_token(token, db)
    if user is None or (user.id != user_id and user.rol != models.RolUsuario.ADMIN.value):
        await websocket.close(code=1008)
        return

    await manager.connect(websocket, user_id)
    try:
        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except (WebSocketDisconnect, Exception):
        manager.disconnect(user_id, websocket)


@router.get("/vapid-public-key")
def get_vapid_public_key():
    return {"public_key": os.getenv("VAPID_PUBLIC_KEY")}


@router.post("/subscribe")
def subscribe_push(
    sub_data: dict,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    endpoint = sub_data.get("endpoint")
    keys = sub_data.get("keys") or {}
    p256dh = keys.get("p256dh")
    auth = keys.get("auth")

    if not endpoint or not p256dh or not auth:
        raise HTTPException(status_code=400, detail="Datos de suscripción incompletos")

    usuario_id = current_user.id

    existing = db.query(models.SuscripcionPush).filter(
        models.SuscripcionPush.endpoint == endpoint
    ).first()
    if existing:
        existing.usuario_id = usuario_id
        existing.p256dh = p256dh
        existing.auth = auth
        db.commit()
        return {"status": "ok", "message": "Suscripción actualizada"}

    new_sub = models.SuscripcionPush(
        usuario_id=usuario_id,
        endpoint=endpoint,
        p256dh=p256dh,
        auth=auth,
    )
    db.add(new_sub)
    db.commit()
    return {"status": "ok", "message": "Suscripción guardada"}


@router.get("/{usuario_id}")
def get_notificaciones(
    usuario_id: int,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, usuario_id)

    notifs = (
        db.query(models.Notificacion)
        .filter(models.Notificacion.usuario_id == usuario_id)
        .order_by(models.Notificacion.fecha_creacion.desc())
        .limit(MAX_NOTIFICATIONS_LIMIT)
        .all()
    )
    return [
        {
            "id": notif.id,
            "titulo": notif.titulo,
            "mensaje": notif.mensaje,
            "leido": notif.leido,
            "fecha": notif.fecha_creacion,
        }
        for notif in notifs
    ]


@router.post("/{notif_id}/leer")
def marcar_como_leida(
    notif_id: int,
    usuario_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    notif = db.query(models.Notificacion).filter(
        models.Notificacion.id == notif_id,
        models.Notificacion.usuario_id == current_user.id,
    ).first()
    if notif:
        notif.leido = True
        db.commit()
    return {"status": "ok"}
