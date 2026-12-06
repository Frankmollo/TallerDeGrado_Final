from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'ec6b612d7b7b'
down_revision: Union[str, Sequence[str], None] = '11caa04f8497'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('sesiones_refresh',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('usuario_id', sa.Integer(), nullable=False),
    sa.Column('token_hash', sa.String(length=128), nullable=False),
    sa.Column('expira_en', sa.DateTime(timezone=True), nullable=False),
    sa.Column('revocado', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('ip', sa.String(length=64), nullable=True),
    sa.Column('user_agent', sa.String(length=300), nullable=True),
    sa.Column('fecha_creacion', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_sesiones_refresh_expira_en'), 'sesiones_refresh', ['expira_en'], unique=False)
    op.create_index(op.f('ix_sesiones_refresh_token_hash'), 'sesiones_refresh', ['token_hash'], unique=True)
    op.create_index(op.f('ix_sesiones_refresh_usuario_id'), 'sesiones_refresh', ['usuario_id'], unique=False)
    op.create_index('ix_sesiones_refresh_usuario_revocado', 'sesiones_refresh', ['usuario_id', 'revocado'], unique=False)
    op.create_table('suscripciones',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('usuario_id', sa.Integer(), nullable=False),
    sa.Column('plan', sa.String(length=20), server_default=sa.text("'PREMIUM'"), nullable=False),
    sa.Column('stripe_subscription_id', sa.String(length=255), nullable=True),
    sa.Column('estado', sa.String(length=20), server_default=sa.text("'ACTIVA'"), nullable=False),
    sa.Column('fecha_inicio', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('fecha_fin_periodo', sa.DateTime(timezone=True), nullable=True),
    sa.Column('cancelar_al_final', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('fecha_creacion', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("estado IN ('ACTIVA', 'CANCELADA', 'EXPIRADA', 'INCOMPLETA')", name='ck_suscripciones_estado'),
    sa.CheckConstraint("plan IN ('BASICO', 'PREMIUM')", name='ck_suscripciones_plan'),
    sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_suscripciones_estado'), 'suscripciones', ['estado'], unique=False)
    op.create_index(op.f('ix_suscripciones_stripe_subscription_id'), 'suscripciones', ['stripe_subscription_id'], unique=True)
    op.create_index('ix_suscripciones_usuario_estado', 'suscripciones', ['usuario_id', 'estado'], unique=False)
    op.create_index(op.f('ix_suscripciones_usuario_id'), 'suscripciones', ['usuario_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_suscripciones_usuario_id'), table_name='suscripciones')
    op.drop_index('ix_suscripciones_usuario_estado', table_name='suscripciones')
    op.drop_index(op.f('ix_suscripciones_stripe_subscription_id'), table_name='suscripciones')
    op.drop_index(op.f('ix_suscripciones_estado'), table_name='suscripciones')
    op.drop_table('suscripciones')
    op.drop_index('ix_sesiones_refresh_usuario_revocado', table_name='sesiones_refresh')
    op.drop_index(op.f('ix_sesiones_refresh_usuario_id'), table_name='sesiones_refresh')
    op.drop_index(op.f('ix_sesiones_refresh_token_hash'), table_name='sesiones_refresh')
    op.drop_index(op.f('ix_sesiones_refresh_expira_en'), table_name='sesiones_refresh')
    op.drop_table('sesiones_refresh')
