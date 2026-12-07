import os
import sys

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)
os.chdir(BACKEND_DIR)

from fastapi.testclient import TestClient
import pytest

import main


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(main.app)


def login_and_get_headers(client: TestClient, correo: str, password: str) -> tuple[dict, dict]:
    response = client.post("/api/auth/login", json={"correo": correo, "password": password})
    assert response.status_code == 200, response.text
    payload = response.json()
    return {"Authorization": f"Bearer {payload['access_token']}"}, payload
