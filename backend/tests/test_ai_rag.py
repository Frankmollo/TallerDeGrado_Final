import re
import zipfile

import models
from services import ai_service, code_analyzer


def test_extract_relevant_code_context_prioritizes_matching_files(tmp_path):
    zip_path = tmp_path / "sample_app.zip"
    with zipfile.ZipFile(zip_path, "w") as zf:
        zf.writestr("alpha_utils.py", "def helper():\n    return 1\n")
        zf.writestr("beta_logger.py", "def log(msg):\n    print(msg)\n")
        zf.writestr("payments/stripe_checkout.py", "def create_stripe_checkout():\n    return 'session_id'\n")
        zf.writestr("README.md", "# Demo App\nSistema de ventas.\n")

    context, sources, tree = ai_service._extract_relevant_code_context(
        str(zip_path),
        "Como funciona stripe checkout?",
        max_files=2,
    )

    assert len(tree) == 4
    assert sources[0] == "payments/stripe_checkout.py"
    assert "create_stripe_checkout" in context


def test_chat_rag_app_detailed_returns_deterministic_fallback_without_client(tmp_path, monkeypatch):
    zip_path = tmp_path / "fallback_app.zip"
    with zipfile.ZipFile(zip_path, "w") as zf:
        zf.writestr("main.py", "from fastapi import FastAPI\napp = FastAPI()\n")

    monkeypatch.setattr(ai_service, "client", None)
    result = ai_service.chat_rag_app_detailed(
        app_id=99,
        user_query="Que stack usa?",
        zip_path=str(zip_path),
        app_metadata={"titulo": "App Demo", "tecnologia": "FastAPI, React", "descripcion": "Sistema académico"},
    )

    assert "App Demo" in result["respuesta"]
    assert "FastAPI, React" in result["respuesta"]
    assert "main.py" in result["fuentes"]


def test_normalize_chat_history_limits_and_maps_roles():
    raw = [
        {"role": "user" if i % 2 == 0 else "bot", "text": f"mensaje {i}"}
        for i in range(10)
    ]
    normalized = ai_service._normalize_chat_history(raw)

    assert len(normalized) == ai_service.MAX_CHAT_HISTORY_TURNS
    assert normalized[0]["content"] == "mensaje 4"
    assert normalized[1]["role"] == "assistant"


def test_compare_apps_with_ai_deterministic_fallback(monkeypatch):
    monkeypatch.setattr(ai_service, "client", None)
    app1 = {
        "id": 1,
        "titulo": "CRM Pro",
        "tecnologia": "React, FastAPI",
        "precio_venta": 250.0,
        "sello_calidad": True,
        "puntaje_auditoria": 88,
    }
    app2 = {
        "id": 2,
        "titulo": "ERP Lite",
        "tecnologia": "Vue, Django",
        "precio_venta": 180.0,
        "sello_calidad": False,
        "puntaje_auditoria": 64,
    }

    report = ai_service.compare_apps_with_ai(app1, app2, "Farmacia PyME")

    assert "CRM Pro" in report
    assert "ERP Lite" in report
    assert "Farmacia PyME" in report


def test_sbom_extraction_and_trl_computation(tmp_path):
    zip_path = tmp_path / "fullstack.zip"
    with zipfile.ZipFile(zip_path, "w") as zf:
        zf.writestr("backend/requirements.txt", "fastapi==0.115.0\nsqlalchemy>=2.0\n")
        zf.writestr("frontend/package.json", '{"dependencies": {"react": "^19.0.0", "vite": "^8.0.0"}}')

    sbom = code_analyzer.extract_sbom_from_zip(str(zip_path))
    names = {item["nombre"] for item in sbom}

    assert {"fastapi", "sqlalchemy", "react", "vite"}.issubset(names)

    trl = code_analyzer.compute_trl_level(
        has_code=True,
        has_readme=True,
        has_tests=True,
        has_deps=True,
        has_demo=True,
        audit_score=90,
        has_grade_a=True,
    )
    assert trl["nivel"] == 8


def test_generate_license_key_format():
    key = models.generate_license_key()
    assert re.match(r"^NXS-\d{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$", key)


def test_sandbox_zip_extractor_serves_web_assets_and_blocks_sensitive_files(tmp_path):
    zip_path = tmp_path / "calc.zip"
    with zipfile.ZipFile(zip_path, "w") as zf:
        zf.writestr("web/index.html", "<h1>Calculadora</h1>")
        zf.writestr("web/app.js", "console.log('ok');")
        zf.writestr("web/.env", "SECRET=123")
        zf.writestr("backend/main.py", "print('server')")

    assert code_analyzer.find_sandbox_entry_in_zip(str(zip_path)) == "web/index.html"

    html_asset = code_analyzer.read_sandbox_asset_from_zip(str(zip_path), "index.html")
    assert html_asset is not None
    assert b"Calculadora" in html_asset[0]
    assert "text/html" in html_asset[1]

    js_asset = code_analyzer.read_sandbox_asset_from_zip(str(zip_path), "app.js")
    assert js_asset is not None
    assert "javascript" in js_asset[1]

    assert code_analyzer.read_sandbox_asset_from_zip(str(zip_path), ".env") is None
    assert code_analyzer.read_sandbox_asset_from_zip(str(zip_path), "../backend/main.py") is None
