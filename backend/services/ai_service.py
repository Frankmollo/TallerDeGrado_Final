import json
import os
import re
import zipfile
from typing import Any, Dict, List, Optional

import chromadb
from dotenv import load_dotenv
from groq import Groq

load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None

CHROMA_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "chroma_db")
chroma_client = chromadb.PersistentClient(path=CHROMA_PATH)
collection = chroma_client.get_or_create_collection(name="apps_collection")

VALID_CODE_EXTENSIONS = (".py", ".js", ".ts", ".html", ".css", ".md", ".json", ".java", ".php")
IGNORED_ARCHIVE_SEGMENTS = {"node_modules", "venv", ".venv", "__pycache__"}
MAX_CHARS_PER_ARCHIVE_FILE = 3000


def _is_relevant_archive_entry(entry_path: str) -> bool:
    if entry_path.endswith("/") or not entry_path.endswith(VALID_CODE_EXTENSIONS):
        return False
    segments = set(entry_path.replace("\\", "/").split("/"))
    return segments.isdisjoint(IGNORED_ARCHIVE_SEGMENTS)


def _extract_code_context(zip_path: str, max_files: int = 5, max_chars: int = 15000) -> str:
    if not zip_path or not os.path.exists(zip_path):
        return "No se pudo encontrar el archivo ZIP."
    if not zipfile.is_zipfile(zip_path):
        return "Error al leer ZIP: el archivo no es un ZIP válido."

    extracted_parts: List[str] = []
    total_chars = 0
    try:
        with zipfile.ZipFile(zip_path, "r") as zip_ref:
            relevant_entries = [
                entry for entry in zip_ref.namelist() if _is_relevant_archive_entry(entry)
            ]
            for entry in relevant_entries[:max_files]:
                if total_chars >= max_chars:
                    break
                try:
                    with zip_ref.open(entry) as entry_file:
                        content = entry_file.read().decode("utf-8", errors="ignore")
                        snippet = f"\n--- {entry} ---\n{content[:MAX_CHARS_PER_ARCHIVE_FILE]}\n"
                        extracted_parts.append(snippet)
                        total_chars += len(snippet)
                except (KeyError, OSError, zipfile.BadZipFile):
                    continue
    except (zipfile.BadZipFile, OSError) as exc:
        return f"Error al leer ZIP: {exc}"

    return "".join(extracted_parts)[:max_chars]


def _request_chat_completion(prompt: str) -> str:
    response = client.chat.completions.create(
        messages=[{"role": "user", "content": prompt}],
        model=GROQ_MODEL,
    )
    return response.choices[0].message.content or ""


def _parse_json_array_response(raw_text: str) -> List[Dict[str, Any]]:
    match = re.search(r"\[.*\]", raw_text.strip(), re.DOTALL)
    if not match:
        return []
    try:
        parsed = json.loads(match.group(0))
    except json.JSONDecodeError:
        return []
    return parsed if isinstance(parsed, list) else []


def _is_quality_approved(verdict_text: str) -> bool:
    normalized = verdict_text.strip().upper()
    if re.search(r"\bNO\s+APROBADO\b", normalized) or re.search(r"\bRECHAZADO\b", normalized):
        return False
    return bool(re.search(r"\bAPROBADO\b", normalized))


def _serialize_apps_summary(apps_data: List[Dict[str, Any]], description_limit: int) -> str:
    compact_items = [
        {
            "id": app["id"],
            "titulo": app["titulo"],
            "descripcion": (app.get("descripcion") or "")[:description_limit],
            "tecnologia": app.get("tecnologia") or "",
        }
        for app in apps_data
    ]
    return json.dumps(compact_items, ensure_ascii=False)


