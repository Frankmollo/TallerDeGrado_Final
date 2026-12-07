import ast
import hashlib
import json
import mimetypes
import os
import re
from typing import Dict, List, Optional, Tuple
import zipfile

MAX_ARCHIVE_SIZE_BYTES = 50 * 1024 * 1024
MAX_UNCOMPRESSED_BYTES = 120 * 1024 * 1024
MAX_ARCHIVE_ENTRIES = 2000
MAX_FILE_READ_BYTES = 256 * 1024
MAX_SANDBOX_ASSET_BYTES = 2 * 1024 * 1024
MAX_TREE_ITEMS = 120
GRADE_A_MIN_SCORE = 70
GRADE_A_MIN_CODE_FILES = 2

SANDBOX_ALLOWED_EXTENSIONS = {
    ".html",
    ".htm",
    ".css",
    ".js",
    ".mjs",
    ".json",
    ".svg",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".gif",
    ".ico",
    ".woff2",
    ".txt",
}

IGNORED_PATH_PARTS = {
    "node_modules",
    "venv",
    ".venv",
    "__pycache__",
    ".git",
    "dist",
    "build",
    ".next",
    ".idea",
    ".vscode",
    "__MACOSX",
}

CODE_EXTENSIONS = {
    ".py",
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
    ".java",
    ".cs",
    ".go",
    ".rb",
    ".php",
    ".dart",
    ".kt",
    ".swift",
    ".rs",
    ".cpp",
    ".c",
    ".h",
    ".html",
    ".css",
    ".sql",
}

DEPENDENCY_FILENAMES = {
    "requirements.txt",
    "pyproject.toml",
    "pipfile",
    "package.json",
    "pubspec.yaml",
    "pom.xml",
    "build.gradle",
    "cargo.toml",
    "go.mod",
    "composer.json",
}

SECURITY_PATTERNS: Tuple[Tuple[str, str, re.Pattern], ...] = (
    ("CRITICAL", "Uso de eval() detectado", re.compile(r"\beval\s*\(")),
    ("CRITICAL", "Uso de exec() detectado", re.compile(r"\bexec\s*\(")),
    ("CRITICAL", "Ejecución directa de shell vía os.system()", re.compile(r"\bos\.system\s*\(")),
    ("CRITICAL", "Subproceso con shell=True detectado", re.compile(r"subprocess\.[a-zA-Z_]+\([^)]*shell\s*=\s*True")),
    ("CRITICAL", "Deserialización insegura con pickle.loads()", re.compile(r"\bpickle\.loads\s*\(")),
    ("CRITICAL", "Clave privada o secreto Stripe/AWS embebido", re.compile(r"(sk_live_[0-9a-zA-Z]{16,}|AKIA[0-9A-Z]{16}|BEGIN (?:RSA |EC )?PRIVATE KEY)")),
    ("WARNING", "Posible inyección SQL por concatenación de consulta", re.compile(r"(?:SELECT|INSERT|UPDATE|DELETE)\s+.+\+\s*[a-zA-Z_]")),
)

JS_FUNCTION_PATTERN = re.compile(r"(?:\bfunction\s+[a-zA-Z0-9_]+\s*\(|\b(?:const|let|var)\s+[a-zA-Z0-9_]+\s*=\s*(?:async\s*)?\([^)]*\)\s*=>)")
JS_BRANCH_PATTERN = re.compile(r"\b(?:if|for|while|case|catch)\b|&&|\|\||\?")

CYCLOMATIC_AST_NODES = (
    ast.If,
    ast.For,
    ast.AsyncFor,
    ast.While,
    ast.ExceptHandler,
    ast.With,
    ast.AsyncWith,
    ast.Assert,
    ast.IfExp,
)


def compute_file_sha256(file_path: str) -> Tuple[str, int]:
    digest = hashlib.sha256()
    total_size = 0
    with open(file_path, "rb") as stream:
        while True:
            chunk = stream.read(65536)
            if not chunk:
                break
            digest.update(chunk)
            total_size += len(chunk)
    return digest.hexdigest(), total_size


def validate_zip_archive(zip_path: str) -> None:
    if not os.path.exists(zip_path):
        raise ValueError("Archivo ZIP no encontrado")
    if os.path.getsize(zip_path) > MAX_ARCHIVE_SIZE_BYTES:
        raise ValueError("El archivo ZIP supera el tamaño máximo permitido de 50 MB")
    if not zipfile.is_zipfile(zip_path):
        raise ValueError("El archivo no es un ZIP válido")

    total_uncompressed = 0
    with zipfile.ZipFile(zip_path, "r") as archive:
        entries = archive.infolist()
        if len(entries) > MAX_ARCHIVE_ENTRIES:
            raise ValueError("El archivo ZIP contiene demasiadas entradas")
        for info in entries:
            normalized = info.filename.replace("\\", "/")
            if normalized.startswith("/") or ".." in normalized.split("/"):
                raise ValueError("El archivo ZIP contiene rutas inválidas")
            total_uncompressed += info.file_size
            if total_uncompressed > MAX_UNCOMPRESSED_BYTES:
                raise ValueError("El tamaño descomprimido del ZIP excede el límite seguro")


