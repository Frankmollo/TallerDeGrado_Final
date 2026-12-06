from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr


class UserBase(BaseModel):
    nombre: str
    correo: EmailStr
    rol: str


class UserCreate(UserBase):
    password: str


class UserLogin(BaseModel):
    correo: EmailStr
    password: str


class UserUpdate(BaseModel):
    nombre: Optional[str] = None
    correo: Optional[EmailStr] = None
    telefono: Optional[str] = None
    descripcion: Optional[str] = None


class UserResponse(UserBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    plan_suscripcion: str
    consultas_ia: int
    telefono: Optional[str] = None
    descripcion: Optional[str] = None
    foto_url: Optional[str] = None


class ForgotPasswordRequest(BaseModel):
    correo: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    nueva_password: str


class CategoriaBase(BaseModel):
    nombre: str
    descripcion: str
    icono: str


class CategoriaResponse(CategoriaBase):
    model_config = ConfigDict(from_attributes=True)

    id: int


class AplicacionBase(BaseModel):
    titulo: str
    descripcion: str
    tecnologia: str
    precio_sugerido: float
    precio_venta: float
    url_codigo: Optional[str] = None
    url_manual: Optional[str] = None
    manual_markdown: Optional[str] = None
    imagenes_urls: Optional[str] = None


class AplicacionCreate(AplicacionBase):
    categoria_id: int


class AplicacionUpdate(BaseModel):
    titulo: Optional[str] = None
    descripcion: Optional[str] = None
    precio_venta: Optional[float] = None
    estado: Optional[str] = None
    tecnologia: Optional[str] = None
    manual_markdown: Optional[str] = None


class AplicacionResponse(AplicacionBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sello_calidad: bool
    fecha_publicacion: datetime
    visitas: int
    estado: str
    vendedor_id: int
    categoria_id: int
    promedio_resenas: float = 5.0


class ResenaCreate(BaseModel):
    estrellas: float
    comentario: str


class ResenaResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    estrellas: float
    comentario: str
    fecha: datetime
    usuario_id: int
