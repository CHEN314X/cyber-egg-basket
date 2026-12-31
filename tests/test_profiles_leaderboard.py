from __future__ import annotations

import pytest

ADMIN_HEADERS = {"X-Admin-Token": "test-admin-token"}


def _aa_html(models: list[tuple[str, str, float]]) -> str:
    rows = []
    for name, developer, score in models:
        rows.append(
            "<tr>"
            f"<td><img alt=\"{developer}\">{name}</td>"
            f"<td>{score}</td><td>$1.25</td><td>2.5</td><td>1.0</td><td>128K</td><td>View</td>"
            "</tr>"
        )
    return (
        "<html><body><table><thead>"
        "<tr><th></th><th>Intelligence</th><th>Price</th><th>Speed</th><th>Latency</th><th>Context</th><th>Features</th></tr>"
        "<tr><th>Model</th><th>Artificial Analysis Intelligence Index</th><th>Cost per Task USD</th>"
        "<th>Time per Task Minutes</th><th>First Answer Token (s)</th><th>Context Window</th><th>Further Analysis</th></tr>"
        "</thead><tbody>" + "".join(rows) + "</tbody></table></body></html>"
    )


def _base_models() -> list[tuple[str, str, float]]:
    return [(f"Model {index}", f"Provider {index}", float(101 - index)) for index in range(1, 51)]


def _profile_payload() -> dict:
    return {
        "model_id": "spark",
        "version_label": "Spark-Test-2026",
        "architecture": "测试架构",
        "total_params": "测试总参数",
        "active_params": "测试激活参数",
        "modalities": "文本",
        "context_window": "128K",
        "license": "官方未披露",
        "open_source_status": "未开放权重",
        "deployment_requirement": "仅 API",
        "reasoning_control": "官方未披露",
        "positioning": "测试定位",
        "bottom_line": "测试结论",
        "training": {
            "data_summary": "测试数据", "pretraining": "测试预训练", "post_training": "测试后训练",
            "optimization": "测试优化", "disclosure": "测试透明度",
        },
        "assessments": {
            "strengths": ["测试优点一", "测试优点二", "测试优点三", "测试优点四"],
            "weaknesses": ["测试缺点一", "测试缺点二", "测试缺点三", "测试缺点四"],
            "use_cases": ["场景一", "场景二", "场景三"],
            "avoid_scenarios": ["规避一", "规避二", "规避三"],
        },
        "sources": [{"title": "测试来源", "url": "https://example.com/source", "source_type": "official"}],
    }


def test_public_profiles_compare_and_model_detail(client):
    listing = client.get("/api/profiles").json()
    assert listing["total"] == 10
    assert {item["model_id"] for item in listing["items"]} == {
        "deepseek", "qwen", "kimi", "glm", "doubao", "minimax", "hunyuan", "ernie", "mimo", "stepfun",
    }
    assert all(item["verification_status"] == "published" for item in listing["items"])
    assert listing["items"][0]["training"]["data_summary"]
    assert listing["items"][0]["assessments"]["strengths"]
    assert listing["items"][0]["sources"]

    detail = client.get("/api/profiles")
    first = detail.json()["items"][0]["id"]
    assert client.get(f"/api/profiles/{first}").json()["id"] == first

    model = client.get("/api/models/deepseek").json()
    assert len(model["profiles"]) == 1
    assert "DeepSeek-V4" in model["profiles"][0]["version_label"]

    ids = [item["id"] for item in listing["items"][:3]]
    comparison = client.get("/api/compare", params={"ids": ",".join(map(str, ids))}).json()
    assert comparison["count"] == 3
    assert [item["id"] for item in comparison["items"]] == ids
    assert comparison["dimensions"]
    assert any(item["key"] == "license" for item in comparison["dimensions"])
    assert len(comparison["items"][0]["training"]) == 5

    assert client.get("/api/compare", params={"ids": str(ids[0])}).status_code == 400
    assert client.get("/api/compare", params={"ids": ",".join(map(str, ids * 3))}).status_code == 400
    assert client.get("/api/compare", params={"ids": "not-a-number"}).status_code == 400
    missing = client.get("/api/profiles/999999")
    assert missing.status_code == 404
    assert missing.json()["detail"]["code"] == "profile_not_found"


