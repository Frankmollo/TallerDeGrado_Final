from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f470af0042bb'
down_revision: Union[str, Sequence[str], None] = '1a09dac30633'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('transacciones', sa.Column('clave_licencia', sa.String(length=40), nullable=True))
    op.add_column('transacciones', sa.Column('tipo_licencia', sa.String(length=30), server_default=sa.text("'COMERCIAL'"), nullable=False))
    op.create_index(op.f('ix_transacciones_clave_licencia'), 'transacciones', ['clave_licencia'], unique=True)


def downgrade() -> None:
    op.drop_index(op.f('ix_transacciones_clave_licencia'), table_name='transacciones')
    op.drop_column('transacciones', 'tipo_licencia')
    op.drop_column('transacciones', 'clave_licencia')
