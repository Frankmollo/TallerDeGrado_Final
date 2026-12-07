import sys

sys.path.insert(0, ".")

from sqlalchemy import text

from database import engine

TABLES_TO_TRUNCATE = (
    "auditorias_calidad",
    "aplicacion_versiones",
    "auditoria_admin",
    "aplicacion_imagenes",
    "sesiones_refresh",
    "suscripciones",
    "reportes",
    "suscripciones_push",
    "historial_interacciones",
    "visitas_app",
    "notificaciones",
    "resenas",
    "transacciones",
    "aplicaciones",
    "categorias",
    "usuarios",
)


def reset_database() -> None:
    with engine.begin() as conn:
        conn.execute(text("SET LOCAL session_replication_role = 'replica';"))
        for tabla in TABLES_TO_TRUNCATE:
            conn.execute(text(f"TRUNCATE TABLE {tabla} RESTART IDENTITY CASCADE;"))
            print(f"Limpiada: {tabla}")
        conn.execute(text("SET LOCAL session_replication_role = 'origin';"))

    print("\nBase de datos limpia. Todas las tablas vacias.")


if __name__ == "__main__":
    reset_database()
