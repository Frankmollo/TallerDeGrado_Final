from tests.conftest import login_and_get_headers


def test_real_metrics_and_normalized_gallery(client):
    admin_headers, _ = login_and_get_headers(client, "admin@nexus.com", "123456")
    seller_headers, seller_payload = login_and_get_headers(client, "carlos@nexus.com", "123456")
    seller_id = seller_payload["user"]["id"]

    me = client.get("/api/auth/me", headers=seller_headers)
    assert me.status_code == 200
    me_body = me.json()
    assert "mensajes_chat_ia" in me_body
    assert "manuales_generados_mes" in me_body

    apps = client.get("/api/apps/").json()
    assert len(apps) > 0
    assert len(apps[0]["imagenes"]) >= 1

    stats = client.get("/api/admin/stats", headers=admin_headers)
    assert stats.status_code == 200
    assert isinstance(stats.json()["tasa_actividad"], (int, float))

    sales = client.get(f"/api/dashboard/ventas/{seller_id}", headers=seller_headers)
    assert sales.status_code == 200
    assert isinstance(sales.json()["tasa_conversion"], (int, float))
    assert isinstance(sales.json()["total_visitas"], int)


def test_moderation_blocks_seller_self_approval_and_records_audit(client):
    admin_headers, _ = login_and_get_headers(client, "admin@nexus.com", "123456")
    seller_headers, seller_payload = login_and_get_headers(client, "carlos@nexus.com", "123456")
    seller_id = seller_payload["user"]["id"]

    portfolio = client.get(f"/api/apps/portfolio/{seller_id}", headers=seller_headers).json()
    assert len(portfolio) > 0
    app_id = portfolio[0]["id"]
    original_estado = portfolio[0]["estado"]

    try:
        res_review = client.put(
            f"/api/admin/apps/{app_id}/estado",
            headers=admin_headers,
            json={"estado": "EN_REVISION", "motivo": "Prueba pytest"},
        )
        assert res_review.status_code == 200

        assert client.patch(f"/api/apps/{app_id}/toggle", headers=seller_headers).status_code == 403
        assert (
            client.put(
                f"/api/apps/{app_id}",
                headers=seller_headers,
                json={"estado": "ACTIVA"},
            ).status_code
            == 403
        )
    finally:
        restored = client.put(
            f"/api/admin/apps/{app_id}/estado",
            headers=admin_headers,
            json={"estado": original_estado, "motivo": "Restauración pytest"},
        )
        assert restored.status_code == 200

    audits = client.get("/api/admin/auditoria", headers=admin_headers)
    assert audits.status_code == 200
    assert any(row["entidad_id"] == app_id for row in audits.json())

    invalid_report = client.put(
        "/api/admin/reportes/99999/estado?estado=INVALIDO",
        headers=admin_headers,
    )
    assert invalid_report.status_code == 400
