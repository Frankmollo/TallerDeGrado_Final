import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

load_dotenv()

from database import engine
import models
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


def _configure_cors(application: FastAPI) -> None:
    application.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )


def _register_routers(application: FastAPI) -> None:
    for router in API_ROUTERS:
        application.include_router(router)


models.Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Marketplace Académico API",
    description="API para el ecosistema de emprendimiento digital UAGRM",
    version="1.0.0",
)

_configure_cors(app)
_ensure_upload_directories()
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")
_register_routers(app)


@app.get("/")
def read_root():
    return {"message": "¡API de NexusApp funcionando correctamente!", "version": "1.0.0"}


@app.get("/health")
def health_check():
    return {"status": "ok", "db": "conectado"}
