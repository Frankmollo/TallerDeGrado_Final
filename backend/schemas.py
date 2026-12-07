from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserBase(BaseModel):
    nombre: str
    correo: EmailStr
    rol: str


class UserCreate(BaseModel):
    nombre: str = Field(..., min_length=2, max_length=150)
    correo: EmailStr
    rol: Literal["VENDEDOR", "COMPRADOR"]
    password: str = Field(..., min_length=6)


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
    mensajes_chat_ia: int = 0
    manuales_generados_mes: int = 0
    sugerencias_precio_diarias: int = 0
    telefono: Optional[str] = None
    descripcion: Optional[str] = None
    foto_url: Optional[str] = None


class AuthTokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserResponse


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None


class ForgotPasswordRequest(BaseModel):
    correo: EmailStr


class ResetPasswordRequest(BaseModel):
    correo: EmailStr
    token: str = Field(..., min_length=6, max_length=16)
    nueva_password: str = Field(..., min_length=6)


class SuscripcionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    plan: str
    estado: str
    fecha_inicio: datetime
    fecha_fin_periodo: Optional[datetime] = None
    cancelar_al_final: bool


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
    demo_url: Optional[str] = None
    manual_markdown: Optional[str] = None
    imagenes_urls: Optional[str] = None


class AplicacionCreate(AplicacionBase):
    categoria_id: int


class AplicacionUpdate(BaseModel):
    titulo: Optional[str] = None
    descripcion: Optional[str] = None
    precio_venta: Optional[float] = Field(default=None, ge=0)
    estado: Optional[str] = None
    tecnologia: Optional[str] = None
    demo_url: Optional[str] = None
    manual_markdown: Optional[str] = None


class AplicacionImagenResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    url: str
    orden: int
    es_principal: bool


class AplicacionEstadoUpdate(BaseModel):
    estado: Literal["ACTIVA", "INACTIVA", "EN_REVISION"]
    motivo: Optional[str] = None


class AuditoriaAdminResponse(BaseModel):
    id: int
    admin_id: int
    admin_nombre: str
    entidad: str
    entidad_id: int
    accion: str
    motivo: Optional[str] = None
    fecha: datetime


class AplicacionVersionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    numero_version: str
    notas_cambio: Optional[str] = None
    checksum_sha256: str
    tamano_bytes: int
    es_actual: bool
    fecha_creacion: datetime


class AuditoriaCalidadResponse(BaseModel):
    id: int
    puntaje_total: int
    complejidad_promedio: float
    total_archivos: int
    total_funciones: int
    tiene_readme: bool
    tiene_tests: bool
    tiene_dependencias: bool
    hallazgos_seguridad: list[str] = Field(default_factory=list)
    informe_llm: Optional[str] = None
    aprobado_grado_a: bool
    fecha_auditoria: datetime


class AplicacionResponse(AplicacionBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sello_calidad: bool
    fecha_publicacion: datetime
    visitas: int
    estado: str
    vendedor_id: int
    categoria_id: int
    promedio_resenas: float = 0.0
    imagenes: list[AplicacionImagenResponse] = Field(default_factory=list)


class ResenaCreate(BaseModel):
    estrellas: float = Field(..., ge=1.0, le=5.0)
    comentario: str = Field(..., min_length=1)


class ResenaResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    estrellas: float
    comentario: str
    fecha: datetime
    usuario_id: int
    autor_nombre: Optional[str] = None
    compra_verificada: bool = False


class InquiryCreate(BaseModel):
    mensaje: str = Field(..., min_length=10, max_length=1000)
    presupuesto_estimado: Optional[str] = Field(default=None, max_length=80)