def test_profile_admin_lifecycle_is_hidden_until_approved(client):
    assert client.get("/api/admin/profiles").status_code == 401
    admin_list = client.get("/api/admin/profiles", headers=ADMIN_HEADERS).json()
    assert admin_list["total"] == 11
    spark = next(item for item in admin_list["items"] if item["model_id"] == "spark")
    assert spark["verification_status"] == "pending"
    assert client.get(f"/api/profiles/{spark['id']}").status_code == 404

    created = client.post("/api/admin/profiles", headers=ADMIN_HEADERS, json=_profile_payload())
    assert created.status_code == 200, created.text
    profile = created.json()["profile"]
    profile_id = profile["id"]
    assert profile["verification_status"] == "draft"
    assert client.get(f"/api/profiles/{profile_id}").status_code == 404

    # Draft cannot be approved directly; submit first.
    assert client.post(
        f"/api/admin/profiles/{profile_id}/status", headers=ADMIN_HEADERS, json={"action": "approve"}
    ).status_code == 400
    submitted = client.post(
        f"/api/admin/profiles/{profile_id}/status", headers=ADMIN_HEADERS, json={"action": "submit"}
    )
    assert submitted.status_code == 200
    assert submitted.json()["profile"]["verification_status"] == "pending"
    rejected = client.post(
        f"/api/admin/profiles/{profile_id}/status", headers=ADMIN_HEADERS,
        json={"action": "reject", "note": "需要补充参数"},
    )
    assert rejected.status_code == 200
    assert rejected.json()["profile"]["verification_status"] == "rejected"
    # Rejected -> draft via edit, then submit and approve.
    edited = client.put(f"/api/admin/profiles/{profile_id}", headers=ADMIN_HEADERS, json={"version_label": "Spark-Test-2026-v2"})
    assert edited.status_code == 200
    assert edited.json()["profile"]["verification_status"] == "draft"
    assert client.post(
        f"/api/admin/profiles/{profile_id}/status", headers=ADMIN_HEADERS, json={"action": "submit"}
    ).status_code == 200
    approved = client.post(
        f"/api/admin/profiles/{profile_id}/status", headers=ADMIN_HEADERS, json={"action": "approve"}
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["profile"]["verification_status"] == "published"
    assert client.get(f"/api/profiles/{profile_id}").status_code == 200

    # Editing a published profile withdraws it until re-approved.
    update = client.put(f"/api/admin/profiles/{profile_id}", headers=ADMIN_HEADERS, json={"positioning": "新的定位"})
    assert update.status_code == 200
    assert update.json()["profile"]["verification_status"] == "pending"
    assert client.get(f"/api/profiles/{profile_id}").status_code == 404
    assert client.get("/api/compare", params={"ids": f"{profile_id},{spark['id']}"}).status_code == 400
    assert client.post(
        f"/api/admin/profiles/{profile_id}/status", headers=ADMIN_HEADERS, json={"action": "approve"}
    ).json()["profile"]["verification_status"] == "published"

    # Missing required data blocks publication.
    incomplete = client.post(
        "/api/admin/profiles", headers=ADMIN_HEADERS,
        json={**_profile_payload(), "version_label": "Spark-Incomplete", "architecture": "", "sources": []},
    )
    assert incomplete.status_code == 200
    incomplete_id = incomplete.json()["profile"]["id"]
    assert client.post(
        f"/api/admin/profiles/{incomplete_id}/status", headers=ADMIN_HEADERS, json={"action": "submit"}
    ).status_code == 200
    blocked = client.post(
        f"/api/admin/profiles/{incomplete_id}/status", headers=ADMIN_HEADERS, json={"action": "approve"}
    )
    assert blocked.status_code == 400
    assert blocked.json()["detail"]["code"] == "profile_status_invalid"


def test_leaderboard_sync_history_changes_failure_and_rollback(client):
    initial = client.get("/api/leaderboard").json()
    assert initial["status"] == "pending"
    assert initial["current"] is None
    source_ids = {source["id"] for source in initial["sources"]}
    assert source_ids == {"aa", "lmarena"}
    assert next(source for source in initial["sources"] if source["id"] == "lmarena")["enabled"] is False

    # LMArena is optional and must not be backfilled with AA data.
    lmarena = client.get("/api/leaderboard", params={"source": "lmarena"}).json()
    assert lmarena["status"] == "unavailable"
    assert lmarena["current"] is None
    assert client.get("/api/leaderboard", params={"source": "does-not-exist"}).status_code == 404

    assert client.post("/api/admin/leaderboard/aa/sync", json={"html": _aa_html(_base_models())}).status_code == 401
    first = client.post(
        "/api/admin/leaderboard/aa/sync", headers=ADMIN_HEADERS, json={"html": _aa_html(_base_models())}
    )
    assert first.status_code == 200
    assert first.json()["ok"] is True
    first_id = first.json()["snapshot_id"]
    current = client.get("/api/leaderboard").json()
    assert current["status"] == "ready"
    entries = current["current"]["entries"]
    assert len(entries) == 50
    assert entries[0]["rank"] == 1 and entries[-1]["rank"] == 50
    assert entries[0]["model_name"] == "Model 1" and entries[0]["developer"] == "Provider 1"
    assert entries[0]["change_label"] == "first" and entries[0]["change_label_text"] == "首次同步"
    assert entries[0]["summary"]
    assert current["current"]["source_updated_at"] is None
    assert "来源未标注更新日期" in current["current"]["source_updated_note"]
    assert len(current["current"]["method_version"]) > 5
    assert current["disclaimer"]
    assert len(current["history"]) == 1

    # Second snapshot: swap top two, drop Model 50, introduce a new entrant.
    second_models = [("Model 2", "Provider 2", 100.0), ("Model 1", "Provider 1", 99.0)]
    second_models += [(f"Model {index}", f"Provider {index}", float(101 - index)) for index in range(3, 50)]
    second_models.append(("New Model", "New Provider", 10.0))
    second = client.post(
        "/api/admin/leaderboard/aa/sync", headers=ADMIN_HEADERS, json={"html": _aa_html(second_models)}
    ).json()
    assert second["ok"] is True and second["snapshot_id"] != first_id
    latest = client.get("/api/leaderboard").json()["current"]
    by_name = {entry["model_name"]: entry for entry in latest["entries"]}
    assert by_name["Model 2"]["rank"] == 1 and by_name["Model 2"]["rank_change"] == 1
    assert by_name["Model 2"]["change_label"] == "up"
    assert by_name["Model 1"]["rank"] == 2 and by_name["Model 1"]["rank_change"] == -1
    assert by_name["Model 1"]["change_label"] == "down"
    assert by_name["Model 3"]["change_label"] == "same"
    assert by_name["New Model"]["change_label"] == "new"
    assert [item["model_name"] for item in latest["dropped"]] == ["Model 50"]
    assert client.get("/api/admin/leaderboard", headers=ADMIN_HEADERS).json()["history"][0]["is_current"] == 1

    # Malformed or truncated pages preserve the last successful snapshot.
    bad = client.post(
        "/api/admin/leaderboard/aa/sync", headers=ADMIN_HEADERS,
        json={"html": "<html><table><thead><tr><th>Model</th></tr></thead></table></html>"},
    )
    assert bad.status_code == 200
    assert bad.json()["ok"] is False
    assert "保留上一成功快照" in bad.json()["message"]
    truncated = client.post(
        "/api/admin/leaderboard/aa/sync", headers=ADMIN_HEADERS, json={"html": _aa_html(_base_models()[:10])}
    ).json()
    assert truncated["ok"] is False
    preserved = client.get("/api/leaderboard").json()
    assert preserved["current"]["snapshot_id"] == second["snapshot_id"]
    assert preserved["current"]["entries"][0]["model_name"] == "Model 2"
    assert preserved["status"] == "stale"
    assert preserved["current"]["stale"] is True
    assert "上一成功快照" in preserved["current"]["stale_reason"]
    logs = client.get("/api/admin/leaderboard", headers=ADMIN_HEADERS).json()
    assert logs["last_sync"]["status"] == "failed"

    # Rollback restores an older snapshot as current without deleting history.
    assert client.post(f"/api/admin/leaderboard/snapshots/{first_id}/rollback").status_code == 401
    rolled = client.post(
        f"/api/admin/leaderboard/snapshots/{first_id}/rollback", headers=ADMIN_HEADERS
    )
    assert rolled.status_code == 200 and rolled.json()["ok"] is True
    after = client.get("/api/leaderboard").json()
    assert after["current"]["snapshot_id"] == first_id
    assert after["current"]["entries"][0]["model_name"] == "Model 1"
    history = client.get("/api/admin/leaderboard", headers=ADMIN_HEADERS).json()["history"]
    assert len(history) == 2
    assert [item["is_current"] for item in history] == [0, 1]
    assert client.post("/api/admin/leaderboard/snapshots/999999/rollback", headers=ADMIN_HEADERS).status_code == 404


def test_actual_downloaded_leaderboard_if_present(client):
    from pathlib import Path

    html_path = Path(__file__).resolve().parents[1] / ".research" / "aa_embed_full.html"
    if not html_path.exists():
        pytest.skip("local downloaded AA page is not available")
    result = client.post(
        "/api/admin/leaderboard/aa/sync", headers=ADMIN_HEADERS,
        json={"html": html_path.read_text(encoding="utf-8", errors="replace")},
    )
    assert result.status_code == 200 and result.json()["ok"] is True
    current = client.get("/api/leaderboard").json()["current"]
    assert current["entry_count"] == 50
    assert len({entry["rank"] for entry in current["entries"]}) == 50
    assert all(entry["model_name"] for entry in current["entries"])
    assert current["entries"][0]["developer"]
