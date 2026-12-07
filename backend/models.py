import datetime
import enum
import secrets

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import relationship

from database import Base


def utc_now() -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc)


def generate_license_key() -> str:
    year = utc_now().year
    part_a = secrets.token_hex(2).upper()
    part_b = secrets.token_hex(2).upper()
    part_c = secrets.token_hex(2).upper()
    return f"NXS-{year}-{part_a}-{part_b}-{part_c}"


class RolUsuario(enum.Enum):
    VENDEDOR = "VENDEDOR"
    COMPRADOR = "COMPRADOR"
    ADMIN = "ADMIN"


class EstadoApp(enum.Enum):
    ACTIVA = "ACTIVA"
    INACTIVA = "INACTIVA"
    EN_REVISION = "EN_REVISION"


class EstadoPago(enum.Enum):
    PENDIENTE = "PENDIENTE"
    COMPLETADO = "COMPLETADO"
    FALLIDO = "FALLIDO"


class PlanSuscripcion(enum.Enum):
    BASICO = "BASICO"
    PREMIUM = "PREMIUM"


class EstadoSuscripcion(enum.Enum):
    ACTIVA = "ACTIVA"
    CANCELADA = "CANCELADA"
    EXPIRADA = "EXPIRADA"
    INCOMPLETA = "INCOMPLETA"


PESOS_INTERACCION = {
    "visita": 2,
    "ver_doc": 3,
    "compra": 5,
    "busqueda_ia": 1,
}


class Usuario(Base):
    __tablename__ = "usuarios"
    __table_args__ = (
        CheckConstraint(
            "rol IN ('VENDEDOR', 'COMPRADOR', 'ADMIN')",
            name="ck_usuarios_rol",
        ),
        CheckConstraint(
            "plan_suscripcion IN ('BASICO', 'PREMIUM')",
            name="ck_usuarios_plan_suscripcion",
        ),
        CheckConstraint("consultas_ia >= 0", name="ck_usuarios_consultas_ia_non_negative"),
        CheckConstraint(
            "mensajes_chat_ia >= 0",
            name="ck_usuarios_mensajes_chat_ia_non_negative",
        ),
        CheckConstraint(
            "sugerencias_precio_diarias >= 0",
            name="ck_usuarios_sugerencias_diarias_non_negative",
        ),
        CheckConstraint(
            "manuales_generados_mes >= 0",
            name="ck_usuarios_manuales_mes_non_negative",
        ),
    )

    id = Column(Integer, primary_key=True)
    nombre = Column(String(150), nullable=False, index=True)
    correo = Column(String(255), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    rol = Column(String(20), nullable=False, index=True)
    plan_suscripcion = Column(
        String(20),
        nullable=False,
        default=PlanSuscripcion.BASICO.value,
        server_default=text("'BASICO'"),
    )
    consultas_ia = Column(Integer, nullable=False, default=0, server_default=text("0"))
    mensajes_chat_ia = Column(Integer, nullable=False, default=0, server_default=text("0"))
    sugerencias_precio_diarias = Column(Integer, nullable=False, default=0, server_default=text("0"))
    manuales_generados_mes = Column(Integer, nullable=False, default=0, server_default=text("0"))
    fecha_registro = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )
    fecha_ultima_actividad = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )
    stripe_customer = Column(String(120), nullable=True, index=True)
    telefono = Column(String(40), nullable=True)
    descripcion = Column(Text, nullable=True)
    foto_url = Column(String(500), nullable=True)
    reset_token = Column(String(64), nullable=True, index=True)
    reset_token_expiry = Column(DateTime(timezone=True), nullable=True)

    aplicaciones_publicadas = relationship(
        "Aplicacion",
        back_populates="vendedor",
        foreign_keys="Aplicacion.vendedor_id",
    )
    compras = relationship(
        "Transaccion",
        back_populates="comprador",
        foreign_keys="Transaccion.comprador_id",
    )
    resenas = relationship("Resena", back_populates="usuario", cascade="all, delete-orphan")
    notificaciones = relationship(
        "Notificacion",
        back_populates="usuario",
        cascade="all, delete-orphan",
    )
    interacciones = relationship(
        "HistorialInteraccion",
        back_populates="usuario",
        cascade="all, delete-orphan",
    )
    suscripciones_push = relationship(
        "SuscripcionPush",
        back_populates="usuario",
        cascade="all, delete-orphan",
    )
    reportes_realizados = relationship(
        "Reporte",
        back_populates="usuario",
        cascade="all, delete-orphan",
    )
    sesiones_refresh = relationship(
        "SesionRefresh",
        back_populates="usuario",
        cascade="all, delete-orphan",
    )
    suscripciones = relationship(
        "Suscripcion",
        back_populates="usuario",
        cascade="all, delete-orphan",
    )
    auditorias_admin = relationship(
        "AuditoriaAdmin",
        back_populates="admin",
        foreign_keys="AuditoriaAdmin.admin_id",
    )


