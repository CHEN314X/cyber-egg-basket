"""FastAPI application for 赛博鸡蛋篮子 (Cyber Egg Basket)."""
# NOTE: Do not add ``from __future__ import annotations`` here. Pydantic request
# models are declared inside ``create_app``; deferred annotations would make
# FastAPI treat request bodies as query parameters.
import json
import secrets
import threading
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Body, Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from . import leaderboard, profiles, services
from .config import BASE_DIR, BASELINE_DATE, FRONTEND_DIR, admin_token, db_path, docs_enabled
from .database import connect, fetch_all, fetch_one, init_db, json_dump, now_iso
from .importer import ImportErrorDetail, commit_import, preview_import
from .seed import seed_database


@asynccontextmanager
async def lifespan(_: FastAPI):
    target = db_path()
    is_new = not target.exists() or target.stat().st_size == 0
    init_db(target)
    if is_new:
        seed_database(reset=False, path=target)
    else:
        # Existing databases created before the profile/leaderboard release
        # still need their new tables and idempotent seed rows.
        profiles.ensure_profile_seed(str(target))
        leaderboard.ensure_leaderboard_seed(str(target))
    stop_event = threading.Event()
    app_state = _.state
    app_state.leaderboard_stop_event = stop_event
    leaderboard.start_scheduler(stop_event)
    try:
        yield
    finally:
        stop_event.set()


