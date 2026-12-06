from sqlalchemy import text

from database import engine

COLUMN_MIGRATIONS = (
    (
        "sugerencias_precio_diarias",
        "ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS sugerencias_precio_diarias INTEGER DEFAULT 0",
    ),
    (
        "manuales_generados_mes",
        "ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS manuales_generados_mes INTEGER DEFAULT 0",
    ),
    (
        "fecha_ultima_actividad",
        "ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS fecha_ultima_actividad TIMESTAMP DEFAULT CURRENT_TIMESTAMP",
    ),
)


def upgrade() -> None:
    for column_name, statement in COLUMN_MIGRATIONS:
        try:
            with engine.begin() as conn:
                conn.execute(text(statement))
            print(f"Columna {column_name} añadida")
        except Exception as exc:
            print(f"Error o ya existe {column_name}:", exc)


if __name__ == "__main__":
    upgrade()
