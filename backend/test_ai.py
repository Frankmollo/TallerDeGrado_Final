import json
import os
from typing import Any, Dict, List

from dotenv import load_dotenv

load_dotenv()

from groq import Groq

from database import SessionLocal
from models import Aplicacion, EstadoApp
from services import ai_service

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None


def _fetch_active_apps_payload() -> List[Dict[str, Any]]:
    db = SessionLocal()
    try:
        apps = (
            db.query(Aplicacion)
            .filter(Aplicacion.estado == EstadoApp.ACTIVA.value)
            .all()
        )
        print("Apps activas:", [app.titulo for app in apps])
        return [
            {
                "id": app.id,
                "titulo": app.titulo,
                "descripcion": app.descripcion or "",
                "tecnologia": app.tecnologia or "",
            }
            for app in apps
        ]
    finally:
        db.close()


def _build_raw_search_prompt(apps_data: List[Dict[str, Any]], query: str) -> str:
    apps_context = json.dumps(
        [
            {
                "id": app["id"],
                "titulo": app["titulo"],
                "descripcion": (app.get("descripcion") or "")[:200],
                "tecnologia": app.get("tecnologia") or "",
            }
            for app in apps_data
        ],
        ensure_ascii=False,
    )
    return "\n".join([
        "Eres una IA experta en recomendación de software de un marketplace.",
        f'El usuario está buscando: "{query}"',
        "",
        "Aquí tienes la lista de aplicaciones disponibles en formato JSON:",
        apps_context,
        "",
        "Tu tarea es encontrar hasta las 3 aplicaciones que mejor resuelvan el problema del usuario, analizando profundamente su título, descripción y tecnología.",
        'Piensa "fuera de la caja": si el usuario busca "construcción", aplicaciones que analicen "planos" o generen "presupuestos" son altamente relevantes.',
        "",
        'Debes devolver ÚNICAMENTE un array JSON válido con los IDs de las aplicaciones recomendadas y una breve pero convincente razón del porqué (máximo 15 palabras) con un tono profesional y "wow".',
        "",
        "Formato esperado exacto:",
        "[",
        '  {"id": 1, "razon": "Recomendado: Analiza planos 2D y genera presupuestos automáticos con alta precisión."}',
        "]",
        "Si no hay ninguna aplicación que sirva ni remotamente, devuelve []. No incluyas bloques de código markdown como ```json o texto extra, SOLO el JSON crudo.",
    ])


def _run_raw_groq_test(apps_data: List[Dict[str, Any]], query: str) -> None:
    print("\n--- RAW LLM TEST ---")
    if not client:
        print("Error: No se ha configurado la API Key de Groq en .env")
        return

    prompt = _build_raw_search_prompt(apps_data, query)
    try:
        response = client.chat.completions.create(
            messages=[{"role": "user", "content": prompt}],
            model=GROQ_MODEL,
        )
        print("RAW TEXT:")
        print(response.choices[0].message.content)
    except Exception as exc:
        print("Error generating content:", exc)


def run_ai_search_test() -> None:
    query = "construccion"
    apps_data = _fetch_active_apps_payload()
    result = ai_service.advanced_ai_search(query, apps_data)
    print("Resultado de la función (parseado):", result)
    _run_raw_groq_test(apps_data, query)


if __name__ == "__main__":
    run_ai_search_test()