class Categoria(Base):
    __tablename__ = "categorias"

    id = Column(Integer, primary_key=True)
    nombre = Column(String(120), nullable=False, unique=True, index=True)
    descripcion = Column(String(500), nullable=False, default="", server_default=text("''"))
    icono = Column(String(80), nullable=False, default="FaLaptopCode", server_default=text("'FaLaptopCode'"))

    aplicaciones = relationship("Aplicacion", back_populates="categoria")


class Aplicacion(Base):
    __tablename__ = "aplicaciones"
    __table_args__ = (
        CheckConstraint(
            "estado IN ('ACTIVA', 'INACTIVA', 'EN_REVISION')",
            name="ck_aplicaciones_estado",
        ),
        CheckConstraint("precio_venta >= 0", name="ck_aplicaciones_precio_venta_non_negative"),
        CheckConstraint("precio_sugerido >= 0", name="ck_aplicaciones_precio_sugerido_non_negative"),
        CheckConstraint("visitas >= 0", name="ck_aplicaciones_visitas_non_negative"),
        Index("ix_aplicaciones_estado_fecha", "estado", "fecha_publicacion"),
    )

    id = Column(Integer, primary_key=True)
    titulo = Column(String(200), nullable=False, index=True)
    descripcion = Column(Text, nullable=False)
    tecnologia = Column(String(300), nullable=False)
    precio_sugerido = Column(Numeric(10, 2), nullable=False, default=0, server_default=text("0.00"))
    precio_venta = Column(Numeric(10, 2), nullable=False)
    url_codigo = Column(String(500), nullable=True)
    url_manual = Column(String(500), nullable=True)
    demo_url = Column(String(500), nullable=True)
    manual_markdown = Column(Text, nullable=True)
    imagenes_urls = Column(Text, nullable=True)
    sello_calidad = Column(Boolean, nullable=False, default=False, server_default=text("false"), index=True)
    fecha_publicacion = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )
    fecha_actualizacion = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
        server_default=func.now(),
    )
    visitas = Column(Integer, nullable=False, default=0, server_default=text("0"))
    estado = Column(
        String(20),
        nullable=False,
        default=EstadoApp.ACTIVA.value,
        server_default=text("'ACTIVA'"),
        index=True,
    )

    vendedor_id = Column(
        Integer,
        ForeignKey("usuarios.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    categoria_id = Column(
        Integer,
        ForeignKey("categorias.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    vendedor = relationship("Usuario", back_populates="aplicaciones_publicadas")
    categoria = relationship("Categoria", back_populates="aplicaciones")
    transacciones = relationship("Transaccion", back_populates="aplicacion")
    resenas = relationship(
        "Resena",
        back_populates="aplicacion",
        cascade="all, delete-orphan",
    )
    visitas_app = relationship(
        "VisitaApp",
        back_populates="aplicacion",
        cascade="all, delete-orphan",
    )
    interacciones = relationship(
        "HistorialInteraccion",
        back_populates="aplicacion",
        cascade="all, delete-orphan",
    )
    reportes = relationship(
        "Reporte",
        back_populates="aplicacion",
        cascade="all, delete-orphan",
    )
    imagenes = relationship(
        "AplicacionImagen",
        back_populates="aplicacion",
        cascade="all, delete-orphan",
        order_by="AplicacionImagen.orden",
    )
    versiones = relationship(
        "AplicacionVersion",
        back_populates="aplicacion",
        cascade="all, delete-orphan",
        order_by="AplicacionVersion.fecha_creacion.desc()",
    )
    auditorias_calidad = relationship(
        "AuditoriaCalidad",
        back_populates="aplicacion",
        cascade="all, delete-orphan",
        order_by="AuditoriaCalidad.fecha_auditoria.desc()",
    )

    @property
    def promedio_resenas(self) -> float:
        if not self.resenas:
            return 0.0
        total_stars = sum(float(resena.estrellas) for resena in self.resenas)
        return round(total_stars / len(self.resenas), 1)


class Transaccion(Base):
    __tablename__ = "transacciones"
    __table_args__ = (
        CheckConstraint(
            "estado_pago IN ('PENDIENTE', 'COMPLETADO', 'FALLIDO')",
            name="ck_transacciones_estado_pago",
        ),
        CheckConstraint("monto_pagado >= 0", name="ck_transacciones_monto_non_negative"),
        Index("ix_transacciones_comprador_estado", "comprador_id", "estado_pago"),
        Index("ix_transacciones_app_estado", "aplicacion_id", "estado_pago"),
    )

    id = Column(Integer, primary_key=True)
    stripe_session_id = Column(String(255), nullable=True, unique=True, index=True)
    clave_licencia = Column(String(40), nullable=True, unique=True, index=True)
    tipo_licencia = Column(
        String(30),
        nullable=False,
        default="COMERCIAL",
        server_default=text("'COMERCIAL'"),
    )
    monto_pagado = Column(Numeric(10, 2), nullable=False)
    estado_pago = Column(
        String(20),
        nullable=False,
        default=EstadoPago.PENDIENTE.value,
        server_default=text("'PENDIENTE'"),
        index=True,
    )
    fecha = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
        index=True,
    )

    aplicacion_id = Column(
        Integer,
        ForeignKey("aplicaciones.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    comprador_id = Column(
        Integer,
        ForeignKey("usuarios.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    aplicacion = relationship("Aplicacion", back_populates="transacciones")
    comprador = relationship("Usuario", back_populates="compras")


class Resena(Base):
    __tablename__ = "resenas"
    __table_args__ = (
        CheckConstraint("estrellas >= 1.0 AND estrellas <= 5.0", name="ck_resenas_estrellas_range"),
        UniqueConstraint("aplicacion_id", "usuario_id", name="uq_resenas_app_usuario"),
    )

    id = Column(Integer, primary_key=True)
    estrellas = Column(Numeric(2, 1), nullable=False)
    comentario = Column(Text, nullable=False)
    fecha = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )

    aplicacion_id = Column(
        Integer,
        ForeignKey("aplicaciones.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    usuario_id = Column(
        Integer,
        ForeignKey("usuarios.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    aplicacion = relationship("Aplicacion", back_populates="resenas")
    usuario = relationship("Usuario", back_populates="resenas")


class Notificacion(Base):
    __tablename__ = "notificaciones"
    __table_args__ = (
        Index("ix_notificaciones_usuario_leido", "usuario_id", "leido"),
    )

    id = Column(Integer, primary_key=True)
    titulo = Column(String(200), nullable=False)
    mensaje = Column(Text, nullable=False)
    leido = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    fecha_creacion = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )

    usuario_id = Column(
        Integer,
        ForeignKey("usuarios.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    usuario = relationship("Usuario", back_populates="notificaciones")


class VisitaApp(Base):
    __tablename__ = "visitas_app"

    id = Column(Integer, primary_key=True)
    aplicacion_id = Column(
        Integer,
        ForeignKey("aplicaciones.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    ip_visitante = Column(String(64), nullable=True, index=True)
    usuario_id = Column(
        Integer,
        ForeignKey("usuarios.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    fecha = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )

    aplicacion = relationship("Aplicacion", back_populates="visitas_app")


class HistorialInteraccion(Base):
    __tablename__ = "historial_interacciones"
    __table_args__ = (
        CheckConstraint("peso >= 0", name="ck_historial_interacciones_peso_non_negative"),
        Index("ix_historial_interacciones_usuario_fecha", "usuario_id", "fecha"),
    )

    id = Column(Integer, primary_key=True)
    usuario_id = Column(
        Integer,
        ForeignKey("usuarios.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    aplicacion_id = Column(
        Integer,
        ForeignKey("aplicaciones.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    tipo_accion = Column(String(50), nullable=False, index=True)
    peso = Column(Integer, nullable=False, default=2, server_default=text("2"))
    fecha = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )

    usuario = relationship("Usuario", back_populates="interacciones")
    aplicacion = relationship("Aplicacion", back_populates="interacciones")


class SuscripcionPush(Base):
    __tablename__ = "suscripciones_push"

    id = Column(Integer, primary_key=True)
    usuario_id = Column(
        Integer,
        ForeignKey("usuarios.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    endpoint = Column(String(1000), nullable=False, unique=True, index=True)
    p256dh = Column(String(255), nullable=False)
    auth = Column(String(255), nullable=False)
    fecha_creacion = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )

    usuario = relationship("Usuario", back_populates="suscripciones_push")


class Reporte(Base):
    __tablename__ = "reportes"
    __table_args__ = (
        CheckConstraint(
            "estado IN ('PENDIENTE', 'REVISADO', 'RESUELTO', 'DESCARTADO')",
            name="ck_reportes_estado",
        ),
    )

    id = Column(Integer, primary_key=True)
    aplicacion_id = Column(
        Integer,
        ForeignKey("aplicaciones.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    usuario_id = Column(
        Integer,
        ForeignKey("usuarios.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    motivo = Column(String(150), nullable=False)
    descripcion = Column(Text, nullable=False)
    estado = Column(
        String(20),
        nullable=False,
        default="PENDIENTE",
        server_default=text("'PENDIENTE'"),
        index=True,
    )
    fecha_creacion = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )

    aplicacion = relationship("Aplicacion", back_populates="reportes")
    usuario = relationship("Usuario", back_populates="reportes_realizados")


class SesionRefresh(Base):
    __tablename__ = "sesiones_refresh"
    __table_args__ = (
        Index("ix_sesiones_refresh_usuario_revocado", "usuario_id", "revocado"),
    )

    id = Column(Integer, primary_key=True)
    usuario_id = Column(
        Integer,
        ForeignKey("usuarios.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    token_hash = Column(String(128), nullable=False, unique=True, index=True)
    expira_en = Column(DateTime(timezone=True), nullable=False, index=True)
    revocado = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    ip = Column(String(64), nullable=True)
    user_agent = Column(String(300), nullable=True)
    fecha_creacion = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )

    usuario = relationship("Usuario", back_populates="sesiones_refresh")


class Suscripcion(Base):
    __tablename__ = "suscripciones"
    __table_args__ = (
        CheckConstraint(
            "plan IN ('BASICO', 'PREMIUM')",
            name="ck_suscripciones_plan",
        ),
        CheckConstraint(
            "estado IN ('ACTIVA', 'CANCELADA', 'EXPIRADA', 'INCOMPLETA')",
            name="ck_suscripciones_estado",
        ),
        Index("ix_suscripciones_usuario_estado", "usuario_id", "estado"),
    )

    id = Column(Integer, primary_key=True)
    usuario_id = Column(
        Integer,
        ForeignKey("usuarios.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    plan = Column(
        String(20),
        nullable=False,
        default=PlanSuscripcion.PREMIUM.value,
        server_default=text("'PREMIUM'"),
    )
    stripe_subscription_id = Column(String(255), nullable=True, unique=True, index=True)
    estado = Column(
        String(20),
        nullable=False,
        default=EstadoSuscripcion.ACTIVA.value,
        server_default=text("'ACTIVA'"),
        index=True,
    )
    fecha_inicio = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )
    fecha_fin_periodo = Column(DateTime(timezone=True), nullable=True)
    cancelar_al_final = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    fecha_creacion = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )

    usuario = relationship("Usuario", back_populates="suscripciones")


class AplicacionImagen(Base):
    __tablename__ = "aplicacion_imagenes"
    __table_args__ = (
        CheckConstraint("orden >= 0", name="ck_aplicacion_imagenes_orden_non_negative"),
        Index("ix_aplicacion_imagenes_app_orden", "aplicacion_id", "orden"),
    )

    id = Column(Integer, primary_key=True)
    aplicacion_id = Column(
        Integer,
        ForeignKey("aplicaciones.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    url = Column(String(500), nullable=False)
    orden = Column(Integer, nullable=False, default=0, server_default=text("0"))
    es_principal = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    fecha_creacion = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )

    aplicacion = relationship("Aplicacion", back_populates="imagenes")


class AuditoriaAdmin(Base):
    __tablename__ = "auditoria_admin"
    __table_args__ = (
        Index("ix_auditoria_admin_entidad", "entidad", "entidad_id"),
    )

    id = Column(Integer, primary_key=True)
    admin_id = Column(
        Integer,
        ForeignKey("usuarios.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    entidad = Column(String(50), nullable=False)
    entidad_id = Column(Integer, nullable=False)
    accion = Column(String(60), nullable=False, index=True)
    motivo = Column(Text, nullable=True)
    fecha = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
        index=True,
    )

    admin = relationship("Usuario", back_populates="auditorias_admin")


class AplicacionVersion(Base):
    __tablename__ = "aplicacion_versiones"
    __table_args__ = (
        CheckConstraint("tamano_bytes >= 0", name="ck_aplicacion_versiones_tamano_non_negative"),
        Index("ix_aplicacion_versiones_app_actual", "aplicacion_id", "es_actual"),
    )

    id = Column(Integer, primary_key=True)
    aplicacion_id = Column(
        Integer,
        ForeignKey("aplicaciones.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    numero_version = Column(
        String(30),
        nullable=False,
        default="1.0.0",
        server_default=text("'1.0.0'"),
    )
    url_codigo = Column(String(500), nullable=False)
    notas_cambio = Column(Text, nullable=True)
    checksum_sha256 = Column(String(64), nullable=False)
    tamano_bytes = Column(Integer, nullable=False, default=0, server_default=text("0"))
    es_actual = Column(Boolean, nullable=False, default=True, server_default=text("true"))
    fecha_creacion = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )

    aplicacion = relationship("Aplicacion", back_populates="versiones")


class AuditoriaCalidad(Base):
    __tablename__ = "auditorias_calidad"
    __table_args__ = (
        CheckConstraint(
            "puntaje_total >= 0 AND puntaje_total <= 100",
            name="ck_auditorias_calidad_puntaje_range",
        ),
        CheckConstraint(
            "total_archivos >= 0",
            name="ck_auditorias_calidad_archivos_non_negative",
        ),
        CheckConstraint(
            "total_funciones >= 0",
            name="ck_auditorias_calidad_funciones_non_negative",
        ),
    )

    id = Column(Integer, primary_key=True)
    aplicacion_id = Column(
        Integer,
        ForeignKey("aplicaciones.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    version_id = Column(
        Integer,
        ForeignKey("aplicacion_versiones.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    puntaje_total = Column(Integer, nullable=False)
    complejidad_promedio = Column(Numeric(6, 2), nullable=False, default=0, server_default=text("0.00"))
    total_archivos = Column(Integer, nullable=False, default=0, server_default=text("0"))
    total_funciones = Column(Integer, nullable=False, default=0, server_default=text("0"))
    tiene_readme = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    tiene_tests = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    tiene_dependencias = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    hallazgos_seguridad_json = Column(Text, nullable=False, default="[]", server_default=text("'[]'"))
    informe_llm = Column(Text, nullable=True)
    aprobado_grado_a = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    fecha_auditoria = Column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
        index=True,
    )

    aplicacion = relationship("Aplicacion", back_populates="auditorias_calidad")
