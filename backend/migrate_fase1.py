import sys

sys.path.insert(0, ".")

from sqlalchemy import text

from database import engine

MIGRATIONS = (
    "ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS telefono VARCHAR;",
    "ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS descripcion TEXT;",
    "ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS foto_url VARCHAR;",
    "ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS reset_token VARCHAR;",
    "ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS reset_token_expiry TIMESTAMP;",
)


def run_migrations() -> None:
    for sql in MIGRATIONS:
        try:
            with engine.begin() as conn:
                conn.execute(text(sql))
            print(f"OK: {sql}")
        except Exception as exc:
            print(f"WARN: {sql}\n   -> {exc}")

    print("\nMigracion completada.")


if __name__ == "__main__":
    run_migrations()
