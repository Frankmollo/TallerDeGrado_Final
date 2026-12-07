import datetime
import json
import os
import shutil
from typing import Dict, List, Literal, Optional
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db
import models
from services import ai_service, code_analyzer
from services.security_service import ensure_owner_or_admin, get_current_user, require_seller

router = APIRouter(prefix="/api/ai", tags=["Inteligencia Artificial"])

TEMP_UPLOADS_DIR = "temp_uploads"
RECENT_INTERACTION_WINDOW_MINUTES = 10
MAX_INTERACTION_HISTORY = 60


class ChatHistoryItem(BaseModel):
    role: Literal["user", "bot", "assistant"]
    text: str


class ChatRequest(BaseModel):
    usuario_id: Optional[int] = None
    pregunta: str
    historial: Optional[List[ChatHistoryItem]] = None


class SemanticSearchRequest(BaseModel):
    usuario_id: Optional[int] = None
    query: str
    limit: int = 3


class AIActionRequest(BaseModel):
    usuario_id: Optional[int] = None


class TrackRequest(BaseModel):
    usuario_id: Optional[int] = None
    app_id: int
    tipo_accion: str


class CompareAppsRequest(BaseModel):
    app_id_1: int
    app_id_2: int
    necesidad: Optional[str] = None


def _get_app_or_404(db: Session, app_id: int) -> models.Aplicacion:
    app = db.query(models.Aplicacion).filter(models.Aplicacion.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Aplicación no encontrada")
    return app


def _get_owned_app_with_code(
    db: Session,
    app_id: int,
    usuario: models.Usuario,
) -> models.Aplicacion:
    app = _get_app_or_404(db, app_id)
    ensure_owner_or_admin(usuario, app.vendedor_id)
    if not app.url_codigo:
        raise HTTPException(status_code=400, detail="La aplicación no tiene código fuente (ZIP)")
    return app


def _resolve_zip_path(url_codigo: Optional[str]) -> Optional[str]:
    if not url_codigo:
        return None
    return os.path.join(os.getcwd(), url_codigo.lstrip("/"))


def _save_temp_upload(usuario_id: int, upload: UploadFile) -> str:
    os.makedirs(TEMP_UPLOADS_DIR, exist_ok=True)
    safe_filename = os.path.basename(upload.filename or "upload.zip")
    temp_filename = f"temp_{usuario_id}_{uuid.uuid4().hex}_{safe_filename}"
    temp_path = os.path.join(TEMP_UPLOADS_DIR, temp_filename)
    with open(temp_path, "wb") as buffer:
        shutil.copyfileobj(upload.file, buffer)
    return temp_path


def _remove_temp_file(file_path: Optional[str]) -> None:
    if file_path and os.path.exists(file_path):
        try:
            os.remove(file_path)
        except OSError:
            pass


def _reset_expired_counters(usuario: models.Usuario, hoy: datetime.date) -> None:
    if not usuario.fecha_ultima_actividad:
        return
    last_date = usuario.fecha_ultima_actividad.date()
    if last_date < hoy:
        usuario.consultas_ia = 0
        usuario.mensajes_chat_ia = 0
        usuario.sugerencias_precio_diarias = 0
    if last_date.month != hoy.month or last_date.year != hoy.year:
        usuario.manuales_generados_mes = 0


def check_and_update_limits(usuario: models.Usuario, action: str) -> None:
    now = models.utc_now()
    _reset_expired_counters(usuario, now.date())
    usuario.fecha_ultima_actividad = now

    is_premium = usuario.plan_suscripcion == models.PlanSuscripcion.PREMIUM.value

    if action == "search":
        limit = 20 if is_premium else 3
        if usuario.consultas_ia >= limit:
            raise HTTPException(status_code=403, detail=f"Límite diario de búsquedas alcanzado ({limit}).")
        usuario.consultas_ia += 1
    elif action == "chat":
        limit = 99999 if is_premium else 5
        if usuario.mensajes_chat_ia >= limit:
            limit_label = limit if not is_premium else "ilimitado"
            raise HTTPException(status_code=403, detail=f"Límite diario de chat alcanzado ({limit_label}).")
        usuario.mensajes_chat_ia += 1
    elif action == "suggest_price":
        limit = 10 if is_premium else 1
        if usuario.sugerencias_precio_diarias >= limit:
            raise HTTPException(status_code=403, detail=f"Límite diario de sugerencias alcanzado ({limit}).")
        usuario.sugerencias_precio_diarias += 1
    elif action == "manual":
        limit = 10 if is_premium else 1
        if usuario.manuales_generados_mes >= limit:
            raise HTTPException(status_code=403, detail=f"Límite mensual de manuales alcanzado ({limit}).")
        usuario.manuales_generados_mes += 1


def _get_active_apps(db: Session) -> List[models.Aplicacion]:
    return (
        db.query(models.Aplicacion)
        .join(models.Usuario, models.Aplicacion.vendedor_id == models.Usuario.id)
        .filter(models.Aplicacion.estado == models.EstadoApp.ACTIVA.value)
        .all()
    )


def _sort_by_ai_order(items: List[dict], ai_results: List[dict]) -> List[dict]:
    id_to_order = {r["id"]: idx for idx, r in enumerate(ai_results) if "id" in r}
    items.sort(key=lambda item: id_to_order.get(item["id"], 999))
    return items


@router.post("/suggest-price")
async def suggest_price(
    usuario_id: Optional[int] = Form(None),
    titulo: str = Form(...),
    descripcion: str = Form(...),
    tecnologia: str = Form(...),
    codigo_zip: UploadFile = File(None),
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_seller),
):
    check_and_update_limits(current_user, "suggest_price")

    temp_zip_path = None
    try:
        if codigo_zip and codigo_zip.filename:
            temp_zip_path = _save_temp_upload(current_user.id, codigo_zip)
        sugerencia = ai_service.suggest_price(titulo, descripcion, tecnologia, temp_zip_path)
    finally:
        _remove_temp_file(temp_zip_path)

    db.commit()
    return {"sugerencia": sugerencia}


