from starlette.websockets import WebSocketDisconnect

from tests.conftest import login_and_get_headers


def test_health_and_public_marketplace(client):
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok", "db": "conectado"}

    assert client.get("/api/apps/").status_code == 200
    assert client.get("/api/apps/categorias").status_code == 200


def test_protected_endpoints_require_jwt(client):
    assert client.get("/api/admin/stats").status_code == 401
    assert client.get("/api/dashboard/compras/4").status_code == 401
    assert client.get("/api/apps/1/download").status_code == 401
    assert client.post("/api/ai/search", json={"query": "crm"}).status_code == 401
    assert client.post("/api/stripe/create-checkout-session?app_id=1").status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_public_zips_and_init_admin_disabled(client):
    assert client.get("/uploads/zips/nonexistent.zip").status_code == 404
    assert client.post("/api/admin/init-admin").status_code == 404


def test_register_admin_escalation_blocked(client):
    response = client.post(
        "/api/auth/register",
        json={
            "nombre": "Unauthorized Admin",
            "correo": "escalate_test@example.com",
            "rol": "ADMIN",
            "password": "password123",
        },
    )
    assert response.status_code == 422


def test_forgot_password_never_leaks_code(client):
    response = client.post("/api/auth/forgot-password", json={"correo": "juan@nexus.com"})
    assert response.status_code == 200
    assert "codigo_recuperacion" not in response.json()


def test_buyer_rbac_idor_and_refresh_lifecycle(client):
    headers, payload = login_and_get_headers(client, "juan@nexus.com", "123456")
    buyer_id = payload["user"]["id"]
    refresh_token = payload["refresh_token"]

    assert client.get("/api/auth/me", headers=headers).status_code == 200
    assert client.get("/api/admin/stats", headers=headers).status_code == 403
    assert client.get(f"/api/dashboard/compras/{buyer_id + 1}", headers=headers).status_code == 403

    compras = client.get(f"/api/dashboard/compras/{buyer_id}", headers=headers)
    assert compras.status_code == 200
    for item in compras.json():
        assert item["estado"] == "COMPLETADO"
        assert "/uploads/zips/" not in str(item["aplicacion"].get("url_codigo") or "")

    refreshed = client.post("/api/auth/refresh", json={"refresh_token": refresh_token})
    assert refreshed.status_code == 200
    rotated_refresh = refreshed.json()["refresh_token"]
    assert client.post("/api/auth/refresh", json={"refresh_token": refresh_token}).status_code == 401

    assert client.post("/api/auth/logout", json={"refresh_token": rotated_refresh}).status_code == 200
    assert client.post("/api/auth/refresh", json={"refresh_token": rotated_refresh}).status_code == 401


def test_websocket_requires_valid_jwt(client):
    headers, payload = login_and_get_headers(client, "juan@nexus.com", "123456")
    buyer_id = payload["user"]["id"]
    access_token = payload["access_token"]
    assert headers["Authorization"].startswith("Bearer ")

    rejected = False
    try:
        with client.websocket_connect(f"/api/notificaciones/ws/{buyer_id}"):
            pass
    except WebSocketDisconnect as exc:
        rejected = exc.code == 1008
    assert rejected

    with client.websocket_connect(f"/api/notificaciones/ws/{buyer_id}?token={access_token}") as ws:
        ws.send_text("ping")
        assert ws.receive_text() == "pong"