def suggest_price(
    titulo: str,
    descripcion: str,
    tecnologia: str,
    zip_path: Optional[str] = None,
) -> str:
    if not client:
        return "Sugerencia IA (Simulada): Bs. 150 - Bs. 300"

    contexto_zip = ""
    if zip_path and os.path.exists(zip_path):
        contexto_zip = _extract_code_context(zip_path, max_files=4, max_chars=8000)

    prompt_parts = [
        "Eres un experto en evaluación de software para un MARKETPLACE ACADÉMICO UNIVERSITARIO en Bolivia.",
        "CONTEXTO CRÍTICO:",
        "- Los vendedores son ESTUDIANTES UNIVERSITARIOS vendiendo el código fuente de sus proyectos semestrales, tesis o emprendimientos iniciales.",
        "- Los compradores son otros estudiantes o pequeños negocios locales con presupuesto limitado.",
        "- Los precios DEBEN ser simbólicos y muy accesibles. El rango normal es entre Bs. 50 y Bs. 1000.",
        "- NUNCA sugieras precios corporativos exorbitantes (como Bs. 10,000 o Bs. 60,000), sin importar lo avanzado que suene el proyecto, porque sigue siendo un proyecto académico universitario sin soporte empresarial.",
        "",
        "Basado en los siguientes datos de esta aplicación académica, sugiere un rango de precio realista (en Bolivianos - Bs) para vender el código fuente.",
        "",
        f"Título: {titulo}",
        f"Descripción: {descripcion or ''}",
        f"Tecnologías: {tecnologia or ''}",
    ]

    if contexto_zip:
        prompt_parts.extend([
            "",
            "Además, aquí tienes un extracto parcial del código fuente subido por el vendedor:",
            contexto_zip,
            "Evalúa la calidad arquitectónica, complejidad de la base de datos o lógica de negocio mostrada en este código para dar un precio más preciso al valor real del sistema.",
        ])
    else:
        prompt_parts.extend([
            "",
            "(El usuario no ha subido el archivo ZIP todavía, por lo que debes estimar basado únicamente en el texto descriptivo proporcionado).",
        ])

    prompt_parts.extend([
        "",
        "Responde ÚNICAMENTE con el rango sugerido y una brevísima justificación de una o dos líneas.",
        'Ejemplo: "Bs. 250 - Bs. 400. (Sistema complejo con alta demanda en Pymes locales. El código muestra buena estructura modular)."',
    ])

    try:
        return _request_chat_completion("\n".join(prompt_parts)).strip()
    except Exception as exc:
        return f"Error al generar sugerencia: {exc}"


def analyze_code_for_quality(zip_path: str, titulo: str) -> bool:
    if not client:
        return True

    context = _extract_code_context(zip_path)
    prompt = "\n".join([
        f'Evalúa si la siguiente aplicación ("{titulo}") tiene una estructura de código aceptable para recibir un "Sello Grado A" (aprobado).',
        "Solo revisa si el código se ve coherente y bien estructurado.",
        "",
        "Código extraído (parcial):",
        context,
        "",
        'Responde ÚNICAMENTE con "APROBADO" o "RECHAZADO".',
    ])

    try:
        verdict = _request_chat_completion(prompt)
        return _is_quality_approved(verdict)
    except Exception:
        return False


def generate_documentation(zip_path: str, titulo: str) -> str:
    if not client:
        return f"# Manual de {titulo}\n\nDocumentación generada automáticamente."

    context = _extract_code_context(zip_path)
    prompt = "\n".join([
        f"Eres un Technical Writer. Genera un breve Manual de Usuario en formato Markdown puro para la aplicación '{titulo}'.",
        "Usa este código fuente parcial como contexto para entender qué hace:",
        "",
        context,
        "",
        "Incluye estrictamente estas secciones con formato `#`:",
        "- Descripción General",
        "- Requisitos o Tecnologías",
        "- Guía de Uso Básica",
        "",
        'INSTRUCCIÓN CRÍTICA: NO incluyas ninguna introducción conversacional, ni saludos, ni explicaciones previas como "Aquí tienes el manual" o "Como technical writer he analizado". Empieza INMEDIATAMENTE con `# Manual de Usuario`. Tu respuesta debe ser SOLO código Markdown válido.',
    ])

    try:
        return _request_chat_completion(prompt)
    except Exception as exc:
        return f"Error al generar documentación: {exc}"


def index_app_for_search(
    app_id: int,
    titulo: str,
    descripcion: str,
    tecnologia: str,
    manual_text: str,
) -> None:
    document_text = (
        f"Título: {titulo}\n"
        f"Descripción: {descripcion or ''}\n"
        f"Tecnologías: {tecnologia or ''}\n\n"
        f"Manual/Contexto:\n{manual_text or ''}"
    )
    collection.upsert(
        documents=[document_text],
        metadatas=[{"app_id": app_id, "titulo": titulo}],
        ids=[str(app_id)],
    )


def semantic_search(query: str, n_results: int = 3) -> List[int]:
    try:
        results = collection.query(query_texts=[query], n_results=n_results)
        metadatas = results.get("metadatas") or []
        if metadatas and metadatas[0]:
            return [meta["app_id"] for meta in metadatas[0]]
        return []
    except Exception:
        return []