def _is_ignored_path(normalized_path: str) -> bool:
    parts = [part for part in normalized_path.split("/") if part]
    return any(part in IGNORED_PATH_PARTS or part.startswith(".") for part in parts)


def _is_test_path(normalized_path: str) -> bool:
    lower = normalized_path.lower()
    basename = lower.rsplit("/", 1)[-1]
    parts = lower.split("/")
    return (
        "tests" in parts
        or "__tests__" in parts
        or basename.startswith("test_")
        or basename.endswith("_test.py")
        or ".test." in basename
        or ".spec." in basename
    )


def _analyze_python_source(source: str) -> Tuple[int, List[int]]:
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return 0, []

    complexities: List[int] = []
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            score = 1
            for child in ast.walk(node):
                if isinstance(child, CYCLOMATIC_AST_NODES):
                    score += 1
                elif isinstance(child, ast.BoolOp):
                    score += max(len(child.values) - 1, 1)
                elif isinstance(child, ast.comprehension):
                    score += 1 + len(child.ifs)
            complexities.append(score)

    return len(complexities), complexities


def _analyze_js_like_source(source: str) -> Tuple[int, List[int]]:
    func_count = len(JS_FUNCTION_PATTERN.findall(source))
    if func_count == 0:
        return 0, []
    branches = len(JS_BRANCH_PATTERN.findall(source))
    avg_complexity = max(1, round(1 + (branches / func_count)))
    return func_count, [avg_complexity] * func_count


def _scan_security_findings(normalized_path: str, source: str) -> List[Tuple[str, str]]:
    findings: List[Tuple[str, str]] = []
    for severity, message, pattern in SECURITY_PATTERNS:
        if pattern.search(source):
            findings.append((severity, f"[{severity}] {message} ({normalized_path})"))
    return findings


def _compute_quality_score(
    total_code_files: int,
    total_functions: int,
    avg_complexity: float,
    tiene_readme: bool,
    tiene_tests: bool,
    tiene_dependencias: bool,
    critical_count: int,
    warning_count: int,
) -> int:
    score = 0

    if total_code_files >= 5:
        score += 20
    elif total_code_files >= 2:
        score += 14
    elif total_code_files == 1:
        score += 6

    if total_functions >= 5:
        score += 10
    elif total_functions >= 1:
        score += 6

    if total_code_files > 0:
        if avg_complexity <= 6.0:
            score += 25
        elif avg_complexity <= 10.0:
            score += 18
        elif avg_complexity <= 15.0:
            score += 10
        else:
            score += 4

    if tiene_readme:
        score += 10
    if tiene_dependencias:
        score += 10
    if tiene_tests:
        score += 15

    security_points = max(0, 10 - (critical_count * 10) - (warning_count * 3))
    score += security_points

    if critical_count > 0:
        score = min(score, 55)

    return max(0, min(100, score))


def extract_archive_structure(zip_path: str) -> dict:
    validate_zip_archive(zip_path)
    archivos: List[dict] = []
    extensiones: Dict[str, int] = {}
    total_bytes = 0
    total_archivos = 0

    with zipfile.ZipFile(zip_path, "r") as archive:
        for info in archive.infolist():
            if info.is_dir():
                continue
            normalized = info.filename.replace("\\", "/")
            if _is_ignored_path(normalized):
                continue
            total_archivos += 1
            total_bytes += info.file_size
            ext = os.path.splitext(normalized)[1].lower() or "sin_ext"
            extensiones[ext] = extensiones.get(ext, 0) + 1
            if len(archivos) < MAX_TREE_ITEMS:
                archivos.append(
                    {
                        "ruta": normalized,
                        "tamano_bytes": info.file_size,
                        "extension": ext,
                    }
                )

    archivos.sort(key=lambda item: item["ruta"])
    return {
        "total_archivos": total_archivos,
        "tamano_total_bytes": total_bytes,
        "extensiones": extensiones,
        "archivos": archivos,
    }


