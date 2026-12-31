from __future__ import annotations


def test_health_config_and_docs(client):
    health = client.get("/api/health").json()
    assert health["status"] == "ok"
    assert health["service"] == "cyber-egg-basket"
    assert health["docs_enabled"] is True
    assert health["baseline_date"] == "2026-12-17"

    config = client.get("/api/config").json()
    assert config["site"]["name"] == "赛博鸡蛋篮子"
    assert "free_api" in config["labels"]["resource_types"]
    assert isinstance(config["disclaimer"], str) and "不" in config["disclaimer"]

    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").json()["info"]["title"] == "赛博鸡蛋篮子 · Cyber Egg Basket"


def test_seeded_inventory_and_public_status_rules(client):
    stats = client.get("/api/stats").json()
    # Fresh database: 34 baseline benefits split into active/pending/expired.
    assert stats["models"] == 11
    assert stats["platforms"] == 32
    assert stats["benefits_total"] == 34
    assert stats["benefits_active"] == 20
    assert stats["benefits_pending"] == 13
    assert stats["benefits_expired"] == 1

    active = client.get("/api/benefits?status=active&limit=100").json()
    pending = client.get("/api/benefits?status=pending&limit=100").json()
    assert len(active["items"]) == 20
    assert len(pending["items"]) == 13
    assert {b["status"] for b in active["items"]} == {"active"}
    assert {b["status"] for b in pending["items"]} == {"pending"}
    # Unverified C-level clues must never leak into the active list.
    assert all(b["verification_level"] in {"A", "B"} for b in active["items"])

    home = client.get("/api/home").json()
    assert home["stats"]["benefits_active"] == 20
    assert home["featured_models"]
    assert home["featured_benefits"]
    assert all(b["status"] == "active" for b in home["featured_benefits"])


def test_models_search_detail_and_errors(client):
    listing = client.get("/api/models?sort=demand&limit=50").json()
    assert listing["total"] == 11
    assert [m["id"] for m in listing["items"]][0] == "glm"

    search = client.get("/api/models?q=DeepSeek").json()
    assert search["total"] >= 1
    assert any(m["id"] == "deepseek" for m in search["items"])

    detail = client.get("/api/models/deepseek").json()
    assert detail["id"] == "deepseek"
    assert detail["active_benefits"]
    assert "demand" in detail and "basket_status" in detail

    missing = client.get("/api/models/not-a-real-model")
    assert missing.status_code == 404
    assert missing.json()["detail"]["code"] == "model_not_found"


def test_benefit_filters_and_detail(client):
    active = client.get("/api/benefits?status=active&limit=100").json()
    assert active["total"] == 20

    free_api = client.get("/api/benefits?status=active&resource_type=free_api&limit=100").json()
    assert free_api["total"] >= 1
    assert {b["resource_type"] for b in free_api["items"]} == {"free_api"}
    assert all(isinstance(b["acquisition_steps"], list) for b in free_api["items"])

    free_trial = client.get("/api/benefits?status=active&resource_type=free_trial&limit=100").json()
    assert free_trial["total"] >= 1
    assert {b["resource_type"] for b in free_trial["items"]} == {"free_trial"}

    strict = client.get(
        "/api/benefits?status=active&no_payment=true&no_real_name=true&limit=100"
    ).json()
    assert strict["total"] <= active["total"]
    assert all(
        b["requires_payment_binding"] is False and b["requires_real_name"] is False
        for b in strict["items"]
    )

    level_a = client.get("/api/benefits?status=active&verification_level=A&limit=100").json()
    assert level_a["total"] >= 1
    assert {b["verification_level"] for b in level_a["items"]} == {"A"}

    search = client.get("/api/benefits?status=active&q=智谱").json()
    assert search["total"] >= 1

    first = active["items"][0]["id"]
    detail = client.get(f"/api/benefits/{first}").json()
    assert detail["id"] == first
    assert isinstance(detail["requirements"], list)
    assert "quality_breakdown" in detail
    assert detail["guide"] is not None

    missing = client.get("/api/benefits/not-a-real-benefit")
    assert missing.status_code == 404
    assert missing.json()["detail"]["code"] == "benefit_not_found"

    assert client.get("/api/benefits?status=bogus").status_code == 422
    assert client.get("/api/benefits?no_payment=not-a-bool").status_code == 422


def test_activities_and_changes(client):
    activities = client.get("/api/activities").json()
    assert "items" in activities and isinstance(activities["items"], list)
    assert any(a["state"] == "ended" for a in activities["items"])

    ended = client.get("/api/activities?state=ended").json()
    assert all(a["state"] == "ended" for a in ended["items"])

    changes = client.get("/api/changes?limit=10").json()
    assert "labels" in changes
    assert isinstance(changes["items"], list)


def test_spa_routes_and_static_security_headers(client):
    for path in [
        "/", "/models", "/models/deepseek", "/benefits", "/benefits/zhipu-free-models",
        "/free-api", "/free-trials", "/guides", "/radar", "/wallet", "/compare", "/calendar",
        "/activities", "/changes", "/how-to-play", "/checklist", "/submit",
        "/submit/status", "/about", "/privacy",
    ]:
        response = client.get(path)
        assert response.status_code == 200, path
        assert "赛博鸡蛋篮子" in response.text

    admin = client.get("/admin")
    assert admin.status_code == 200
    assert "管理台" in admin.text

    css = client.get("/static/assets/css/app.css")
    assert css.status_code == 200
    assert css.headers["cache-control"] == "no-cache, must-revalidate"
    assert css.headers["x-content-type-options"] == "nosniff"
    assert css.headers["x-frame-options"] == "SAMEORIGIN"

    unknown_api = client.get("/api/does-not-exist")
    assert unknown_api.status_code == 404
    assert unknown_api.json()["detail"] == "API 路径不存在"


def test_docs_can_be_disabled(docs_off_client):
    assert docs_off_client.get("/api/health").json()["docs_enabled"] is False
    assert docs_off_client.get("/docs").status_code == 404
    assert docs_off_client.get("/redoc").status_code == 404
    assert docs_off_client.get("/openapi.json").status_code == 404
    # Normal SPA navigation still works when API docs are disabled.
    assert docs_off_client.get("/benefits").status_code == 200
