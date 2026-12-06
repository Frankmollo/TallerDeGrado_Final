from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '14c9cffd10d7'
down_revision: Union[str, Sequence[str], None] = 'ec6b612d7b7b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('auditoria_admin',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('admin_id', sa.Integer(), nullable=False),
    sa.Column('entidad', sa.String(length=50), nullable=False),
    sa.Column('entidad_id', sa.Integer(), nullable=False),
    sa.Column('accion', sa.String(length=60), nullable=False),
    sa.Column('motivo', sa.Text(), nullable=True),
    sa.Column('fecha', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['admin_id'], ['usuarios.id'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_auditoria_admin_accion'), 'auditoria_admin', ['accion'], unique=False)
    op.create_index(op.f('ix_auditoria_admin_admin_id'), 'auditoria_admin', ['admin_id'], unique=False)
    op.create_index('ix_auditoria_admin_entidad', 'auditoria_admin', ['entidad', 'entidad_id'], unique=False)
    op.create_index(op.f('ix_auditoria_admin_fecha'), 'auditoria_admin', ['fecha'], unique=False)
    op.create_table('aplicacion_imagenes',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('aplicacion_id', sa.Integer(), nullable=False),
    sa.Column('url', sa.String(length=500), nullable=False),
    sa.Column('orden', sa.Integer(), server_default=sa.text('0'), nullable=False),
    sa.Column('es_principal', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('fecha_creacion', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('orden >= 0', name='ck_aplicacion_imagenes_orden_non_negative'),
    sa.ForeignKeyConstraint(['aplicacion_id'], ['aplicaciones.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_aplicacion_imagenes_aplicacion_id'), 'aplicacion_imagenes', ['aplicacion_id'], unique=False)
    op.create_index('ix_aplicacion_imagenes_app_orden', 'aplicacion_imagenes', ['aplicacion_id', 'orden'], unique=False)
    op.add_column('usuarios', sa.Column('mensajes_chat_ia', sa.Integer(), server_default=sa.text('0'), nullable=False))


def downgrade() -> None:
    op.drop_column('usuarios', 'mensajes_chat_ia')
    op.drop_index('ix_aplicacion_imagenes_app_orden', table_name='aplicacion_imagenes')
    op.drop_index(op.f('ix_aplicacion_imagenes_aplicacion_id'), table_name='aplicacion_imagenes')
    op.drop_table('aplicacion_imagenes')
    op.drop_index(op.f('ix_auditoria_admin_fecha'), table_name='auditoria_admin')
    op.drop_index('ix_auditoria_admin_entidad', table_name='auditoria_admin')
    op.drop_index(op.f('ix_auditoria_admin_admin_id'), table_name='auditoria_admin')
    op.drop_index(op.f('ix_auditoria_admin_accion'), table_name='auditoria_admin')
    op.drop_table('auditoria_admin')
