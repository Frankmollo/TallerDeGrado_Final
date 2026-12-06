from datetime import timedelta
import hashlib
import os
import secrets
from typing import Callable, Optional, Tuple

from dotenv import load_dotenv
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy.orm import Session

from database import get_db
import models

load_dotenv()

JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "60"))
REFRESH_TOKEN_EXPIRE_DAYS = int(os.getenv("JWT_REFRESH_TOKEN_EXPIRE_DAYS", "7"))

bearer_scheme = HTTPBearer(auto_error=False)


def _get_jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET_KEY")
    if not secret:
        raise RuntimeError("JWT_SECRET_KEY environment variable is required")
    return secret


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_access_token(user: models.Usuario) -> str:
    now = models.utc_now()
    payload = {
        "sub": str(user.id),
        "rol": user.rol,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)).timestamp()),
    }
    return jwt.encode(payload, _get_jwt_secret(), algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, _get_jwt_secret(), algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expirado",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido",
        ) from exc

    if payload.get("type") != "access" or not payload.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido",
        )
    return payload


def create_refresh_session(
    db: Session,
    user: models.Usuario,
    request: Optional[Request] = None,
) -> str:
    raw_token = secrets.token_urlsafe(48)
    client_ip = request.client.host if request and request.client else None
    user_agent = request.headers.get("user-agent", "")[:300] if request else None
    session = models.SesionRefresh(
        usuario_id=user.id,
        token_hash=hash_token(raw_token),
        expira_en=models.utc_now() + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS),
        revocado=False,
        ip=client_ip,
        user_agent=user_agent,
    )
    db.add(session)
    db.commit()
    return raw_token


def rotate_refresh_session(
    db: Session,
    raw_refresh_token: str,
    request: Optional[Request] = None,
) -> Tuple[models.Usuario, str, str]:
    token_digest = hash_token(raw_refresh_token)
    session = (
        db.query(models.SesionRefresh)
        .filter(models.SesionRefresh.token_hash == token_digest)
        .first()
    )
    if not session or session.revocado or session.expira_en < models.utc_now():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sesión de actualización inválida o expirada",
        )

    user = db.query(models.Usuario).filter(models.Usuario.id == session.usuario_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario no encontrado",
        )

    session.revocado = True
    db.commit()

    new_access_token = create_access_token(user)
    new_refresh_token = create_refresh_session(db, user, request)
    return user, new_access_token, new_refresh_token


def revoke_refresh_session(db: Session, raw_refresh_token: str) -> None:
    token_digest = hash_token(raw_refresh_token)
    session = (
        db.query(models.SesionRefresh)
        .filter(models.SesionRefresh.token_hash == token_digest)
        .first()
    )
    if session and not session.revocado:
        session.revocado = True
        db.commit()


def revoke_all_user_sessions(db: Session, user_id: int) -> None:
    (
        db.query(models.SesionRefresh)
        .filter(
            models.SesionRefresh.usuario_id == user_id,
            models.SesionRefresh.revocado.is_(False),
        )
        .update({"revocado": True}, synchronize_session=False)
    )
    db.commit()


def _resolve_user_from_token(token: str, db: Session) -> models.Usuario:
    payload = decode_access_token(token)
    try:
        user_id = int(payload["sub"])
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido",
        ) from exc

    user = db.query(models.Usuario).filter(models.Usuario.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario no encontrado",
        )
    return user


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> models.Usuario:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autenticación requerida",
        )
    return _resolve_user_from_token(credentials.credentials, db)


def get_optional_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Optional[models.Usuario]:
    if not credentials or not credentials.credentials:
        return None
    try:
        return _resolve_user_from_token(credentials.credentials, db)
    except HTTPException:
        return None


def authenticate_websocket_token(token: Optional[str], db: Session) -> Optional[models.Usuario]:
    if not token:
        return None
    try:
        return _resolve_user_from_token(token, db)
    except HTTPException:
        return None


def require_roles(*allowed_roles: str) -> Callable:
    def dependency(current_user: models.Usuario = Depends(get_current_user)) -> models.Usuario:
        if current_user.rol not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Permisos insuficientes para esta operación",
            )
        return current_user

    return dependency


require_admin = require_roles(models.RolUsuario.ADMIN.value)
require_seller = require_roles(models.RolUsuario.VENDEDOR.value, models.RolUsuario.ADMIN.value)
require_buyer = require_roles(models.RolUsuario.COMPRADOR.value, models.RolUsuario.ADMIN.value)


def ensure_owner_or_admin(current_user: models.Usuario, target_user_id: int) -> None:
    if current_user.rol == models.RolUsuario.ADMIN.value:
        return
    if current_user.id != target_user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permiso para acceder a este recurso",
        )
