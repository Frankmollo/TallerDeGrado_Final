from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '11caa04f8497'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('categorias',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('nombre', sa.String(length=120), nullable=False),
    sa.Column('descripcion', sa.String(length=500), server_default=sa.text("''"), nullable=False),
    sa.Column('icono', sa.String(length=80), server_default=sa.text("'FaLaptopCode'"), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_categorias_nombre'), 'categorias', ['nombre'], unique=True)
    op.create_table('usuarios',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('nombre', sa.String(length=150), nullable=False),
    sa.Column('correo', sa.String(length=255), nullable=False),
    sa.Column('password_hash', sa.String(length=255), nullable=False),
    sa.Column('rol', sa.String(length=20), nullable=False),
    sa.Column('plan_suscripcion', sa.String(length=20), server_default=sa.text("'BASICO'"), nullable=False),
    sa.Column('consultas_ia', sa.Integer(), server_default=sa.text('0'), nullable=False),
    sa.Column('sugerencias_precio_diarias', sa.Integer(), server_default=sa.text('0'), nullable=False),
    sa.Column('manuales_generados_mes', sa.Integer(), server_default=sa.text('0'), nullable=False),
    sa.Column('fecha_registro', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('fecha_ultima_actividad', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('stripe_customer', sa.String(length=120), nullable=True),
    sa.Column('telefono', sa.String(length=40), nullable=True),
    sa.Column('descripcion', sa.Text(), nullable=True),
    sa.Column('foto_url', sa.String(length=500), nullable=True),
    sa.Column('reset_token', sa.String(length=64), nullable=True),
    sa.Column('reset_token_expiry', sa.DateTime(timezone=True), nullable=True),
    sa.CheckConstraint("plan_suscripcion IN ('BASICO', 'PREMIUM')", name='ck_usuarios_plan_suscripcion'),
    sa.CheckConstraint("rol IN ('VENDEDOR', 'COMPRADOR', 'ADMIN')", name='ck_usuarios_rol'),
    sa.CheckConstraint('consultas_ia >= 0', name='ck_usuarios_consultas_ia_non_negative'),
    sa.CheckConstraint('manuales_generados_mes >= 0', name='ck_usuarios_manuales_mes_non_negative'),
    sa.CheckConstraint('sugerencias_precio_diarias >= 0', name='ck_usuarios_sugerencias_diarias_non_negative'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_usuarios_correo'), 'usuarios', ['correo'], unique=True)
    op.create_index(op.f('ix_usuarios_nombre'), 'usuarios', ['nombre'], unique=False)
    op.create_index(op.f('ix_usuarios_reset_token'), 'usuarios', ['reset_token'], unique=False)
    op.create_index(op.f('ix_usuarios_rol'), 'usuarios', ['rol'], unique=False)
    op.create_index(op.f('ix_usuarios_stripe_customer'), 'usuarios', ['stripe_customer'], unique=False)
    op.create_table('aplicaciones',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('titulo', sa.String(length=200), nullable=False),
    sa.Column('descripcion', sa.Text(), nullable=False),
    sa.Column('tecnologia', sa.String(length=300), nullable=False),
    sa.Column('precio_sugerido', sa.Numeric(precision=10, scale=2), server_default=sa.text('0.00'), nullable=False),
    sa.Column('precio_venta', sa.Numeric(precision=10, scale=2), nullable=False),
    sa.Column('url_codigo', sa.String(length=500), nullable=True),
    sa.Column('url_manual', sa.String(length=500), nullable=True),
    sa.Column('manual_markdown', sa.Text(), nullable=True),
    sa.Column('imagenes_urls', sa.Text(), nullable=True),
    sa.Column('sello_calidad', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('fecha_publicacion', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('fecha_actualizacion', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('visitas', sa.Integer(), server_default=sa.text('0'), nullable=False),
    sa.Column('estado', sa.String(length=20), server_default=sa.text("'ACTIVA'"), nullable=False),
    sa.Column('vendedor_id', sa.Integer(), nullable=False),
    sa.Column('categoria_id', sa.Integer(), nullable=False),
    sa.CheckConstraint("estado IN ('ACTIVA', 'INACTIVA', 'EN_REVISION')", name='ck_aplicaciones_estado'),
    sa.CheckConstraint('precio_sugerido >= 0', name='ck_aplicaciones_precio_sugerido_non_negative'),
    sa.CheckConstraint('precio_venta >= 0', name='ck_aplicaciones_precio_venta_non_negative'),
    sa.CheckConstraint('visitas >= 0', name='ck_aplicaciones_visitas_non_negative'),
    sa.ForeignKeyConstraint(['categoria_id'], ['categorias.id'], ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['vendedor_id'], ['usuarios.id'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_aplicaciones_categoria_id'), 'aplicaciones', ['categoria_id'], unique=False)
    op.create_index(op.f('ix_aplicaciones_estado'), 'aplicaciones', ['estado'], unique=False)
    op.create_index('ix_aplicaciones_estado_fecha', 'aplicaciones', ['estado', 'fecha_publicacion'], unique=False)
    op.create_index(op.f('ix_aplicaciones_sello_calidad'), 'aplicaciones', ['sello_calidad'], unique=False)
    op.create_index(op.f('ix_aplicaciones_titulo'), 'aplicaciones', ['titulo'], unique=False)
    op.create_index(op.f('ix_aplicaciones_vendedor_id'), 'aplicaciones', ['vendedor_id'], unique=False)
    op.create_table('notificaciones',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('titulo', sa.String(length=200), nullable=False),
    sa.Column('mensaje', sa.Text(), nullable=False),
    sa.Column('leido', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('fecha_creacion', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('usuario_id', sa.Integer(), nullable=False),
    sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_notificaciones_usuario_id'), 'notificaciones', ['usuario_id'], unique=False)
    op.create_index('ix_notificaciones_usuario_leido', 'notificaciones', ['usuario_id', 'leido'], unique=False)
    op.create_table('suscripciones_push',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('usuario_id', sa.Integer(), nullable=False),
    sa.Column('endpoint', sa.String(length=1000), nullable=False),
    sa.Column('p256dh', sa.String(length=255), nullable=False),
    sa.Column('auth', sa.String(length=255), nullable=False),
    sa.Column('fecha_creacion', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_suscripciones_push_endpoint'), 'suscripciones_push', ['endpoint'], unique=True)
    op.create_index(op.f('ix_suscripciones_push_usuario_id'), 'suscripciones_push', ['usuario_id'], unique=False)
    op.create_table('historial_interacciones',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('usuario_id', sa.Integer(), nullable=False),
    sa.Column('aplicacion_id', sa.Integer(), nullable=False),
    sa.Column('tipo_accion', sa.String(length=50), nullable=False),
    sa.Column('peso', sa.Integer(), server_default=sa.text('2'), nullable=False),
    sa.Column('fecha', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('peso >= 0', name='ck_historial_interacciones_peso_non_negative'),
    sa.ForeignKeyConstraint(['aplicacion_id'], ['aplicaciones.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_historial_interacciones_aplicacion_id'), 'historial_interacciones', ['aplicacion_id'], unique=False)
    op.create_index(op.f('ix_historial_interacciones_tipo_accion'), 'historial_interacciones', ['tipo_accion'], unique=False)
    op.create_index('ix_historial_interacciones_usuario_fecha', 'historial_interacciones', ['usuario_id', 'fecha'], unique=False)
    op.create_index(op.f('ix_historial_interacciones_usuario_id'), 'historial_interacciones', ['usuario_id'], unique=False)
    op.create_table('reportes',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('aplicacion_id', sa.Integer(), nullable=False),
    sa.Column('usuario_id', sa.Integer(), nullable=False),
    sa.Column('motivo', sa.String(length=150), nullable=False),
    sa.Column('descripcion', sa.Text(), nullable=False),
    sa.Column('estado', sa.String(length=20), server_default=sa.text("'PENDIENTE'"), nullable=False),
    sa.Column('fecha_creacion', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("estado IN ('PENDIENTE', 'REVISADO', 'RESUELTO', 'DESCARTADO')", name='ck_reportes_estado'),
    sa.ForeignKeyConstraint(['aplicacion_id'], ['aplicaciones.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_reportes_aplicacion_id'), 'reportes', ['aplicacion_id'], unique=False)
    op.create_index(op.f('ix_reportes_estado'), 'reportes', ['estado'], unique=False)
    op.create_index(op.f('ix_reportes_usuario_id'), 'reportes', ['usuario_id'], unique=False)
    op.create_table('resenas',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('estrellas', sa.Numeric(precision=2, scale=1), nullable=False),
    sa.Column('comentario', sa.Text(), nullable=False),
    sa.Column('fecha', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('aplicacion_id', sa.Integer(), nullable=False),
    sa.Column('usuario_id', sa.Integer(), nullable=False),
    sa.CheckConstraint('estrellas >= 1.0 AND estrellas <= 5.0', name='ck_resenas_estrellas_range'),
    sa.ForeignKeyConstraint(['aplicacion_id'], ['aplicaciones.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('aplicacion_id', 'usuario_id', name='uq_resenas_app_usuario')
    )
    op.create_index(op.f('ix_resenas_aplicacion_id'), 'resenas', ['aplicacion_id'], unique=False)
    op.create_index(op.f('ix_resenas_usuario_id'), 'resenas', ['usuario_id'], unique=False)
    op.create_table('transacciones',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('stripe_session_id', sa.String(length=255), nullable=True),
    sa.Column('monto_pagado', sa.Numeric(precision=10, scale=2), nullable=False),
    sa.Column('estado_pago', sa.String(length=20), server_default=sa.text("'PENDIENTE'"), nullable=False),
    sa.Column('fecha', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('aplicacion_id', sa.Integer(), nullable=False),
    sa.Column('comprador_id', sa.Integer(), nullable=False),
    sa.CheckConstraint("estado_pago IN ('PENDIENTE', 'COMPLETADO', 'FALLIDO')", name='ck_transacciones_estado_pago'),
    sa.CheckConstraint('monto_pagado >= 0', name='ck_transacciones_monto_non_negative'),
    sa.ForeignKeyConstraint(['aplicacion_id'], ['aplicaciones.id'], ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['comprador_id'], ['usuarios.id'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_transacciones_aplicacion_id'), 'transacciones', ['aplicacion_id'], unique=False)
    op.create_index('ix_transacciones_app_estado', 'transacciones', ['aplicacion_id', 'estado_pago'], unique=False)
    op.create_index('ix_transacciones_comprador_estado', 'transacciones', ['comprador_id', 'estado_pago'], unique=False)
    op.create_index(op.f('ix_transacciones_comprador_id'), 'transacciones', ['comprador_id'], unique=False)
    op.create_index(op.f('ix_transacciones_estado_pago'), 'transacciones', ['estado_pago'], unique=False)
    op.create_index(op.f('ix_transacciones_fecha'), 'transacciones', ['fecha'], unique=False)
    op.create_index(op.f('ix_transacciones_stripe_session_id'), 'transacciones', ['stripe_session_id'], unique=True)
    op.create_table('visitas_app',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('aplicacion_id', sa.Integer(), nullable=False),
    sa.Column('ip_visitante', sa.String(length=64), nullable=True),
    sa.Column('usuario_id', sa.Integer(), nullable=True),
    sa.Column('fecha', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['aplicacion_id'], ['aplicaciones.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_visitas_app_aplicacion_id'), 'visitas_app', ['aplicacion_id'], unique=False)
    op.create_index(op.f('ix_visitas_app_ip_visitante'), 'visitas_app', ['ip_visitante'], unique=False)
    op.create_index(op.f('ix_visitas_app_usuario_id'), 'visitas_app', ['usuario_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_visitas_app_usuario_id'), table_name='visitas_app')
    op.drop_index(op.f('ix_visitas_app_ip_visitante'), table_name='visitas_app')
    op.drop_index(op.f('ix_visitas_app_aplicacion_id'), table_name='visitas_app')
    op.drop_table('visitas_app')
    op.drop_index(op.f('ix_transacciones_stripe_session_id'), table_name='transacciones')
    op.drop_index(op.f('ix_transacciones_fecha'), table_name='transacciones')
    op.drop_index(op.f('ix_transacciones_estado_pago'), table_name='transacciones')
    op.drop_index(op.f('ix_transacciones_comprador_id'), table_name='transacciones')
    op.drop_index('ix_transacciones_comprador_estado', table_name='transacciones')
    op.drop_index('ix_transacciones_app_estado', table_name='transacciones')
    op.drop_index(op.f('ix_transacciones_aplicacion_id'), table_name='transacciones')
    op.drop_table('transacciones')
    op.drop_index(op.f('ix_resenas_usuario_id'), table_name='resenas')
    op.drop_index(op.f('ix_resenas_aplicacion_id'), table_name='resenas')
    op.drop_table('resenas')
    op.drop_index(op.f('ix_reportes_usuario_id'), table_name='reportes')
    op.drop_index(op.f('ix_reportes_estado'), table_name='reportes')
    op.drop_index(op.f('ix_reportes_aplicacion_id'), table_name='reportes')
    op.drop_table('reportes')
    op.drop_index(op.f('ix_historial_interacciones_usuario_id'), table_name='historial_interacciones')
    op.drop_index('ix_historial_interacciones_usuario_fecha', table_name='historial_interacciones')
    op.drop_index(op.f('ix_historial_interacciones_tipo_accion'), table_name='historial_interacciones')
    op.drop_index(op.f('ix_historial_interacciones_aplicacion_id'), table_name='historial_interacciones')
    op.drop_table('historial_interacciones')
    op.drop_index(op.f('ix_suscripciones_push_usuario_id'), table_name='suscripciones_push')
    op.drop_index(op.f('ix_suscripciones_push_endpoint'), table_name='suscripciones_push')
    op.drop_table('suscripciones_push')
    op.drop_index('ix_notificaciones_usuario_leido', table_name='notificaciones')
    op.drop_index(op.f('ix_notificaciones_usuario_id'), table_name='notificaciones')
    op.drop_table('notificaciones')
    op.drop_index(op.f('ix_aplicaciones_vendedor_id'), table_name='aplicaciones')
    op.drop_index(op.f('ix_aplicaciones_titulo'), table_name='aplicaciones')
    op.drop_index(op.f('ix_aplicaciones_sello_calidad'), table_name='aplicaciones')
    op.drop_index('ix_aplicaciones_estado_fecha', table_name='aplicaciones')
    op.drop_index(op.f('ix_aplicaciones_estado'), table_name='aplicaciones')
    op.drop_index(op.f('ix_aplicaciones_categoria_id'), table_name='aplicaciones')
    op.drop_table('aplicaciones')
    op.drop_index(op.f('ix_usuarios_stripe_customer'), table_name='usuarios')
    op.drop_index(op.f('ix_usuarios_rol'), table_name='usuarios')
    op.drop_index(op.f('ix_usuarios_reset_token'), table_name='usuarios')
    op.drop_index(op.f('ix_usuarios_nombre'), table_name='usuarios')
    op.drop_index(op.f('ix_usuarios_correo'), table_name='usuarios')
    op.drop_table('usuarios')
    op.drop_index(op.f('ix_categorias_nombre'), table_name='categorias')
    op.drop_table('categorias')