def analyze_zip_quality(zip_path: str) -> dict:
    validate_zip_archive(zip_path)

    total_code_files = 0
    total_functions = 0
    all_complexities: List[int] = []
    tiene_readme = False
    tiene_tests = False
    tiene_dependencias = False
    findings: List[Tuple[str, str]] = []

    with zipfile.ZipFile(zip_path, "r") as archive:
        for info in archive.infolist():
            if info.is_dir():
                continue
            normalized = info.filename.replace("\\", "/")
            if _is_ignored_path(normalized):
                continue

            basename_lower = normalized.rsplit("/", 1)[-1].lower()
            if basename_lower.startswith("readme"):
                tiene_readme = True
            if basename_lower in DEPENDENCY_FILENAMES:
                tiene_dependencias = True
            if _is_test_path(normalized):
                tiene_tests = True

            ext = os.path.splitext(normalized)[1].lower()
            if ext not in CODE_EXTENSIONS:
                continue

            total_code_files += 1
            if info.file_size > MAX_FILE_READ_BYTES:
                continue

            try:
                with archive.open(info) as stream:
                    raw = stream.read(MAX_FILE_READ_BYTES)
                source = raw.decode("utf-8", errors="ignore")
            except (zipfile.BadZipFile, OSError):
                continue

            if ext == ".py":
                fn_count, fn_complexities = _analyze_python_source(source)
            elif ext in {".js", ".jsx", ".ts", ".tsx"}:
                fn_count, fn_complexities = _analyze_js_like_source(source)
            else:
                fn_count, fn_complexities = 0, []

            total_functions += fn_count
            all_complexities.extend(fn_complexities)
            findings.extend(_scan_security_findings(normalized, source))

    avg_complexity = (
        round(sum(all_complexities) / len(all_complexities), 2)
        if all_complexities
        else 1.0
    )
    critical_count = sum(1 for severity, _ in findings if severity == "CRITICAL")
    warning_count = sum(1 for severity, _ in findings if severity == "WARNING")
    hallazgos_textos = [text for _, text in findings[:25]]

    puntaje_total = _compute_quality_score(
        total_code_files=total_code_files,
        total_functions=total_functions,
        avg_complexity=avg_complexity,
        tiene_readme=tiene_readme,
        tiene_tests=tiene_tests,
        tiene_dependencias=tiene_dependencias,
        critical_count=critical_count,
        warning_count=warning_count,
    )

    aprobado_grado_a = (
        puntaje_total >= GRADE_A_MIN_SCORE
        and critical_count == 0
        and total_code_files >= GRADE_A_MIN_CODE_FILES
    )

    return {
        "puntaje_total": puntaje_total,
        "complejidad_promedio": avg_complexity,
        "total_archivos": total_code_files,
        "total_funciones": total_functions,
        "tiene_readme": tiene_readme,
        "tiene_tests": tiene_tests,
        "tiene_dependencias": tiene_dependencias,
        "hallazgos_seguridad": hallazgos_textos,
        "criticos": critical_count,
        "aprobado_grado_a": aprobado_grado_a,
    }


def extract_sbom_from_zip(zip_path: str, max_items: int = 30) -> List[Dict[str, str]]:
    if not zip_path or not os.path.exists(zip_path) or not zipfile.is_zipfile(zip_path):
        return []

    dependencies: List[Dict[str, str]] = []
    seen = set()

    try:
        with zipfile.ZipFile(zip_path, "r") as zf:
            for info in zf.infolist():
                if info.is_dir():
                    continue
                normalized = info.filename.replace("\\", "/")
                parts = [p for p in normalized.split("/") if p]
                if any(part.lower() in IGNORED_PATH_PARTS for part in parts):
                    continue
                filename = parts[-1].lower() if parts else ""

                if filename == "package.json":
                    try:
                        raw = zf.read(info.filename)[:MAX_FILE_READ_BYTES].decode("utf-8", errors="ignore")
                        parsed = json.loads(raw)
                        for section in ("dependencies", "devDependencies"):
                            deps_map = parsed.get(section)
                            if not isinstance(deps_map, dict):
                                continue
                            for pkg_name, pkg_ver in deps_map.items():
                                key = ("npm", str(pkg_name).lower())
                                if key in seen:
                                    continue
                                seen.add(key)
                                dependencies.append({
                                    "nombre": str(pkg_name),
                                    "version": str(pkg_ver),
                                    "ecosistema": "npm",
                                })
                                if len(dependencies) >= max_items:
                                    return dependencies
                    except (ValueError, KeyError, OSError):
                        continue

                elif filename == "requirements.txt":
                    try:
                        raw = zf.read(info.filename)[:MAX_FILE_READ_BYTES].decode("utf-8", errors="ignore")
                        for line in raw.splitlines():
                            cleaned = line.strip()
                            if not cleaned or cleaned.startswith("#") or cleaned.startswith("-"):
                                continue
                            match = re.match(r"^([A-Za-z0-9_.\-]+)\s*([=<>!~]+.+)?$", cleaned)
                            if not match:
                                continue
                            pkg_name = match.group(1)
                            pkg_ver = (match.group(2) or "*").strip()
                            key = ("pip", pkg_name.lower())
                            if key in seen:
                                continue
                            seen.add(key)
                            dependencies.append({
                                "nombre": pkg_name,
                                "version": pkg_ver,
                                "ecosistema": "pip",
                            })
                            if len(dependencies) >= max_items:
                                return dependencies
                    except (ValueError, KeyError, OSError):
                        continue
    except (zipfile.BadZipFile, OSError):
        return []

    return dependencies


