import sys

sys.path.insert(0, ".")

from sqlalchemy import text

from database import engine

CREATE_VISITAS_APP_TABLE_SQL = (
    "CREATE TABLE IF NOT EXISTS visitas_app ("
    "id SERIAL PRIMARY KEY, "
    "aplicacion_id INTEGER REFERENCES aplicaciones(id), "
    "ip_visitante VARCHAR, "
    "usuario_id INTEGER REFERENCES usuarios(id), "
    "fecha TIMESTAMP WITHOUT TIME ZONE DEFAULT now()"
    ");"
)

MIGRATIONS = (CREATE_VISITAS_APP_TABLE_SQL,)


def run_migrations() -> None:
    for sql in MIGRATIONS:
        try:
            with engine.begin() as conn:
                conn.execute(text(sql))
            print(f"OK: {sql.strip()}")
        except Exception as exc:
            print(f"WARN: {exc}")

    print("Migracion de VisitaApp completada.")


if __name__ == "__main__":
    run_migrations()
