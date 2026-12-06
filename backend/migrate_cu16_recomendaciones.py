import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from database import engine
import models


def run_migration() -> None:
    models.Base.metadata.create_all(bind=engine)
    print("OK: tabla historial_interacciones creada (o ya existia).")


if __name__ == "__main__":
    run_migration()
