from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '1a09dac30633'
down_revision: Union[str, Sequence[str], None] = '14c9cffd10d7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('aplicacion_versiones',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('aplicacion_id', sa.Integer(), nullable=False),
    sa.Column('numero_version', sa.String(length=30), server_default=sa.text("'1.0.0'"), nullable=False),
    sa.Column('url_codigo', sa.String(length=500), nullable=False),
    sa.Column('notas_cambio', sa.Text(), nullable=True),
    sa.Column('checksum_sha256', sa.String(length=64), nullable=False),
    sa.Column('tamano_bytes', sa.Integer(), server_default=sa.text('0'), nullable=False),
    sa.Column('es_actual', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.Column('fecha_creacion', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('tamano_bytes >= 0', name='ck_aplicacion_versiones_tamano_non_negative'),
    sa.ForeignKeyConstraint(['aplicacion_id'], ['aplicaciones.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_aplicacion_versiones_aplicacion_id'), 'aplicacion_versiones', ['aplicacion_id'], unique=False)
    op.create_index('ix_aplicacion_versiones_app_actual', 'aplicacion_versiones', ['aplicacion_id', 'es_actual'], unique=False)
    op.create_table('auditorias_calidad',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('aplicacion_id', sa.Integer(), nullable=False),
    sa.Column('version_id', sa.Integer(), nullable=True),
    sa.Column('puntaje_total', sa.Integer(), nullable=False),
    sa.Column('complejidad_promedio', sa.Numeric(precision=6, scale=2), server_default=sa.text('0.00'), nullable=False),
    sa.Column('total_archivos', sa.Integer(), server_default=sa.text('0'), nullable=False),
    sa.Column('total_funciones', sa.Integer(), server_default=sa.text('0'), nullable=False),
    sa.Column('tiene_readme', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('tiene_tests', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('tiene_dependencias', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('hallazgos_seguridad_json', sa.Text(), server_default=sa.text("'[]'"), nullable=False),
    sa.Column('informe_llm', sa.Text(), nullable=True),
    sa.Column('aprobado_grado_a', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('fecha_auditoria', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('puntaje_total >= 0 AND puntaje_total <= 100', name='ck_auditorias_calidad_puntaje_range'),
    sa.CheckConstraint('total_archivos >= 0', name='ck_auditorias_calidad_archivos_non_negative'),
    sa.CheckConstraint('total_funciones >= 0', name='ck_auditorias_calidad_funciones_non_negative'),
    sa.ForeignKeyConstraint(['aplicacion_id'], ['aplicaciones.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['version_id'], ['aplicacion_versiones.id'], ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_auditorias_calidad_aplicacion_id'), 'auditorias_calidad', ['aplicacion_id'], unique=False)
    op.create_index(op.f('ix_auditorias_calidad_fecha_auditoria'), 'auditorias_calidad', ['fecha_auditoria'], unique=False)
    op.create_index(op.f('ix_auditorias_calidad_version_id'), 'auditorias_calidad', ['version_id'], unique=False)
    op.add_column('aplicaciones', sa.Column('demo_url', sa.String(length=500), nullable=True))


def downgrade() -> None:
    op.drop_column('aplicaciones', 'demo_url')
    op.drop_index(op.f('ix_auditorias_calidad_version_id'), table_name='auditorias_calidad')
    op.drop_index(op.f('ix_auditorias_calidad_fecha_auditoria'), table_name='auditorias_calidad')
    op.drop_index(op.f('ix_auditorias_calidad_aplicacion_id'), table_name='auditorias_calidad')
    op.drop_table('auditorias_calidad')
    op.drop_index('ix_aplicacion_versiones_app_actual', table_name='aplicacion_versiones')
    op.drop_index(op.f('ix_aplicacion_versiones_aplicacion_id'), table_name='aplicacion_versiones')
    op.drop_table('aplicacion_versiones')
