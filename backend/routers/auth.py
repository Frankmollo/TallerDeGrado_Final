from datetime import datetime, timedelta
import os
import secrets
import shutil
from typing import Optional

import bcrypt
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from database import get_db
import models
import schemas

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


@router.post("/register", response_model=schemas.UserResponse, status_code=201)
def register_user(user: schemas.UserCreate, db: Session = Depends(get_db)):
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
    return new_user


@router.post("/login", response_model=schemas.UserResponse)
def login_user(user: schemas.UserLogin, db: Session = Depends(get_db)):
    db_user = db.query(models.Usuario).filter(models.Usuario.correo == user.correo).first()
    if not db_user or not verify_password(user.password, db_user.password_hash):
        raise HTTPException(status_code=401, detail="Correo o contraseña incorrectos")
    return db_user


@router.post("/forgot-password")
def forgot_password(request: schemas.ForgotPasswordRequest, db: Session = Depends(get_db)):
    db_user = db.query(models.Usuario).filter(models.Usuario.correo == request.correo).first()
    if not db_user:
        return {"message": "Si el correo existe, recibirás un código de recuperación."}

    token = str(secrets.randbelow(900000) + 100000)
    db_user.reset_token = token
    db_user.reset_token_expiry = datetime.utcnow() + timedelta(minutes=RESET_TOKEN_EXPIRY_MINUTES)
    db.commit()

    return {
        "message": "Código de recuperación generado correctamente.",
        "codigo_recuperacion": token,
        "expira_en": "15 minutos",
    }


@router.post("/reset-password")
def reset_password(request: schemas.ResetPasswordRequest, db: Session = Depends(get_db)):
    db_user = db.query(models.Usuario).filter(
        models.Usuario.reset_token == request.token
    ).first()
    if not db_user:
        raise HTTPException(status_code=400, detail="Código de recuperación inválido.")

    if db_user.reset_token_expiry is None or db_user.reset_token_expiry < datetime.utcnow():
        raise HTTPException(status_code=400, detail="El código ha expirado. Solicita uno nuevo.")

    db_user.password_hash = hash_password(request.nueva_password)
    db_user.reset_token = None
    db_user.reset_token_expiry = None
    db.commit()

    return {"message": "¡Contraseña actualizada! Ya puedes iniciar sesión."}


@router.put("/profile/{user_id}", response_model=schemas.UserResponse)
def update_profile(user_id: int, user_update: schemas.UserUpdate, db: Session = Depends(get_db)):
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
    db: Session = Depends(get_db),
):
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
