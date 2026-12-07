import os
from typing import List

from dotenv import load_dotenv
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session

load_dotenv()

from database import get_db
from routers import admin, ai, apps, auth, dashboard, notificaciones, reviews, stripe_router

UPLOAD_DIRECTORIES = (
    "uploads/avatars",
    "uploads/images",
    "uploads/zips",
)

API_ROUTERS = (
    auth.router,
    apps.router,
    dashboard.router,
    stripe_router.router,
    ai.router,
    reviews.router,
    notificaciones.router,
    admin.router,
)


def _ensure_upload_directories() -> None:
    for directory in UPLOAD_DIRECTORIES:
        os.makedirs(directory, exist_ok=True)


def _resolve_allowed_origins() -> List[str]:
    origins = []
    frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
    if frontend_url:
        origins.append(frontend_url)
    extra = os.getenv("CORS_ALLOW_ORIGINS", "")
    for item in extra.split(","):
        cleaned = item.strip().rstrip("/")
        if cleaned and cleaned not in origins:
            origins.append(cleaned)
    if os.getenv("APP_ENV", "development").lower() == "development":
        for dev_origin in ("http://localhost:5173", "http://127.0.0.1:5173", "http://localhost"):
            if dev_origin not in origins:
                origins.append(dev_origin)
    return origins


def _configure_cors(application: FastAPI) -> None:
    application.add_middleware(
        CORSMiddleware,
        allow_origins=_resolve_allowed_origins(),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )


def _mount_public_uploads(application: FastAPI) -> None:
    application.mount(
        "/uploads/images",
        StaticFiles(directory="uploads/images"),
        name="upload_images",
    )
    application.mount(
        "/uploads/avatars",
        StaticFiles(directory="uploads/avatars"),
        name="upload_avatars",
    )


def _register_routers(application: FastAPI) -> None:
    for router in API_ROUTERS:
        application.include_router(router)


app = FastAPI(
    title="Marketplace Académico API",
    description="API para el ecosistema de emprendimiento digital UAGRM",
    version="1.0.0",
)

_configure_cors(app)
_ensure_upload_directories()
_mount_public_uploads(app)
_register_routers(app)


@app.get("/")
def read_root():
    return {"message": "¡API de NexusApp funcionando correctamente!", "version": "1.0.0"}


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ok", "db": "conectado"}
    except Exception:
        return JSONResponse(
            status_code=503,
            content={"status": "error", "db": "desconectado"},
        )
