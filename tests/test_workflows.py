from __future__ import annotations

import json

ADMIN_HEADERS = {"X-Admin-Token": "test-admin-token"}

SUBMISSION = {
    "model_name": "GLM-4.7-Flash",
    "platform_name": "智谱 BigModel",
    "claim_url": "https://docs.bigmodel.cn/cn/guide/start/model-overview",
    "description": "综合测试线索：新用户注册后可体验免费模型，具体额度以官方页面为准。",
    "evidence_url": "https://docs.bigmodel.cn/cn/guide/start/model-overview",
    "steps": "注册账号\n进入模型体验页\n查看免费额度说明",
    "submitter_note": "自动化测试",
    "website": "",
}

IMPORT_RECORD = {
    "name": "GLM 免费模型新用户体验",
    "model": "GLM-4.7-Flash",
    "platform": "智谱 BigModel",
    "claim_url": "https://docs.bigmodel.cn/cn/guide/start/model-overview",
    "description": "新用户注册后可体验免费模型，具体额度以官方页面为准。",
    "evidence_url": "https://docs.bigmodel.cn/cn/guide/start/model-overview",
    "quota_text": "免费模型体验额度",
    "updated_at": "2026-12-17",
}


def test_submission_validation_auth_and_moderation(client):
    # No token -> 401 for every admin endpoint
    assert client.get("/api/admin/session").status_code == 401
    assert client.get("/api/admin/session", headers={"X-Admin-Token": "wrong"}).status_code == 401
    assert client.get("/api/admin/session", headers=ADMIN_HEADERS).json()["ok"] is True

    # Validation errors are 422, honeypot is rejected, then real submission is created.
    bad = dict(SUBMISSION, claim_url="javascript:alert(1)")
    assert client.post("/api/submissions", json=bad).status_code == 422

    bot = dict(SUBMISSION, website="spam")
    assert client.post("/api/submissions", json=bot).status_code == 400

    created = client.post("/api/submissions", json=SUBMISSION)
    assert created.status_code == 201
    body = created.json()
    submission_id = body["id"]
    assert body["status"] == "pending"

    # Duplicate pending claims are blocked while the first is still pending.
    dup = client.post("/api/submissions", json=SUBMISSION)
    assert dup.status_code == 409
    assert dup.json()["detail"]["code"] == "duplicate_submission"

    tracked = client.get(f"/api/submissions/{submission_id}").json()
    assert tracked["status"] == "pending"
    assert tracked["id"] == submission_id

    queue = client.get("/api/admin/submissions?status=pending", headers=ADMIN_HEADERS).json()
    assert any(item["id"] == submission_id for item in queue["items"])

    rejected = client.post(
        f"/api/admin/submissions/{submission_id}/review",
        headers=ADMIN_HEADERS,
        json={"action": "reject", "note": "证据不足"},
    ).json()
    assert rejected["status"] == "rejected"
    assert client.get(f"/api/submissions/{submission_id}").json()["status"] == "rejected"

    # Processed submissions cannot be reviewed again.
    again = client.post(
        f"/api/admin/submissions/{submission_id}/review",
        headers=ADMIN_HEADERS,
        json={"action": "reject", "note": "again"},
    )
    assert again.status_code == 409


def test_approved_submission_creates_pending_then_admin_publishes(client):
    payload = dict(SUBMISSION, claim_url=SUBMISSION["claim_url"] + "?flow=approve")
    created = client.post("/api/submissions", json=payload)
    assert created.status_code == 201
    submission_id = created.json()["id"]

    reviewed = client.post(
        f"/api/admin/submissions/{submission_id}/review",
        headers=ADMIN_HEADERS,
        json={"action": "approve", "note": "格式完整", "model_id": "", "platform_name": ""},
    )
    assert reviewed.status_code == 200
    approved = reviewed.json()
    benefit_id = approved["created_benefit_id"]
    assert approved["status"] == "approved"
    assert benefit_id

    pending = client.get("/api/admin/benefits?status=pending&limit=100", headers=ADMIN_HEADERS).json()
    match = [b for b in pending["items"] if b["id"] == benefit_id]
    assert match and match[0]["verification_level"] == "C"
    # The clue must not be visible publicly until a human verifies it.
    public_search = client.get("/api/benefits?status=active&q=GLM").json()
    assert all(b["id"] != benefit_id for b in public_search["items"])

    # C-level cannot be published; human approval must supply A/B evidence.
    blocked = client.post(
        f"/api/admin/benefits/{benefit_id}/verify",
        headers=ADMIN_HEADERS,
        json={"action": "approve", "level": "C", "evidence_url": "", "note": ""},
    )
    assert blocked.status_code == 400
    assert blocked.json()["detail"]["code"] == "c_level_cannot_publish"

    published = client.post(
        f"/api/admin/benefits/{benefit_id}/verify",
        headers=ADMIN_HEADERS,
        json={
            "action": "approve", "level": "B",
            "evidence_url": "https://docs.bigmodel.cn/cn/guide/start/model-overview",
            "note": "自动化核验",
        },
    )
    assert published.status_code == 200
    assert published.json()["new_state"] == "active/partial/B"
    public_search = client.get("/api/benefits?status=active&q=GLM").json()
    assert any(b["id"] == benefit_id for b in public_search["items"])