def advanced_ai_search(
    query: str,
    apps_data: List[Dict[str, Any]],
    limit: int = 3,
) -> List[Dict[str, Any]]:
    if not client or not apps_data:
        return []

    apps_context = _serialize_apps_summary(apps_data, description_limit=200)
    prompt = "\n".join([
        "Eres una IA experta en recomendación de software de un marketplace.",
        f'El usuario está buscando: "{query}"',
        "",
        "Aquí tienes la lista de aplicaciones disponibles en formato JSON:",
        apps_context,
        "",
        f"Tu tarea es encontrar hasta las {limit} aplicaciones que mejor resuelvan el problema del usuario, analizando profundamente su título, descripción y tecnología.",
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

    try:
        raw_response = _request_chat_completion(prompt)
        return _parse_json_array_response(raw_response)
    except Exception as exc:
        print(f"Error en advanced_ai_search: {exc}")
        return []


def chat_rag_app(app_id: int, user_query: str, zip_path: Optional[str] = None) -> str:
    if not client:
        return "Chat IA (Simulado): No tengo respuesta en este momento."

    try:
        result = collection.get(ids=[str(app_id)])
        documents = result.get("documents") or []
        context = documents[0] if documents else ""

        codigo_context = ""
        if zip_path and os.path.exists(zip_path):
            codigo_context = _extract_code_context(zip_path, max_files=10, max_chars=25000)

        prompt_parts = [
            "Eres el ingeniero en jefe y asistente técnico experto de esta aplicación en un marketplace. Un usuario potencial tiene una duda.",
            "",
            "Toda la información que tienes disponible sobre la aplicación:",
            context,
        ]

        if codigo_context:
            prompt_parts.extend([
                "",
                "Además, he inspeccionado el código fuente directamente (ZIP) y aquí tienes algunos extractos críticos de sus archivos:",
                codigo_context,
                "",
                "Usa ESTOS extractos de código para responder de forma técnica y exacta.",
            ])

        prompt_parts.extend([
            "",
            "REGLAS ESTRICTAS PARA TU RESPUESTA:",
            "1. RESPONDE DE MANERA DIRECTA Y AL GRANO.",
            '2. NO uses introducciones, saludos ni despedidas (ej. "¡Hola!", "Es una excelente pregunta", "Como ingeniero en jefe...").',
            "3. Ve directamente a la respuesta técnica basándote en la información.",
            "4. Sé conciso pero técnico.",
            "5. OBLIGATORIO: Al final de tu respuesta, agrega una conclusión resumida y clara (1 o 2 oraciones) con el veredicto final a la pregunta del usuario.",
            "",
            f"Pregunta del usuario: {user_query}",
        ])

        return _request_chat_completion("\n".join(prompt_parts))
    except Exception as exc:
        return f"Error en el chat: {exc}"


def generate_recommendations(
    perfil_intereses: Dict[str, int],
    apps_data: List[Dict[str, Any]],
    excluir_ids: Optional[List[int]] = None,
) -> List[Dict[str, Any]]:
    if not client or not apps_data:
        return [{"id": app["id"], "razon": "Recomendado para ti"} for app in apps_data[:4]]

    excluded_set = set(excluir_ids or [])
    apps_nuevas = [app for app in apps_data if app["id"] not in excluded_set]
    if not apps_nuevas:
        return []

    perfil_sorted = sorted(perfil_intereses.items(), key=lambda item: item[1], reverse=True)
    perfil_texto = "\n".join(
        f"- {titulo}: {pts} puntos de interés" for titulo, pts in perfil_sorted[:8]
    )

    apps_context = _serialize_apps_summary(apps_nuevas[:20], description_limit=180)
    prompt = "\n".join([
        "Eres un motor de recomendaciones de un marketplace de software universitario.",
        "",
        "PERFIL DE INTERESES DEL USUARIO (basado en sus visitas, lectura de documentación y compras):",
        perfil_texto,
        "",
        "APLICACIONES DISPONIBLES EN EL MARKETPLACE (que el usuario aún NO ha visto):",
        apps_context,
        "",
        "Tu tarea: selecciona las 4 aplicaciones más relevantes para este usuario basándote en su perfil de intereses.",
        "Para cada recomendación, escribe una razón corta y personalizada (máximo 12 palabras) que mencione su conexión con lo que ya le interesó.",
        "",
        "Formato de respuesta OBLIGATORIO (solo el JSON, sin markdown):",
        '[{"id": 1, "razon": "Similar al sistema ecommerce que revisaste, con módulo de pagos."}]',
        "",
        "Si no hay apps relevantes, devuelve []. Devuelve SOLO el JSON.",
    ])

    try:
        raw_response = _request_chat_completion(prompt)
        return _parse_json_array_response(raw_response)
    except Exception as exc:
        print(f"Error en generate_recommendations: {exc}")
        return []