def compute_trl_level(
    has_code: bool,
    has_readme: bool,
    has_tests: bool,
    has_deps: bool,
    has_demo: bool,
    audit_score: Optional[int],
    has_grade_a: bool,
) -> Dict[str, object]:
    if has_grade_a and has_demo and has_tests and (audit_score or 0) >= 85:
        return {
            "nivel": 8,
            "etiqueta": "TRL 8 — Sistema Completo y Calificado",
            "descripcion": "Código auditado Grado A con pruebas, dependencias declaradas y demo operativa.",
        }
    if has_grade_a and (has_demo or (audit_score or 0) >= 75):
        return {
            "nivel": 7,
            "etiqueta": "TRL 7 — Demostración en Entorno Operativo",
            "descripcion": "Software validado con Sello Grado A y listo para adopción en PyMEs.",
        }
    if has_code and has_deps and (has_readme or has_tests):
        return {
            "nivel": 6,
            "etiqueta": "TRL 6 — Prototipo Validado",
            "descripcion": "Arquitectura estructurada con dependencias reproducibles y documentación base.",
        }
    if has_code:
        return {
            "nivel": 5,
            "etiqueta": "TRL 5 — Validación en Entorno Relevante",
            "descripcion": "Código fuente empaquetado disponible para auditoría y pruebas técnicas.",
        }
    return {
        "nivel": 4,
        "etiqueta": "TRL 4 — Prueba de Concepto Académica",
        "descripcion": "Registro inicial en fase de estructuración.",
    }


def find_sandbox_entry_in_zip(zip_path: str) -> Optional[str]:
    if not zip_path or not os.path.exists(zip_path) or not zipfile.is_zipfile(zip_path):
        return None

    candidates: List[str] = []
    try:
        with zipfile.ZipFile(zip_path, "r") as zf:
            for info in zf.infolist():
                if info.is_dir():
                    continue
                normalized = info.filename.replace("\\", "/").lstrip("/")
                parts = [p for p in normalized.split("/") if p]
                if not parts or any(part.lower() in IGNORED_PATH_PARTS for part in parts):
                    continue
                if parts[-1].lower() == "index.html":
                    candidates.append(normalized)
    except (zipfile.BadZipFile, OSError):
        return None

    if not candidates:
        return None
    candidates.sort(key=lambda path: (path.count("/"), len(path), path))
    return candidates[0]


def read_sandbox_asset_from_zip(
    zip_path: str,
    requested_path: str = "",
) -> Optional[Tuple[bytes, str]]:
    entry_html = find_sandbox_entry_in_zip(zip_path)
    if not entry_html:
        return None

    base_dir = entry_html.rsplit("/", 1)[0] if "/" in entry_html else ""
    cleaned = (requested_path or "").replace("\\", "/").strip("/")
    if not cleaned:
        cleaned = "index.html"

    raw_segments = [seg for seg in cleaned.split("/") if seg]
    if any(seg in (".", "..") or "\x00" in seg for seg in raw_segments):
        return None

    target_rel = "/".join(raw_segments)
    ext = os.path.splitext(target_rel)[1].lower()
    if ext not in SANDBOX_ALLOWED_EXTENSIONS:
        return None

    full_entry = f"{base_dir}/{target_rel}" if base_dir else target_rel

    try:
        with zipfile.ZipFile(zip_path, "r") as zf:
            matched_info = None
            for info in zf.infolist():
                if info.is_dir():
                    continue
                normalized = info.filename.replace("\\", "/").lstrip("/")
                if normalized == full_entry:
                    matched_info = info
                    break
            if not matched_info or matched_info.file_size > MAX_SANDBOX_ASSET_BYTES:
                return None
            content = zf.read(matched_info.filename)
    except (zipfile.BadZipFile, KeyError, OSError):
        return None

    mime_type, _ = mimetypes.guess_type(target_rel)
    if ext in (".html", ".htm"):
        mime_type = "text/html; charset=utf-8"
    elif ext == ".css":
        mime_type = "text/css; charset=utf-8"
    elif ext in (".js", ".mjs"):
        mime_type = "application/javascript; charset=utf-8"
    elif not mime_type:
        mime_type = "application/octet-stream"

    return content, mime_type