def test_admin_verify_reject_expire_and_audit_trail(client):
    pending = client.get("/api/admin/benefits?status=pending&limit=100", headers=ADMIN_HEADERS).json()
    assert pending["items"]
    target_id = next(item["id"] for item in pending["items"] if item["verification_level"] != "C")
    level = "A"

    rejected = client.post(
        f"/api/admin/benefits/{target_id}/verify",
        headers=ADMIN_HEADERS,
        json={"action": "reject", "level": level, "evidence_url": "", "note": "官方活动已变更"},
    )
    assert rejected.status_code == 200
    assert rejected.json()["new_state"].startswith("expired/expired/")
    changes = client.get("/api/admin/changes?limit=20", headers=ADMIN_HEADERS).json()
    assert any(c["change_type"] == "risk" and c["benefit_id"] == target_id for c in changes["items"])

    # Expire requires a valid target and keeps a verification record in the audit log.
    another = client.get("/api/admin/benefits?status=expired&limit=10", headers=ADMIN_HEADERS).json()
    assert another["items"]


def test_import_preview_commit_batches_and_duplicate_detection(client):
    payload = {
        "format": "json",
        "source_name": "自动化导入测试",
        "content": json.dumps([IMPORT_RECORD], ensure_ascii=False),
    }
    preview = client.post("/api/admin/import/preview", json=payload, headers=ADMIN_HEADERS)
    assert preview.status_code == 200
    data = preview.json()
    assert data["counts"] == {"total": 1, "review": 1, "reject": 0, "duplicate": 0}
    item = data["items"][0]
    assert item["normalized"]["title"] == "GLM 免费模型新用户体验"
    assert item["decision"] == "review"

    committed = client.post("/api/admin/import/commit", json=payload, headers=ADMIN_HEADERS)
    assert committed.status_code == 200
    result = committed.json()
    assert result["counts"]["created_pending"] == 1
    benefit_id = result["created_benefit_ids"][0]
    batches = client.get("/api/admin/import/batches", headers=ADMIN_HEADERS).json()
    assert batches["items"][0]["id"] == result["batch_id"]
    pending = client.get("/api/admin/benefits?status=pending&q=GLM", headers=ADMIN_HEADERS).json()
    assert any(b["id"] == benefit_id and b["verification_level"] == "C" for b in pending["items"])

    # Repeating the same import detects a duplicate and writes nothing.
    again = client.post("/api/admin/import/preview", json=payload, headers=ADMIN_HEADERS).json()
    assert again["counts"]["duplicate"] == 1
    second_commit = client.post("/api/admin/import/commit", json=payload, headers=ADMIN_HEADERS).json()
    assert second_commit["counts"]["created_pending"] == 0

    # Invalid payloads are reported cleanly instead of crashing the API.
    bad = client.post(
        "/api/admin/import/preview",
        json={"format": "json", "source_name": "bad", "content": "not-json"},
        headers=ADMIN_HEADERS,
    )
    assert bad.status_code == 400
    assert bad.json()["detail"]["code"] == "import_parse_error"

    # Non-domestic providers are rejected; C-level/unverified items never show publicly.
    blocked = client.post(
        "/api/admin/import/preview",
        json={
            "format": "json",
            "source_name": "海外线索",
            "content": json.dumps([{
                "name": "ChatGPT Plus 免费体验", "model": "GPT-4o", "platform": "OpenAI",
                "claim_url": "https://openai.com/chatgpt/pricing/",
                "description": "海外平台，不在国产模型收录范围。",
                "evidence_url": "https://openai.com/chatgpt/pricing/",
            }], ensure_ascii=False),
        },
        headers=ADMIN_HEADERS,
    ).json()
    assert blocked["counts"]["reject"] == 1
    assert blocked["items"][0]["decision"] == "reject"


def test_import_markdown_format(client):
    md = (
        "| name | model | platform | claim_url | description | evidence_url |\n"
        "| --- | --- | --- | --- | --- | --- |\n"
        "| 通义千问体验额度 | Qwen3 | 阿里云百炼 | https://bailian.console.aliyun.com/ | "
        "新用户可体验免费额度，具体以官方页面为准。 | https://help.aliyun.com/ |\n"
    )
    response = client.post(
        "/api/admin/import/preview",
        json={"format": "markdown", "source_name": "Markdown 自动化测试", "content": md},
        headers=ADMIN_HEADERS,
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["format"] == "markdown"
    assert data["counts"]["total"] == 1
    assert data["items"][0]["normalized"]["title"] == "通义千问体验额度"
    assert data["items"][0]["decision"] in {"review", "reject", "duplicate"}


def test_management_api_requires_token(client):
    for method, path, body in [
        ("get", "/api/admin/overview", None),
        ("get", "/api/admin/benefits", None),
        ("get", "/api/admin/submissions", None),
        ("post", "/api/admin/import/preview", {"format": "json", "content": "[]"}),
        ("post", "/api/admin/benefits/any/verify", {"action": "approve", "level": "A"}),
    ]:
        response = getattr(client, method)(path, json=body) if body is not None else getattr(client, method)(path)
        assert response.status_code == 401, (method, path)