def create_app() -> FastAPI:
    app = FastAPI(
        title="赛博鸡蛋篮子 · Cyber Egg Basket",
        version="1.0.0",
        description="国产大模型免费福利核验、筛选与变化追踪平台。只做信息整理，不提供 API 中转或代充。",
        docs_url="/docs" if docs_enabled() else None,
        redoc_url="/redoc" if docs_enabled() else None,
        openapi_url="/openapi.json" if docs_enabled() else None,
        lifespan=lifespan,
    )
    app.add_middleware(GZipMiddleware, minimum_size=1024)

    @app.middleware("http")
    async def security_and_cache(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "SAMEORIGIN"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        path = request.url.path
        if path.startswith("/static/"):
            if path.endswith((".css", ".js")):
                response.headers["Cache-Control"] = "no-cache, must-revalidate"
            elif path.startswith("/static/assets/characters/"):
                # 角色图会被替换（混元半身像换过），不能按图片默认缓存一天；
                # 必须每次协商，避免用户继续看到旧角色图。
                response.headers["Cache-Control"] = "no-cache, must-revalidate"
            elif path.endswith((".svg", ".png", ".jpg", ".webp", ".woff2")):
                response.headers["Cache-Control"] = "public, max-age=86400"
            response.headers.setdefault("Vary", "Accept-Encoding")
        return response

    if FRONTEND_DIR.exists():
        app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")

    # ------------------------------------------------------------------ helpers
    def admin_guard(x_admin_token: str | None = Header(default=None, alias="X-Admin-Token"),
                    authorization: str | None = Header(default=None)) -> None:
        token = x_admin_token or ""
        if not token and authorization and authorization.lower().startswith("bearer "):
            token = authorization[7:].strip()
        expected = admin_token()
        if not token or not expected or not secrets.compare_digest(token, expected):
            raise HTTPException(status_code=401, detail="管理员令牌无效。请在请求头 X-Admin-Token 中提供正确令牌。")

    def client_error(detail: str, code: str = "bad_request", status: int = 400) -> HTTPException:
        return HTTPException(status_code=status, detail={"code": code, "message": detail})

    # ------------------------------------------------------------------ schemas
    class SubmissionIn(BaseModel):
        model_name: str = Field(min_length=1, max_length=80)
        platform_name: str = Field(min_length=1, max_length=80)
        claim_url: str = Field(min_length=8, max_length=500)
        description: str = Field(min_length=4, max_length=800)
        evidence_url: str = Field(min_length=8, max_length=500)
        steps: str = Field(default="", max_length=1500)
        submitter_note: str = Field(default="", max_length=400)
        website: str = ""  # honeypot: humans never fill it

        @field_validator("claim_url", "evidence_url")
        @classmethod
        def validate_url(cls, value: str) -> str:
            value = value.strip()
            if not value.startswith(("http://", "https://")):
                raise ValueError("请填写 http:// 或 https:// 开头的合法链接")
            return value

    class SubmissionReviewIn(BaseModel):
        action: str = Field(pattern="^(approve|reject)$")
        note: str = Field(default="", max_length=500)
        model_id: str = Field(default="", max_length=80)
        platform_name: str = Field(default="", max_length=80)

    class BenefitVerifyIn(BaseModel):
        action: str = Field(pattern="^(approve|reject|expire)$")
        level: str = Field(default="B", pattern="^[ABC]$")
        evidence_url: str = Field(default="", max_length=500)
        note: str = Field(default="", max_length=800)
        is_featured: bool | None = None

    class ImportCommitIn(BaseModel):
        content: str = Field(min_length=2, max_length=300_000)
        format: str = Field(default="auto", pattern="^(auto|json|yaml|yml|markdown|md)$")
        source_name: str = Field(default="", max_length=160)

    class ImportPreviewIn(BaseModel):
        content: str = Field(min_length=2, max_length=300_000)
        format: str = Field(default="auto", pattern="^(auto|json|yaml|yml|markdown|md)$")
        source_name: str = Field(default="", max_length=160)

    class ProfileStatusIn(BaseModel):
        action: str = Field(pattern="^(submit|approve|reject|draft)$")
        note: str = Field(default="", max_length=500)

    _submit_hits: dict[str, list[float]] = {}

    # ------------------------------------------------------------------ public API
    @app.get("/api/health")
    def health() -> dict[str, Any]:
        return {
            "status": "ok",
            "service": "cyber-egg-basket",
            "version": "1.0.0",
            "time": now_iso(),
            "baseline_date": BASELINE_DATE,
            "storage": "sqlite",
            "docs_enabled": docs_enabled(),
        }

    @app.get("/api/config")
    def config() -> dict[str, Any]:
        return services.config_payload()

    @app.get("/api/home")
    def home() -> dict[str, Any]:
        return services.home_payload()

    @app.get("/api/stats")
    def stats() -> dict[str, Any]:
        return services.stats()

    @app.get("/api/models")
    def models(q: str = "", capability: str = "", provider_id: str = "", basket: str = "",
               sort: str = "demand", page: int = Query(1, ge=1), limit: int = Query(24, ge=1, le=100)) -> dict[str, Any]:
        return services.models_list(q=q, capability=capability, provider_id=provider_id, basket=basket,
                                    sort=sort, page=page, limit=limit)

    @app.get("/api/models/{model_id}")
    def model_detail(model_id: str) -> dict[str, Any]:
        detail = services.model_detail(model_id)
        if not detail:
            raise client_error("未找到该模型", "model_not_found", 404)
        return detail

    @app.get("/api/benefits")
    def benefits(status: str = Query("active", pattern="^(active|pending|expired|all)$"),
                 resource_type: str = "", free_type: str = "", platform_id: str = "", model_id: str = "",
                 provider_id: str = "", provider_type: str = "", verification_level: str = "",
                 no_payment: bool = False, no_real_name: bool = False, q: str = "",
                 sort: str = Query("recommend", pattern="^(recommend|quality|newest|quota)$"),
                 page: int = Query(1, ge=1), limit: int = Query(18, ge=1, le=100)) -> dict[str, Any]:
        return services.benefits_query(
            status=status, resource_type=resource_type, free_type=free_type, platform_id=platform_id,
            model_id=model_id, provider_id=provider_id, provider_type=provider_type,
            verification_level=verification_level, no_payment=no_payment, no_real_name=no_real_name,
            q=q, sort=sort, page=page, limit=limit,
        )

    @app.get("/api/benefits/{benefit_id}")
    def benefit_detail(benefit_id: str) -> dict[str, Any]:
        detail = services.benefit_detail(benefit_id)
        if not detail:
            raise client_error("未找到该福利条目", "benefit_not_found", 404)
        return detail

    @app.get("/api/activities")
    def activities(state: str = Query("all", pattern="^(all|active|upcoming|ended)$")) -> dict[str, Any]:
        return {"items": services.activities_query(state=state), "generated_at": now_iso()}

    @app.get("/api/changes")
    def changes(change_type: str = "all", limit: int = Query(50, ge=1, le=100)) -> dict[str, Any]:
        return {"items": services.changes_query(change_type=change_type, limit=limit),
                "labels": services.LABELS["change_types"]}

    # ------------------------------------------------------------------ technical profiles
    @app.get("/api/profiles")
    def public_profiles(model_id: str = "") -> dict[str, Any]:
        items = profiles.list_profiles(model_id=model_id.strip())
        return {"items": items, "total": len(items)}

    @app.get("/api/profiles/{profile_id}")
    def public_profile_detail(profile_id: int) -> dict[str, Any]:
        detail = profiles.profile_detail(profile_id)
        if not detail:
            raise client_error("未找到该模型技术档案", "profile_not_found", 404)
        return detail

    @app.get("/api/compare")
    def compare(ids: str = Query(min_length=1)) -> dict[str, Any]:
        try:
            parsed = [int(part.strip()) for part in ids.split(",") if part.strip()]
        except ValueError:
            raise client_error("对比参数必须是英文逗号分隔的档案编号。", "compare_invalid", 400)
        try:
            return profiles.compare_profiles(parsed)
        except ValueError as exc:
            raise client_error(str(exc), "compare_invalid", 400)

    # ------------------------------------------------------------------ leaderboard
    @app.get("/api/leaderboard")
    def public_leaderboard(source: str = "aa", snapshot: int | None = Query(default=None, ge=1)) -> dict[str, Any]:
        try:
            data = leaderboard.get_leaderboard(source or "aa", snapshot_id=snapshot)
        except LookupError as exc:
            raise client_error(str(exc), "leaderboard_source_not_found", 404)
        data["generated_at"] = now_iso()
        data["github"] = services.github_reference()
        return data

    @app.post("/api/submissions", status_code=201)
    def create_submission(payload: SubmissionIn, request: Request) -> dict[str, Any]:
        if payload.website:
            raise client_error("提交被拒绝", "bot_detected", 400)
        ip = (request.client.host if request.client else "unknown") or "unknown"
        now_ts = time.time()
        recent = [t for t in _submit_hits.get(ip, []) if now_ts - t < 60]
        if len(recent) >= 5:
            raise client_error("提交过于频繁，请稍后再试（每分钟最多 5 条）。", "rate_limited", 429)
        recent.append(now_ts)
        _submit_hits[ip] = recent
        duplicate = fetch_one(
            "SELECT id FROM submissions WHERE claim_url = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1",
            (payload.claim_url,),
        )
        if duplicate:
            raise client_error(f"该领取链接已有待处理提交（编号 {duplicate['id']}），无需重复提交。", "duplicate_submission", 409)
        from .importer import analyze_records
        analysis = analyze_records([{
            "name": f"{payload.platform_name} · {payload.model_name} 福利线索",
            "model": payload.model_name, "platform": payload.platform_name,
            "claim_url": payload.claim_url, "description": payload.description,
            "evidence_url": payload.evidence_url, "steps": payload.steps,
        }])[0]
        sub_id = "sub-" + uuid.uuid4().hex[:10]
        created_at = now_iso()
        with connect() as conn:
            conn.execute(
                "INSERT INTO submissions (id, model_id, model_name, platform_name, claim_url, description, evidence_url, steps, submitter_note, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (sub_id, analysis.get("resolved_model_id") or "", payload.model_name.strip(), payload.platform_name.strip(),
                 payload.claim_url.strip(), payload.description.strip(), payload.evidence_url.strip(),
                 payload.steps.strip(), payload.submitter_note.strip(), "pending", created_at),
            )
            conn.commit()
        return {
            "id": sub_id, "status": "pending", "status_label": "待处理",
            "message": "已收到线索。管理员核验前不会出现在有效福利列表；只有核验通过并确认证据后才会公开展示。",
            "tracking_note": "请保存提交编号用于查询。本站不收集账号密码、手机号或 API Key。",
            "auto_analysis": {"model_matched": analysis.get("resolved_model_id"),
                              "platform_matched": analysis.get("resolved_platform_id"),
                              "warnings": analysis.get("warnings", [])},
        }

    @app.get("/api/submissions/{submission_id}")
    def submission_status(submission_id: str) -> dict[str, Any]:
        row = fetch_one(
            "SELECT id, model_name, platform_name, status, review_note, created_benefit_id, created_at, reviewed_at FROM submissions WHERE id = ?",
            (submission_id,),
        )
        if not row:
            raise client_error("未找到该提交编号", "submission_not_found", 404)
        row["status_label"] = services.LABELS["submission_statuses"].get(row["status"], row["status"])
        return row

    # ------------------------------------------------------------------ admin API
    @app.get("/api/admin/session", dependencies=[Depends(admin_guard)])
    def admin_session() -> dict[str, Any]:
        pending_benefits = fetch_one("SELECT COUNT(*) AS c FROM free_benefits WHERE status = 'pending'")["c"]
        pending_submissions = fetch_one("SELECT COUNT(*) AS c FROM submissions WHERE status = 'pending'")["c"]
        pending_profiles = fetch_one("SELECT COUNT(*) AS c FROM model_profiles WHERE verification_status = 'pending'")["c"]
        draft_profiles = fetch_one("SELECT COUNT(*) AS c FROM model_profiles WHERE verification_status = 'draft'")["c"]
        return {"ok": True, "pending_benefits": pending_benefits, "pending_submissions": pending_submissions,
                "pending_profiles": pending_profiles, "draft_profiles": draft_profiles,
                "docs_enabled": docs_enabled()}

    @app.get("/api/admin/overview", dependencies=[Depends(admin_guard)])
    def admin_overview() -> dict[str, Any]:
        return {
            "stats": services.stats(),
            "pending_benefits": fetch_one("SELECT COUNT(*) AS c FROM free_benefits WHERE status = 'pending'")["c"],
            "pending_submissions": fetch_one("SELECT COUNT(*) AS c FROM submissions WHERE status = 'pending'")["c"],
            "profile_counts": {
                status: fetch_one("SELECT COUNT(*) AS c FROM model_profiles WHERE verification_status = ?", (status,))["c"]
                for status in ("draft", "pending", "published", "rejected")
            },
            "import_batches": fetch_all("SELECT id, source_name, format, counts, created_at FROM import_batches ORDER BY created_at DESC LIMIT 10"),
            "recent_logs": fetch_all("SELECT * FROM admin_logs ORDER BY id DESC LIMIT 12"),
        }

    @app.get("/api/admin/benefits", dependencies=[Depends(admin_guard)])
    def admin_benefits(status: str = Query("pending", pattern="^(pending|active|expired|all)$"),
                       q: str = "", page: int = Query(1, ge=1), limit: int = Query(50, ge=1, le=100)) -> dict[str, Any]:
        rows = fetch_all("SELECT * FROM free_benefits ORDER BY sort_order, id")
        platforms = services._platforms_map()
        models = services._models_map()
        providers = services._providers_map()
        low = q.strip().lower()
        items = []
        for row in rows:
            view = services.benefit_view(row, detail=False, platforms=platforms, models=models, providers=providers)
            if view is None:
                continue
            if status != "all" and view["status"] != status:
                continue
            if low and low not in (view["title"] + " " + view["platform_name"] + " " + view["id"]).lower():
                continue
            items.append(view)
        total = len(items)
        pages = max(1, (total + limit - 1) // limit)
        page = max(1, min(page, pages))
        return {"items": items[(page - 1) * limit: page * limit], "total": total, "page": page, "pages": pages}

    @app.post("/api/admin/benefits/{benefit_id}/verify", dependencies=[Depends(admin_guard)])
    def admin_verify_benefit(benefit_id: str, payload: BenefitVerifyIn) -> dict[str, Any]:
        row = fetch_one("SELECT * FROM free_benefits WHERE id = ?", (benefit_id,))
        if not row:
            raise client_error("未找到该福利条目", "benefit_not_found", 404)
        now = now_iso()
        old_state = f"{row['status']}/{row['verification_status']}/{row['verification_level']}"
        with connect() as conn:
            if payload.action == "approve":
                if payload.level == "C":
                    raise client_error("C 级（未核实）条目不能设为有效福利；请先补充官方证据并评为 A/B 级。", "c_level_cannot_publish", 400)
                evidence = payload.evidence_url.strip() or row.get("source_url") or row.get("official_docs_url") or ""
                if not evidence.startswith(("http://", "https://")):
                    raise client_error("核验通过必须填写有效的官方证据链接（http/https）。", "evidence_required", 400)
                vstatus = "verified" if payload.level == "A" else "partial"
                new_state = f"active/{vstatus}/{payload.level}"
                conn.execute(
                    "UPDATE free_benefits SET status = ?, verification_status = ?, verification_level = ?, verified_at = ?, updated_at = ?, source_url = COALESCE(NULLIF(?, ''), source_url), evidence_note = CASE WHEN ? != '' THEN ? ELSE evidence_note END, is_featured = COALESCE(?, is_featured) WHERE id = ?",
                    ("active", vstatus, payload.level, now, now, evidence, payload.note.strip(), payload.note.strip(),
                     None if payload.is_featured is None else int(payload.is_featured), benefit_id),
                )
                log_type, title = "verified", f"管理员核验通过：{row['title']}"
                rec_status, note = vstatus, payload.note.strip() or "管理员核验通过"
            elif payload.action == "reject":
                new_state = "expired/expired/" + row["verification_level"]
                conn.execute(
                    "UPDATE free_benefits SET status = 'expired', verification_status = 'expired', updated_at = ?, risk_note = CASE WHEN ? != '' THEN ? ELSE risk_note END WHERE id = ?",
                    (now, payload.note.strip(), payload.note.strip(), benefit_id),
                )
                log_type, title = "risk", f"管理员未通过核验：{row['title']}"
                rec_status, note = "expired", payload.note.strip() or "管理员核验未通过"
            else:  # expire
                new_state = "expired/expired/" + row["verification_level"]
                conn.execute(
                    "UPDATE free_benefits SET status = 'expired', verification_status = 'expired', updated_at = ?, risk_note = CASE WHEN ? != '' THEN ? ELSE risk_note END WHERE id = ?",
                    (now, payload.note.strip(), payload.note.strip(), benefit_id),
                )
                log_type, title = "expired", f"管理员标记失效：{row['title']}"
                rec_status, note = "expired", payload.note.strip() or "管理员标记为失效"
            conn.execute(
                "INSERT INTO verification_records (benefit_id, level, status, verified_at, evidence_url, note, created_at) VALUES (?,?,?,?,?,?,?)",
                (benefit_id, payload.level if payload.action == "approve" else row["verification_level"],
                 rec_status, now if payload.action == "approve" else None, payload.evidence_url.strip() or row.get("source_url", ""),
                 note, now),
            )
            conn.execute(
                "INSERT INTO change_logs (benefit_id, platform_id, change_type, title, summary, old_value, new_value, source_url, source_kind, occurred_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (benefit_id, row["platform_id"], log_type, title, payload.note.strip() or title, old_state, new_state,
                 payload.evidence_url.strip() or row.get("source_url", ""), "admin_verification", now, now),
            )
            conn.execute("INSERT INTO admin_logs (action, target_type, target_id, detail, created_at) VALUES (?,?,?,?,?)",
                         (f"verify_{payload.action}", "benefit", benefit_id, json_dump({"from": old_state, "to": new_state, "note": payload.note}), now))
            conn.commit()
        return {"ok": True, "benefit_id": benefit_id, "new_state": new_state,
                "benefit": services.benefit_view(fetch_one("SELECT * FROM free_benefits WHERE id = ?", (benefit_id,)))}

    @app.get("/api/admin/submissions", dependencies=[Depends(admin_guard)])
    def admin_submissions(status: str = Query("all", pattern="^(all|pending|approved|rejected)$")) -> dict[str, Any]:
        rows = fetch_all("SELECT * FROM submissions ORDER BY created_at DESC LIMIT 200")
        items = [r for r in rows if status == "all" or r["status"] == status]
        for r in items:
            r["status_label"] = services.LABELS["submission_statuses"].get(r["status"], r["status"])
        return {"items": items, "total": len(items)}

    @app.post("/api/admin/submissions/{submission_id}/review", dependencies=[Depends(admin_guard)])
    def admin_review_submission(submission_id: str, payload: SubmissionReviewIn) -> dict[str, Any]:
        row = fetch_one("SELECT * FROM submissions WHERE id = ?", (submission_id,))
        if not row:
            raise client_error("未找到该提交", "submission_not_found", 404)
        if row["status"] != "pending":
            raise client_error("该提交已处理，不能重复审核。", "already_reviewed", 409)
        now = now_iso()
        if payload.action == "reject":
            with connect() as conn:
                conn.execute("UPDATE submissions SET status = 'rejected', review_note = ?, reviewed_at = ? WHERE id = ?",
                             (payload.note.strip(), now, submission_id))
                conn.execute("INSERT INTO admin_logs (action, target_type, target_id, detail, created_at) VALUES (?,?,?,?,?)",
                             ("submission_reject", "submission", submission_id, json_dump({"note": payload.note}), now))
                conn.commit()
            return {"ok": True, "status": "rejected", "message": "已驳回；不会创建公开福利。"}
        record = {
            "name": f"{payload.platform_name.strip() or row['platform_name']} · {row['model_name']} 福利线索",
            "model": row["model_name"], "platform": payload.platform_name.strip() or row["platform_name"],
            "claim_url": row["claim_url"], "description": row["description"], "evidence_url": row["evidence_url"],
            "steps": row["steps"],
        }
        preview = preview_import(json.dumps([record], ensure_ascii=False))
        item = preview["items"][0]
        if item["decision"] != "review":
            raise client_error("自动检查未通过：" + "；".join(item["issues"]) + "。请驳回或让提交人补充资料。", "submission_check_failed", 400)
        result = commit_import(json.dumps([record], ensure_ascii=False), source_name=f"用户提交 {submission_id}", admin_key="admin")
        if not result["created_benefit_ids"]:
            raise client_error("未能创建待核验条目。", "submission_commit_failed", 400)
        benefit_id = result["created_benefit_ids"][0]
        with connect() as conn:
            conn.execute("UPDATE submissions SET status = 'approved', review_note = ?, reviewed_at = ?, created_benefit_id = ? WHERE id = ?",
                         (payload.note.strip() or "已通过，转入待核验目录", now, benefit_id, submission_id))
            conn.execute("INSERT INTO admin_logs (action, target_type, target_id, detail, created_at) VALUES (?,?,?,?,?)",
                         ("submission_approve", "submission", submission_id, json_dump({"benefit_id": benefit_id}), now))
            conn.commit()
        return {"ok": True, "status": "approved", "created_benefit_id": benefit_id,
                "message": "已通过并创建待核验福利。请在“福利核验”中补充官方证据并评定 A/B 级后，才会成为有效福利。"}

    @app.post("/api/admin/import/preview", dependencies=[Depends(admin_guard)])
    def admin_import_preview(payload: ImportPreviewIn) -> dict[str, Any]:
        try:
            return preview_import(payload.content, payload.format, payload.source_name.strip())
        except ImportErrorDetail as exc:
            raise client_error(str(exc), "import_parse_error", 400) from exc

    @app.post("/api/admin/import/commit", dependencies=[Depends(admin_guard)])
    def admin_import_commit(payload: ImportCommitIn) -> dict[str, Any]:
        try:
            result = commit_import(payload.content, payload.format, payload.source_name.strip())
        except ImportErrorDetail as exc:
            raise client_error(str(exc), "import_parse_error", 400) from exc
        result["message"] = "已创建待核验条目；它们不会直接公开为有效福利。"
        return result

    @app.get("/api/admin/import/batches", dependencies=[Depends(admin_guard)])
    def admin_import_batches() -> dict[str, Any]:
        rows = fetch_all("SELECT * FROM import_batches ORDER BY created_at DESC LIMIT 20")
        for r in rows:
            r["counts"] = json.loads(r["counts"] or "{}")
        return {"items": rows}

    @app.get("/api/admin/changes", dependencies=[Depends(admin_guard)])
    def admin_changes(limit: int = 100) -> dict[str, Any]:
        return {"items": fetch_all("SELECT * FROM change_logs ORDER BY id DESC LIMIT ?", (limit,))}

    @app.get("/api/admin/profiles", dependencies=[Depends(admin_guard)])
    def admin_profiles(status: str = Query("all", pattern="^(all|draft|pending|published|rejected)$"),
                       model_id: str = "") -> dict[str, Any]:
        items = profiles.list_profiles(include_unpublished=True, status=status, model_id=model_id.strip())
        return {"items": items, "total": len(items), "labels": profiles.STATUS_LABELS,
                "statuses": ["draft", "pending", "published", "rejected"]}

    @app.get("/api/admin/profiles/{profile_id}", dependencies=[Depends(admin_guard)])
    def admin_profile_detail(profile_id: int) -> dict[str, Any]:
        detail = profiles.profile_detail(profile_id, include_unpublished=True)
        if not detail:
            raise client_error("未找到该模型技术档案", "profile_not_found", 404)
        return detail

    @app.post("/api/admin/profiles", dependencies=[Depends(admin_guard)])
    def admin_create_profile(payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
        try:
            created = profiles.create_profile(payload)
        except ValueError as exc:
            raise client_error(str(exc), "profile_invalid", 400)
        return {"ok": True, "profile": created, "message": "已创建草稿档案；请补齐字段并提交审核。"}

    @app.put("/api/admin/profiles/{profile_id}", dependencies=[Depends(admin_guard)])
    def admin_update_profile(profile_id: int, payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
        try:
            updated = profiles.update_profile(profile_id, payload)
        except LookupError as exc:
            raise client_error(str(exc), "profile_not_found", 404)
        except ValueError as exc:
            raise client_error(str(exc), "profile_invalid", 400)
        message = "已保存。"
        if updated.get("verification_status") == "pending":
            message = "已保存；已发布档案的修改已转为待审核，重新批准前不会公开展示。"
        return {"ok": True, "profile": updated, "message": message}

    @app.post("/api/admin/profiles/{profile_id}/status", dependencies=[Depends(admin_guard)])
    def admin_profile_status(profile_id: int, payload: ProfileStatusIn) -> dict[str, Any]:
        try:
            updated = profiles.change_profile_status(profile_id, payload.action, payload.note)
        except LookupError as exc:
            raise client_error(str(exc), "profile_not_found", 404)
        except ValueError as exc:
            raise client_error(str(exc), "profile_status_invalid", 400)
        return {"ok": True, "profile": updated,
                "message": f"档案状态已更新为：{profiles.STATUS_LABELS.get(updated['verification_status'], updated['verification_status'])}"}

    @app.get("/api/admin/leaderboard", dependencies=[Depends(admin_guard)])
    def admin_leaderboard(source: str = "aa", snapshot: int | None = Query(default=None, ge=1)) -> dict[str, Any]:
        try:
            data = leaderboard.get_leaderboard(source or "aa", snapshot_id=snapshot)
        except LookupError as exc:
            raise client_error(str(exc), "leaderboard_source_not_found", 404)
        data["generated_at"] = now_iso()
        return data

    @app.post("/api/admin/leaderboard/{source_id}/sync", dependencies=[Depends(admin_guard)])
    def admin_sync_leaderboard(source_id: str, payload: dict[str, Any] | None = Body(default=None)) -> dict[str, Any]:
        html = (payload or {}).get("html")
        if html is not None and not isinstance(html, str):
            raise client_error("html 字段必须是字符串。", "leaderboard_payload_invalid", 400)
        try:
            result = leaderboard.sync_source(source_id, html=html, action="manual")
        except LookupError as exc:
            raise client_error(str(exc), "leaderboard_source_not_found", 404)
        return result

    @app.post("/api/admin/leaderboard/snapshots/{snapshot_id}/rollback", dependencies=[Depends(admin_guard)])
    def admin_rollback_leaderboard(snapshot_id: int) -> dict[str, Any]:
        try:
            result = leaderboard.rollback_snapshot(snapshot_id)
        except LookupError as exc:
            raise client_error(str(exc), "leaderboard_snapshot_not_found", 404)
        return result

    # ------------------------------------------------------------------ pages
    @app.get("/favicon.svg", include_in_schema=False)
    def favicon() -> FileResponse:
        return FileResponse(FRONTEND_DIR / "favicon.svg", media_type="image/svg+xml")

    @app.get("/admin", include_in_schema=False)
    @app.get("/admin.html", include_in_schema=False)
    def admin_page() -> FileResponse:
        page = FRONTEND_DIR / "admin.html"
        if not page.exists():
            raise HTTPException(status_code=503, detail="管理台页面文件不存在")
        return FileResponse(page, media_type="text/html; charset=utf-8")

    @app.get("/", include_in_schema=False)
    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str = "") -> FileResponse:
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API 路径不存在")
        if not docs_enabled() and full_path.strip("/") in {"docs", "redoc", "openapi.json"}:
            raise HTTPException(status_code=404, detail="接口文档已关闭")
        index = FRONTEND_DIR / "index.html"
        if not index.exists():
            raise HTTPException(status_code=503, detail="前端文件尚未构建，请先创建 frontend/index.html")
        return FileResponse(index, media_type="text/html; charset=utf-8")

    return app


app = create_app()
