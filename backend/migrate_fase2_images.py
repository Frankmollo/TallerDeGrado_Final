import sys

sys.path.insert(0, ".")

from sqlalchemy import text

from database import engine

MIGRATIONS = (
    "ALTER TABLE aplicaciones ADD COLUMN IF NOT EXISTS imagenes_urls TEXT;",
)


def run_migrations() -> None:
    for sql in MIGRATIONS:
        try:
            with engine.begin() as conn:
                conn.execute(text(sql))
            print(f"OK: {sql}")
        except Exception as exc:
            print(f"WARN: {sql}\n   -> {exc}")

    print("\nMigracion de imagenes_urls completada.")


if __name__ == "__main__":
    run_migrations()
