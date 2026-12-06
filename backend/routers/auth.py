from datetime import timedelta
from email.message import EmailMessage
import os
import secrets
import shutil
import smtplib
from typing import Optional

import bcrypt
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from sqlalchemy.orm import Session

from database import get_db
import models
import schemas
from services.security_service import (
    create_access_token,
    create_refresh_session,
    ensure_owner_or_admin,
    get_current_user,
    hash_token,
    revoke_all_user_sessions,
    revoke_refresh_session,
    rotate_refresh_session,
)

router = APIRouter(prefix="/api/auth", tags=["Autenticación y Usuarios"])

AVATARS_DIR = "uploads/avatars"
ALLOWED_AVATAR_CONTENT_TYPES = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/webp": "webp",
}
ALLOWED_AVATAR_EXTENSIONS = {"jpg", "jpeg", "png", "gif", "webp"}
RESET_TOKEN_EXPIRY_MINUTES = 15
BCRYPT_MAX_BYTES = 72
FORGOT_PASSWORD_RESPONSE = {
    "message": "Si el correo existe, recibirás un código de recuperación.",
    "expira_en": "15 minutos",
}


def hash_password(password: str) -> str:
    password_bytes = password.encode("utf-8")[:BCRYPT_MAX_BYTES]
    return bcrypt.hashpw(password_bytes, bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    password_bytes = plain.encode("utf-8")[:BCRYPT_MAX_BYTES]
    hashed_bytes = hashed.encode("utf-8")
    return bcrypt.checkpw(password_bytes, hashed_bytes)


def _get_user_or_404(db: Session, user_id: int) -> models.Usuario:
    db_user = db.query(models.Usuario).filter(models.Usuario.id == user_id).first()
    if not db_user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    return db_user


def _extract_safe_avatar_extension(filename: Optional[str], content_type: Optional[str]) -> str:
    fallback_ext = ALLOWED_AVATAR_CONTENT_TYPES.get(content_type or "", "jpg")
    if not filename:
        return fallback_ext
    safe_name = os.path.basename(filename)
    if "." not in safe_name:
        return fallback_ext
    ext = safe_name.rsplit(".", 1)[-1].lower()
    return ext if ext in ALLOWED_AVATAR_EXTENSIONS else fallback_ext


def _deliver_recovery_code(recipient_email: str, token: str) -> None:
    smtp_host = os.getenv("SMTP_HOST")
    if smtp_host:
        smtp_port = int(os.getenv("SMTP_PORT", "587"))
        smtp_user = os.getenv("SMTP_USER")
        smtp_password = os.getenv("SMTP_PASSWORD")
        smtp_from = os.getenv("SMTP_FROM") or smtp_user or "no-reply@softmarket.local"

        message = EmailMessage()
        message["Subject"] = "Código de recuperación de contraseña"
        message["From"] = smtp_from
        message["To"] = recipient_email
        message.set_content(
            f"Tu código de recuperación es: {token}\n"
            f"Este código expira en {RESET_TOKEN_EXPIRY_MINUTES} minutos."
        )

        try:
            if smtp_port == 465:
                with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=10) as server:
                    if smtp_user and smtp_password:
                        server.login(smtp_user, smtp_password)
                    server.send_message(message)
            else:
                with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as server:
                    server.starttls()
                    if smtp_user and smtp_password:
                        server.login(smtp_user, smtp_password)
                    server.send_message(message)
        except Exception:
            pass
        return

    if os.getenv("APP_ENV", "development").lower() == "development":
        print(f"Recovery code for {recipient_email}: {token}")


@router.post("/register", response_model=schemas.AuthTokenResponse, status_code=201)
def register_user(
    user: schemas.UserCreate,
    request: Request,
    db: Session = Depends(get_db),
):
    if db.query(models.Usuario).filter(models.Usuario.correo == user.correo).first():
        raise HTTPException(status_code=400, detail="El correo ya está registrado")

    new_user = models.Usuario(
        nombre=user.nombre,
        correo=user.correo,
        password_hash=hash_password(user.password),
        rol=user.rol,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    access_token = create_access_token(new_user)
    refresh_token = create_refresh_session(db, new_user, request)
    return schemas.AuthTokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=new_user,
    )


@router.post("/login", response_model=schemas.AuthTokenResponse)
def login_user(
    user: schemas.UserLogin,
    request: Request,
    db: Session = Depends(get_db),
):
    db_user = db.query(models.Usuario).filter(models.Usuario.correo == user.correo).first()
    if not db_user or not verify_password(user.password, db_user.password_hash):
        raise HTTPException(status_code=401, detail="Correo o contraseña incorrectos")

    access_token = create_access_token(db_user)
    refresh_token = create_refresh_session(db, db_user, request)
    return schemas.AuthTokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=db_user,
    )