@router.post("/chat/{app_id}")
def chat_with_app(
    app_id: int,
    req: ChatRequest,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    app = _get_app_or_404(db, app_id)
    check_and_update_limits(current_user, "chat")

    zip_path = _resolve_zip_path(app.url_codigo)
    history_payload = [
        {"role": item.role, "text": item.text}
        for item in (req.historial or [])
    ]
    result = ai_service.chat_rag_app_detailed(
        app_id=app_id,
        user_query=req.pregunta,
        zip_path=zip_path,
        history=history_payload,
        app_metadata={
            "titulo": app.titulo,
            "descripcion": app.descripcion,
            "tecnologia": app.tecnologia,
        },
    )
    db.commit()
    return {
        "respuesta": result["respuesta"],
        "fuentes": result["fuentes"],
    }


def _serialize_app_for_comparison(db: Session, app: models.Aplicacion) -> Dict[str, object]:
    latest_audit = (
        db.query(models.AuditoriaCalidad)
        .filter(models.AuditoriaCalidad.aplicacion_id == app.id)
        .order_by(models.AuditoriaCalidad.fecha_auditoria.desc(), models.AuditoriaCalidad.id.desc())
        .first()
    )
    resenas = app.resenas or []
    promedio = round(sum(r.estrellas for r in resenas) / len(resenas), 1) if resenas else 0.0
    return {
        "id": app.id,
        "titulo": app.titulo,
        "descripcion": (app.descripcion or "")[:300],
        "tecnologia": app.tecnologia or "",
        "precio_venta": float(app.precio_venta or 0),
        "sello_calidad": bool(app.sello_calidad),
        "puntaje_auditoria": latest_audit.puntaje_total if latest_audit else None,
        "promedio_resenas": promedio,
        "visitas": int(app.visitas or 0),
    }


@router.post("/compare")
def compare_applications(
    req: CompareAppsRequest,
    db: Session = Depends(get_db),
    _: models.Usuario = Depends(get_current_user),
):
    if req.app_id_1 == req.app_id_2:
        raise HTTPException(status_code=400, detail="Debes seleccionar dos aplicaciones diferentes para comparar")

    app1 = _get_app_or_404(db, req.app_id_1)
    app2 = _get_app_or_404(db, req.app_id_2)

    data1 = _serialize_app_for_comparison(db, app1)
    data2 = _serialize_app_for_comparison(db, app2)
    analisis = ai_service.compare_apps_with_ai(data1, data2, req.necesidad)

    return {
        "app_1": data1,
        "app_2": data2,
        "analisis": analisis,
    }


@router.post("/search")
def semantic_search(
    req: SemanticSearchRequest,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    check_and_update_limits(current_user, "search")

    active_apps = _get_active_apps(db)
    apps_data = [
        {
            "id": app.id,
            "titulo": app.titulo,
            "descripcion": app.descripcion,
            "tecnologia": app.tecnologia,
        }
        for app in active_apps
    ]

    ai_results = ai_service.advanced_ai_search(req.query, apps_data, req.limit)
    db.commit()

    if not ai_results:
        return []

    results_map = {r["id"]: r.get("razon", "") for r in ai_results if "id" in r}
    if not results_map:
        return []

    apps = db.query(models.Aplicacion).filter(models.Aplicacion.id.in_(list(results_map.keys()))).all()
    response = [
        {
            "id": app.id,
            "titulo": app.titulo,
            "descripcion": app.descripcion,
            "precio_venta": float(app.precio_venta),
            "sello_calidad": app.sello_calidad,
            "imagenes_urls": app.imagenes_urls,
            "tecnologia": app.tecnologia,
            "url_manual": app.url_manual,
            "razon_ia": results_map.get(app.id, ""),
        }
        for app in apps
    ]
    return _sort_by_ai_order(response, ai_results)


@router.post("/analyze-quality/{app_id}")
def analyze_quality(
    app_id: int,
    req: Optional[AIActionRequest] = None,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_seller),
):
    app = _get_owned_app_with_code(db, app_id, current_user)

    zip_path = _resolve_zip_path(app.url_codigo)
    if not zip_path:
        raise HTTPException(status_code=400, detail="Archivo ZIP no encontrado")

    try:
        metrics = code_analyzer.analyze_zip_quality(zip_path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    informe = ai_service.summarize_quality_audit(app.titulo, metrics)
    current_version = (
        db.query(models.AplicacionVersion)
        .filter(
            models.AplicacionVersion.aplicacion_id == app.id,
            models.AplicacionVersion.es_actual == True,
        )
        .order_by(models.AplicacionVersion.fecha_creacion.desc())
        .first()
    )

    audit = models.AuditoriaCalidad(
        aplicacion_id=app.id,
        version_id=current_version.id if current_version else None,
        puntaje_total=metrics["puntaje_total"],
        complejidad_promedio=metrics["complejidad_promedio"],
        total_archivos=metrics["total_archivos"],
        total_funciones=metrics["total_funciones"],
        tiene_readme=metrics["tiene_readme"],
        tiene_tests=metrics["tiene_tests"],
        tiene_dependencias=metrics["tiene_dependencias"],
        hallazgos_seguridad_json=json.dumps(metrics["hallazgos_seguridad"], ensure_ascii=False),
        informe_llm=informe,
        aprobado_grado_a=metrics["aprobado_grado_a"],
    )
    db.add(audit)
    app.sello_calidad = metrics["aprobado_grado_a"]
    db.commit()
    db.refresh(audit)

    return {
        "sello_calidad": app.sello_calidad,
        "auditoria": {
            "id": audit.id,
            "puntaje_total": audit.puntaje_total,
            "complejidad_promedio": float(audit.complejidad_promedio),
            "total_archivos": audit.total_archivos,
            "total_funciones": audit.total_funciones,
            "tiene_readme": audit.tiene_readme,
            "tiene_tests": audit.tiene_tests,
            "tiene_dependencias": audit.tiene_dependencias,
            "hallazgos_seguridad": metrics["hallazgos_seguridad"],
            "informe_llm": audit.informe_llm,
            "aprobado_grado_a": audit.aprobado_grado_a,
            "fecha_auditoria": audit.fecha_auditoria,
        },
    }


@router.post("/generate-manual/{app_id}")
def generate_manual(
    app_id: int,
    req: Optional[AIActionRequest] = None,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_seller),
):
    app = _get_owned_app_with_code(db, app_id, current_user)
    check_and_update_limits(current_user, "manual")

    zip_path = _resolve_zip_path(app.url_codigo)
    manual = ai_service.generate_documentation(zip_path, app.titulo)
    app.manual_markdown = manual

    ai_service.index_app_for_search(app.id, app.titulo, app.descripcion, app.tecnologia, manual)
    db.commit()
    return {"manual_markdown": manual}


@router.post("/track")
def track_interaction(
    req: TrackRequest,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    peso = models.PESOS_INTERACCION.get(req.tipo_accion, 1)
    hace_diez_min = models.utc_now() - datetime.timedelta(
        minutes=RECENT_INTERACTION_WINDOW_MINUTES
    )
    reciente = db.query(models.HistorialInteraccion).filter(
        models.HistorialInteraccion.usuario_id == current_user.id,
        models.HistorialInteraccion.aplicacion_id == req.app_id,
        models.HistorialInteraccion.tipo_accion == req.tipo_accion,
        models.HistorialInteraccion.fecha >= hace_diez_min,
    ).first()

    if not reciente:
        interaccion = models.HistorialInteraccion(
            usuario_id=current_user.id,
            aplicacion_id=req.app_id,
            tipo_accion=req.tipo_accion,
            peso=peso,
        )
        db.add(interaccion)
        db.commit()

    return {"ok": True}


@router.get("/recommendations/{usuario_id}")
def get_recommendations(
    usuario_id: int,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    ensure_owner_or_admin(current_user, usuario_id)

    historial = (
        db.query(models.HistorialInteraccion)
        .filter(models.HistorialInteraccion.usuario_id == usuario_id)
        .order_by(models.HistorialInteraccion.fecha.desc())
        .limit(MAX_INTERACTION_HISTORY)
        .all()
    )
    if not historial:
        return []

    app_ids_vistos = list({entry.aplicacion_id for entry in historial})
    apps_vistas = db.query(models.Aplicacion).filter(models.Aplicacion.id.in_(app_ids_vistos)).all()
    titulo_por_id = {app.id: app.titulo for app in apps_vistas}

    perfil: Dict[str, int] = {}
    for entry in historial:
        titulo = titulo_por_id.get(entry.aplicacion_id, f"App #{entry.aplicacion_id}")
        perfil[titulo] = perfil.get(titulo, 0) + entry.peso

    todas_activas = _get_active_apps(db)
    apps_data = [
        {
            "id": app.id,
            "titulo": app.titulo,
            "descripcion": app.descripcion,
            "tecnologia": app.tecnologia,
            "precio_venta": float(app.precio_venta),
            "sello_calidad": app.sello_calidad,
            "imagenes_urls": app.imagenes_urls,
        }
        for app in todas_activas
    ]

    cache_key = f"{usuario_id}:{hash(tuple(sorted(perfil.items())))}"
    ai_results = ai_service.generate_recommendations(
        perfil,
        apps_data,
        excluir_ids=app_ids_vistos,
        cache_key=cache_key,
    )
    if not ai_results:
        return []

    ids_recomendados = [r["id"] for r in ai_results if "id" in r]
    if not ids_recomendados:
        return []

    razon_map = {r["id"]: r.get("razon", "") for r in ai_results if "id" in r}
    apps_db = db.query(models.Aplicacion).filter(models.Aplicacion.id.in_(ids_recomendados)).all()

    response = [
        {
            "id": app.id,
            "titulo": app.titulo,
            "descripcion": app.descripcion,
            "precio_venta": float(app.precio_venta),
            "tecnologia": app.tecnologia,
            "sello_calidad": app.sello_calidad,
            "imagenes_urls": app.imagenes_urls,
            "razon_ia": razon_map.get(app.id, "Recomendado para ti"),
        }
        for app in apps_db
    ]
    return _sort_by_ai_order(response, ai_results)