@router.post("/refresh", response_model=schemas.AuthTokenResponse)
def refresh_tokens(
    payload: schemas.RefreshTokenRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    user, access_token, refresh_token = rotate_refresh_session(
        db,
        payload.refresh_token,
        request,
    )
    return schemas.AuthTokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=user,
    )


@router.post("/logout")
def logout_user(
    payload: schemas.LogoutRequest,
    db: Session = Depends(get_db),
):
    if payload.refresh_token:
        revoke_refresh_session(db, payload.refresh_token)
    return {"message": "Sesión cerrada correctamente"}


@router.get("/me", response_model=schemas.UserResponse)
def get_authenticated_user(
    current_user: models.Usuario = Depends(get_current_user),
):
    return current_user


@router.post("/forgot-password")
def forgot_password(
    payload: schemas.ForgotPasswordRequest,
    db: Session = Depends(get_db),
):
    db_user = db.query(models.Usuario).filter(models.Usuario.correo == payload.correo).first()
    if db_user:
        token = str(secrets.randbelow(900000) + 100000)
        db_user.reset_token = hash_token(token)
        db_user.reset_token_expiry = models.utc_now() + timedelta(minutes=RESET_TOKEN_EXPIRY_MINUTES)
        db.commit()
        _deliver_recovery_code(db_user.correo, token)

    return FORGOT_PASSWORD_RESPONSE


@router.post("/reset-password")
def reset_password(
    payload: schemas.ResetPasswordRequest,
    db: Session = Depends(get_db),
):
    db_user = db.query(models.Usuario).filter(models.Usuario.correo == payload.correo).first()
    if (
        not db_user
        or not db_user.reset_token
        or not secrets.compare_digest(db_user.reset_token, hash_token(payload.token))
    ):
        raise HTTPException(status_code=400, detail="Código de recuperación inválido.")

    if db_user.reset_token_expiry is None or db_user.reset_token_expiry < models.utc_now():
        raise HTTPException(status_code=400, detail="El código ha expirado. Solicita uno nuevo.")

    db_user.password_hash = hash_password(payload.nueva_password)
    db_user.reset_token = None
    db_user.reset_token_expiry = None
    db.commit()
    revoke_all_user_sessions(db, db_user.id)

    return {"message": "¡Contraseña actualizada! Ya puedes iniciar sesión."}


@router.put("/profile/{user_id}", response_model=schemas.UserResponse)
def update_profile(
    user_id: int,
    user_update: schemas.UserUpdate,
    current_user: models.Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_owner_or_admin(current_user, user_id)
    db_user = _get_user_or_404(db, user_id)

    if user_update.nombre is not None:
        db_user.nombre = user_update.nombre
    if user_update.correo is not None:
        email_conflict = db.query(models.Usuario).filter(
            models.Usuario.correo == user_update.correo,
            models.Usuario.id != user_id,
        ).first()
        if email_conflict:
            raise HTTPException(status_code=400, detail="El correo ya está en uso por otra cuenta")
        db_user.correo = user_update.correo
    if user_update.telefono is not None:
        db_user.telefono = user_update.telefono
    if user_update.descripcion is not None:
        db_user.descripcion = user_update.descripcion

    db.commit()
    db.refresh(db_user)
    return db_user


@router.post("/profile/{user_id}/photo", response_model=schemas.UserResponse)
async def upload_profile_photo(
    user_id: int,
    foto: UploadFile = File(...),
    current_user: models.Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_owner_or_admin(current_user, user_id)
    db_user = _get_user_or_404(db, user_id)

    if foto.content_type not in ALLOWED_AVATAR_CONTENT_TYPES:
        raise HTTPException(status_code=400, detail="Solo se permiten imágenes JPG, PNG, GIF o WEBP")

    os.makedirs(AVATARS_DIR, exist_ok=True)
    ext = _extract_safe_avatar_extension(foto.filename, foto.content_type)
    filename = f"avatar_{user_id}.{ext}"
    file_path = os.path.join(AVATARS_DIR, filename)

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(foto.file, buffer)

    db_user.foto_url = f"/uploads/avatars/{filename}"
    db.commit()
    db.refresh(db_user)
    return db_user


@router.get("/profile/{user_id}", response_model=schemas.UserResponse)
def get_profile(user_id: int, db: Session = Depends(get_db)):
    return _get_user_or_404(db, user_id)
