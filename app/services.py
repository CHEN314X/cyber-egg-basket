"""Read models and public-facing data assembly.

Public "active" means an administrator has verified an entry.  Pending and
expired records are returned only when explicitly requested or inside a model
detail's clearly separated clue sections.
"""
from __future__ import annotations

import math
import re
from datetime import datetime, timedelta, timezone
from typing import Any

from .config import BASELINE_DATE
from .database import fetch_all, fetch_one, json_load
from .github_hot import GITHUB_HOT, GITHUB_NOTE, GITHUB_SNAPSHOT_DATE
from .profiles import public_profiles_for_model
from .scoring import DIMENSIONS, quality_label


def github_for_model(model_id: str) -> dict[str, Any] | None:
    """单一模型的 GitHub 官方仓库 Star 快照（参考数据，非评测）。"""
    item = GITHUB_HOT.get(model_id)
    if not item:
        return None
    return {
        "repo": item["repo"],
        "stars": int(item["stars"]),
        "url": f"https://github.com/{item['repo']}",
        "note": item.get("note", ""),
        "snapshot": GITHUB_SNAPSHOT_DATE,
    }


def github_reference() -> dict[str, Any]:
    """全球模型榜页面的 GitHub 开源热度参考榜（按 Star 降序）。"""
    models = _models_map()
    items = []
    for model_id, item in GITHUB_HOT.items():
        row = models.get(model_id)
        if not row:
            continue
        items.append({
            "id": model_id,
            "name": row["name"],
            "repo": item["repo"],
            "stars": int(item["stars"]),
            "url": f"https://github.com/{item['repo']}",
            "note": item.get("note", ""),
        })
    items.sort(key=lambda x: (-x["stars"], x["name"]))
    return {"date": GITHUB_SNAPSHOT_DATE, "note": GITHUB_NOTE, "items": items}

LABELS: dict[str, dict[str, str]] = {
    "resource_types": {
        "free_api": "免费 API / Tokens",
        "free_trial": "网页 / App 免费体验",
        "registration_bonus": "注册赠送",
        "open_source_tool": "开源工具（不提供额度）",
        "no_verified_quota": "未核实 / 暂无免费额度",
    },
    "free_types": {
        "permanent_free": "长期免费模型",
        "free_tier": "免费额度 / 免费档",
        "new_user_quota": "新用户额度",
        "registration_bonus": "注册赠送",
        "daily_free_quota": "每日免费额度",
        "limited_time_activity": "限时活动",
        "web_chat_free": "网页 / App 免费聊天",
        "invite_reward": "邀请奖励",
        "student": "学生权益",
        "points_task": "积分 / 任务兑换",
        "none_verified": "未核实",
        "tool_no_quota": "工具（不提供额度）",
    },
    "verification_levels": {
        "A": "A 级 · 官方页面或官方文档",
        "B": "B 级 · 官方入口线索 / 部分核验",
        "C": "C 级 · 社区线索 / 待核验",
    },
    "verification_statuses": {
        "verified": "已核验",
        "partial": "部分核验",
        "pending": "待核验",
        "expired": "已失效",
    },
    "provider_types": {
        "vendor_official": "模型厂商官方平台",
        "third_party": "第三方聚合 / 云平台",
        "community": "开源社区 / 开放平台",
        "open_source_tool": "开源项目",
        "pending_review": "待核验平台",
    },
    "statuses": {
        "active": "有效福利",
        "pending": "待核验线索",
        "expired": "已失效",
    },
    "change_types": {
        "new": "新增",
        "quota": "额度调整",
        "expired": "活动结束 / 失效",
        "verified": "核验更新",
        "corrected": "信息更正",
        "risk": "风险提示",
    },
    "submission_statuses": {
        "pending": "待处理",
        "approved": "已通过（已转为待核验条目）",
        "rejected": "未通过",
    },
    "activity_types": {
        "limited_time": "限时活动",
        "registration": "注册活动",
        "daily": "每日活动",
        "student": "学生活动",
    },
    "provider_statuses": {
        "active": "当前公开",
        "pending": "待核验线索",
        "expired": "已失效",
    },
}

BENEFIT_REQUIREMENTS = (
    ("requires_registration", "注册"),
    ("login_required", "登录"),
    ("requires_real_name", "实名认证"),
    ("requires_payment_binding", "绑卡 / 支付方式"),
    ("requires_invitation", "邀请"),
    ("requires_tasks", "领取任务"),
)

JSON_BENEFIT_FIELDS = ("acquisition_steps", "supported_model_ids", "quality_breakdown", "meta")


def now_local() -> datetime:
    return datetime.now(timezone.utc).astimezone()


def parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return None


def public_status(row: dict[str, Any], now: datetime | None = None) -> str:
    status = row.get("status") or "pending"
    now = now or now_local()
    end = parse_dt(row.get("activity_end_at"))
    if status == "active" and end is not None and end < now:
        return "expired"
    return status


def _benefit_raw(row: dict[str, Any] | None) -> dict[str, Any] | None:
    if not row:
        return None
    out = dict(row)
    for key in JSON_BENEFIT_FIELDS:
        out[key] = json_load(out.get(key), [] if key in ("acquisition_steps", "supported_model_ids") else {})
    return out


def _models_for_benefit(conn_rows: list[dict[str, Any]] | None = None) -> None:
    return None


def _platforms_map() -> dict[str, dict[str, Any]]:
    return {p["id"]: p for p in fetch_all("SELECT * FROM platforms")}


def _providers_map() -> dict[str, dict[str, Any]]:
    return {p["id"]: p for p in fetch_all("SELECT * FROM providers")}


def _models_map() -> dict[str, dict[str, Any]]:
    rows = fetch_all("SELECT * FROM models")
    for row in rows:
        row["capabilities"] = json_load(row.get("capabilities"), [])
        row["tags"] = json_load(row.get("tags"), [])
    return {m["id"]: m for m in rows}


def _model_ids_for_benefit(benefit_id: str) -> list[str]:
    return [r["model_id"] for r in fetch_all("SELECT model_id FROM benefit_models WHERE benefit_id = ? ORDER BY model_id", (benefit_id,))]


def _benefit_requirements(row: dict[str, Any]) -> list[dict[str, Any]]:
    result = []
    for key, label in BENEFIT_REQUIREMENTS:
        value = row.get(key)
        if value is None:
            state = "unknown"
        elif bool(value):
            state = "required"
        else:
            state = "none"
        result.append({"key": key, "label": label, "required": bool(value) if value is not None else None, "state": state})
    return result


def benefit_view(row: dict[str, Any] | None, *, detail: bool = False,
                 platforms: dict[str, dict[str, Any]] | None = None,
                 models: dict[str, dict[str, Any]] | None = None,
                 providers: dict[str, dict[str, Any]] | None = None,
                 now: datetime | None = None) -> dict[str, Any] | None:
    row = _benefit_raw(row)
    if not row:
        return None
    platforms = platforms if platforms is not None else _platforms_map()
    models = models if models is not None else _models_map()
    providers = providers if providers is not None else _providers_map()
    platform = platforms.get(row["platform_id"]) or {}
    now = now or now_local()
    computed_status = public_status(row, now)
    model_ids = _model_ids_for_benefit(row["id"])
    model_list = [{"id": mid, "name": models.get(mid, {}).get("name", mid)} for mid in model_ids]
    provider = providers.get(row.get("provider_id") or "") or {}
    end = parse_dt(row.get("activity_end_at"))
    ending_soon = bool(computed_status == "active" and end and now <= end <= now + timedelta(days=7))
    expired = computed_status == "expired"
    view: dict[str, Any] = {
        "id": row["id"],
        "title": row["title"],
        "summary": row.get("summary", ""),
        "model_id": row.get("model_id"),
        "models": model_list,
        "provider_id": row.get("provider_id"),
        "provider_name": provider.get("name", ""),
        "platform_id": row["platform_id"],
        "platform_name": row["platform_name"],
        "platform_provider_type": row["provider_type"],
        "platform_provider_type_label": LABELS["provider_types"].get(row["provider_type"], row["provider_type"]),
        "platform_category": platform.get("category", ""),
        "platform_official_url": platform.get("official_url", ""),
        "platform_transparency_note": platform.get("transparency_note", ""),
        "resource_type": row["resource_type"],
        "resource_type_label": LABELS["resource_types"].get(row["resource_type"], row["resource_type"]),
        "free_type": row["free_type"],
        "free_type_label": LABELS["free_types"].get(row["free_type"], row["free_type"]),
        "benefit_subtype": row.get("benefit_subtype", ""),
        "quota_amount": row.get("quota_amount"),
        "quota_unit": row.get("quota_unit", ""),
        "quota_text": row.get("quota_text", ""),
        "quota_period": row.get("quota_period", ""),
        "quota_scope": row.get("quota_scope", ""),
        "requires_registration": bool(row.get("requires_registration")),
        "requires_real_name": bool(row.get("requires_real_name")),
        "requires_payment_binding": bool(row.get("requires_payment_binding")),
        "requires_invitation": bool(row.get("requires_invitation")),
        "requires_tasks": bool(row.get("requires_tasks")),
        "requirements": _benefit_requirements(row),
        "usage_limit": row.get("usage_limit", ""),
        "expiration_date": row.get("expiration_date"),
        "activity_end_at": row.get("activity_end_at"),
        "verification_level": row.get("verification_level", "C"),
        "verification_level_label": LABELS["verification_levels"].get(row.get("verification_level", "C"), row.get("verification_level", "C")),
        "verification_status": row.get("verification_status", "pending"),
        "verification_status_label": LABELS["verification_statuses"].get(row.get("verification_status", "pending"), row.get("verification_status", "pending")),
        "status": computed_status,
        "status_label": LABELS["statuses"].get(computed_status, computed_status),
        "is_expired": expired or computed_status == "expired",
        "is_ending_soon": ending_soon,
        "is_clue": computed_status == "pending",
        "verified_at": row.get("verified_at"),
        "updated_at": row.get("updated_at"),
        "created_at": row.get("created_at"),
        "claim_url": row.get("claim_url", ""),
        "register_url": row.get("register_url", ""),
        "official_docs_url": row.get("official_docs_url", ""),
        "source_url": row.get("source_url", ""),
        "source_kind": row.get("source_kind", ""),
        "evidence_note": row.get("evidence_note", ""),
        "risk_note": row.get("risk_note", ""),
        "difficulty": row.get("difficulty", "medium"),
        "is_featured": bool(row.get("is_featured")),
        "sort_order": row.get("sort_order", 100),
        "quality_score": row.get("quality_score", 0),
        "quality_label": quality_label(row.get("quality_score", 0)),
        "acquisition_steps": row.get("acquisition_steps", []),
    }
    if detail:
        guide = fetch_one("SELECT * FROM claim_guides WHERE benefit_id = ?", (row["id"],))
        if guide:
            guide["steps"] = json_load(guide.get("steps"), [])
        view["acquisition_steps"] = row.get("acquisition_steps", [])
        view["acquisition_method"] = row.get("acquisition_method", "")
        view["guide"] = guide
        view["verification_records"] = fetch_all(
            "SELECT id, level, status, verified_at, evidence_url, note, created_at FROM verification_records WHERE benefit_id = ? ORDER BY id DESC",
            (row["id"],),
        )
        view["quality_breakdown"] = row.get("quality_breakdown") or {}
        view["change_logs"] = [
            change_log_view(r) for r in fetch_all(
                "SELECT * FROM change_logs WHERE benefit_id = ? ORDER BY occurred_at DESC, id DESC", (row["id"],)
            )
        ]
        view["meta"] = row.get("meta") or {}
        view["supported_model_ids"] = row.get("supported_model_ids", [])
    return view


def change_log_view(row: dict[str, Any]) -> dict[str, Any]:
    out = dict(row)
    out["change_type_label"] = LABELS["change_types"].get(out.get("change_type", ""), out.get("change_type", ""))
    return out


def activity_view(row: dict[str, Any], now: datetime | None = None,
                  models: dict[str, dict[str, Any]] | None = None) -> dict[str, Any]:
    out = dict(row)
    now = now or now_local()
    starts = parse_dt(out.get("starts_at"))
    ends = parse_dt(out.get("ends_at"))
    if ends and ends < now:
        state = "ended"
    elif starts and starts > now:
        state = "upcoming"
    else:
        state = "active"
    out["state"] = state
    out["state_label"] = {"active": "进行中", "upcoming": "即将开始", "ended": "已结束"}[state]
    out["ending_soon"] = bool(state == "active" and ends and ends <= now + timedelta(days=7))
    out["activity_type_label"] = LABELS["activity_types"].get(out.get("activity_type", ""), out.get("activity_type", ""))
    benefit = fetch_one("SELECT id, title, model_id, resource_type FROM free_benefits WHERE id = ?", (out.get("benefit_id"),)) if out.get("benefit_id") else None
    if benefit:
        out["benefit_title"] = benefit["title"]
        out["model_id"] = benefit.get("model_id")
        models = models if models is not None else _models_map()
        out["model_name"] = models.get(benefit.get("model_id") or "", {}).get("name", "")
    else:
        out["benefit_title"] = ""
        out["model_id"] = ""
        out["model_name"] = ""
    return out


def _demand_for_models(models: dict[str, dict[str, Any]]) -> dict[str, dict[str, Any]]:
    benefits = fetch_all("SELECT * FROM free_benefits")
    activities = fetch_all("SELECT * FROM activities")
    submissions = fetch_all("SELECT model_id, status FROM submissions")
    by_model: dict[str, dict[str, int]] = {
        mid: {"active": 0, "pending": 0, "expired": 0, "api_active": 0, "web_active": 0,
              "activities": 0, "submissions": 0}
        for mid in models
    }
    now = now_local()
    for b in benefits:
        mids = _model_ids_for_benefit(b["id"])
        status = public_status(b, now)
        for mid in mids:
            if mid not in by_model:
                by_model[mid] = {"active": 0, "pending": 0, "expired": 0, "api_active": 0, "web_active": 0,
                                 "activities": 0, "submissions": 0}
            by_model[mid][status] = by_model[mid].get(status, 0) + 1
            if status == "active" and b["resource_type"] in ("free_api", "registration_bonus", "no_verified_quota"):
                by_model[mid]["api_active"] += 1
            if status == "active" and b["resource_type"] in ("free_trial",):
                by_model[mid]["web_active"] += 1
    benefit_model = {b["id"]: b["model_id"] for b in benefits}
    for a in activities:
        act = activity_view(a, now, models)
        if act["state"] == "active":
            mid = act.get("model_id")
            if mid and mid in by_model:
                by_model[mid]["activities"] += 1
    for s in submissions:
        mid = s.get("model_id")
        if mid and mid in by_model:
            by_model[mid]["submissions"] += 1
    result: dict[str, dict[str, Any]] = {}
    for mid, counts in by_model.items():
        score = min(100, counts["active"] * 9 + counts["pending"] * 2 + counts["activities"] * 4 +
                    counts["submissions"] * 5 + (10 if counts["api_active"] else 0) + (5 if counts["web_active"] else 0))
        if score >= 65:
            level = "高关注"
        elif score >= 40:
            level = "中等关注"
        elif score > 0:
            level = "低关注"
        else:
            level = "暂无关注"
        signals = []
        if counts["active"]:
            signals.append(f"{counts['active']} 项已核实福利")
        if counts["pending"]:
            signals.append(f"{counts['pending']} 项待核验线索")
        if counts["active"] == 0 and counts["pending"]:
            signals.append("仅有待核验线索，不作为有效福利")
        if counts["api_active"]:
            signals.append("含已核实 API / Tokens 入口")
        if counts["web_active"]:
            signals.append("含网页 / App 免费体验")
        if counts["activities"]:
            signals.append(f"{counts['activities']} 个进行中活动")
        if counts["submissions"]:
            signals.append(f"{counts['submissions']} 条用户提交待关注")
        if not signals:
            signals.append("暂无站内供给或线索")
        if counts["active"] > 0 and counts["pending"] > 0:
            status = "有已核实福利 + 线索"
        elif counts["active"] > 0:
            status = "有已核实福利"
        elif counts["pending"] > 0:
            status = "仅有待核验线索"
        else:
            status = "暂无可用记录"
        result[mid] = {
            "score": score,
            "level": level,
            "status": status,
            "signals": signals,
            "counts": counts,
            "formula": "站内关注度 = min(100, 已核实福利×9 + 待核验线索×2 + 进行中活动×4 + 用户提交×5 + 含 API 福利+10 + 含网页免费福利+5)",
            "note": "站内关注度只反映本站供给与用户线索数量，不代表模型能力、真实市场需求或安全性排名。",
        }
    return result


def model_summary(row: dict[str, Any], *, demand: dict[str, Any] | None = None,
                  providers: dict[str, dict[str, Any]] | None = None,
                  benefits: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    providers = providers if providers is not None else _providers_map()
    demand = demand if demand is not None else _demand_for_models(_models_map()).get(row["id"], {})
    benefits = benefits if benefits is not None else fetch_all(
        "SELECT * FROM free_benefits WHERE id IN (SELECT benefit_id FROM benefit_models WHERE model_id = ?)",
        (row["id"],),
    )
    now = now_local()
    active = [b for b in benefits if public_status(b, now) == "active"]
    pending = [b for b in benefits if public_status(b, now) == "pending"]
    expired = [b for b in benefits if public_status(b, now) == "expired"]
    platforms = _platforms_map()
    active = sorted(active, key=lambda b: (-int(b.get("is_featured") or 0), -int(b.get("quality_score") or 0), b.get("sort_order", 100)))
    return {
        "id": row["id"],
        "name": row["name"],
        "name_en": row.get("name_en", ""),
        "description": row.get("description", ""),
        "provider_id": row.get("provider_id"),
        "provider_name": providers.get(row.get("provider_id") or "", {}).get("name", ""),
        "capabilities": row.get("capabilities", []),
        "tags": row.get("tags", []),
        "official_url": row.get("official_url", ""),
        "is_domestic": bool(row.get("is_domestic", 1)),
        "updated_at": row.get("updated_at"),
        "demand": demand,
        "github": github_for_model(row["id"]),
        "basket_status": demand.get("status", "暂无可用记录") if demand else "暂无可用记录",
        "counts": {
            "active": len(active), "pending": len(pending), "expired": len(expired),
            "platforms": len({b["platform_id"] for b in active}),
        },
        "top_benefits": [
            {
                "id": b["id"], "title": b["title"], "platform_name": b["platform_name"],
                "resource_type": b["resource_type"], "resource_type_label": LABELS["resource_types"].get(b["resource_type"], b["resource_type"]),
                "free_type": b["free_type"], "free_type_label": LABELS["free_types"].get(b["free_type"], b["free_type"]),
                "quota_text": b.get("quota_text") or b.get("summary") or "",
                "quota_period": b.get("quota_period", ""),
                "verification_level": b.get("verification_level", "C"),
                "verification_level_label": LABELS["verification_levels"].get(b.get("verification_level", "C"), ""),
                "quality_score": b.get("quality_score", 0),
            }
            for b in active[:2]
        ],
        "clues": [{"id": b["id"], "title": b["title"], "platform_name": b["platform_name"]} for b in pending[:3]],
    }


def models_list(*, q: str = "", capability: str = "", provider_id: str = "", basket: str = "",
                sort: str = "demand", page: int = 1, limit: int = 24) -> dict[str, Any]:
    all_models = list(_models_map().values())
    providers = _providers_map()
    demand = _demand_for_models({m["id"]: m for m in all_models})
    low = q.strip().lower()
    items = []
    for m in all_models:
        if q and low not in " ".join([m["name"], m.get("name_en", ""), m.get("description", ""), m["id"]]).lower():
            continue
        if capability and capability not in m.get("capabilities", []):
            continue
        if provider_id and m.get("provider_id") != provider_id:
            continue
        summary = model_summary(m, demand=demand.get(m["id"], {}), providers=providers)
        if basket:
            st = summary["basket_status"]
            if basket == "verified" and "有已核实" not in st:
                continue
            if basket == "clue" and "线索" not in st:
                continue
            if basket == "none" and st != "暂无可用记录":
                continue
        items.append(summary)
    if sort == "name":
        items.sort(key=lambda x: (x["name"], x["id"]))
    elif sort == "updated":
        items.sort(key=lambda x: x.get("updated_at") or "", reverse=True)
    elif sort == "demand":
        items.sort(key=lambda x: (-x["demand"].get("score", 0), x["name"]))
    elif sort == "github":
        items.sort(key=lambda x: (-(x.get("github") or {}).get("stars", -1), x["name"]))
    else:
        items.sort(key=lambda x: (-x["demand"].get("score", 0), x["name"]))
    total = len(items)
    pages = max(1, math.ceil(total / limit))
    page = max(1, min(page, pages))
    return {"items": items[(page - 1) * limit: page * limit], "total": total, "page": page, "pages": pages,
            "limit": limit, "sort": sort,
            "filters": {"q": q, "capability": capability, "provider_id": provider_id, "basket": basket,
                        "capabilities": sorted({c for m in all_models for c in m.get("capabilities", [])}),
                        "providers": [{"id": p["id"], "name": p["name"]} for p in providers.values() if any(m.get("provider_id") == p["id"] for m in all_models)]}}


def model_detail(model_id: str) -> dict[str, Any] | None:
    raw = fetch_one("SELECT * FROM models WHERE id = ?", (model_id,))
    if not raw:
        return None
    raw["capabilities"] = json_load(raw.get("capabilities"), [])
    raw["tags"] = json_load(raw.get("tags"), [])
    providers = _providers_map()
    platforms = _platforms_map()
    models = _models_map()
    benefits = fetch_all(
        "SELECT * FROM free_benefits WHERE id IN (SELECT benefit_id FROM benefit_models WHERE model_id = ?) ORDER BY sort_order, id",
        (model_id,),
    )
    demand = _demand_for_models(models).get(model_id, {})
    summary = model_summary(raw, demand=demand, providers=providers, benefits=benefits)
    views = [benefit_view(b, platforms=platforms, models=models, providers=providers) for b in benefits]
    active = [v for v in views if v["status"] == "active"]
    pending = [v for v in views if v["status"] == "pending"]
    expired = [v for v in views if v["status"] == "expired"]
    platform_counts: dict[str, dict[str, Any]] = {}
    for b in benefits:
        p = platforms.get(b["platform_id"], {})
        entry = platform_counts.setdefault(b["platform_id"], {
            "id": b["platform_id"], "name": b["platform_name"], "provider_type": b["provider_type"],
            "provider_type_label": LABELS["provider_types"].get(b["provider_type"], b["provider_type"]),
            "category": p.get("category", ""), "official_url": p.get("official_url", ""),
            "transparency_note": p.get("transparency_note", ""), "active_count": 0, "pending_count": 0, "expired_count": 0,
        })
        entry[{"active": "active_count", "pending": "pending_count", "expired": "expired_count"}[public_status(b)]] += 1
    benefit_ids = [b["id"] for b in benefits]
    changes: list[dict[str, Any]] = []
    if benefit_ids:
        placeholders = ",".join("?" for _ in benefit_ids)
        rows = fetch_all(
            f"SELECT * FROM change_logs WHERE benefit_id IN ({placeholders}) OR title LIKE ? OR summary LIKE ? ORDER BY occurred_at DESC, id DESC LIMIT 20",
            (*benefit_ids, f"%{raw['name']}%", f"%{raw['name']}%"),
        )
        changes = [change_log_view(r) for r in rows]
    activities = [activity_view(r, models=models) for r in fetch_all("SELECT * FROM activities")]
    related_activities = [a for a in activities if ("benefit_id" in a and a["benefit_id"] in benefit_ids) or
                          a.get("model_id") == model_id or (raw["name"].split()[0] in a.get("title", ""))]
    return {
        **summary,
        "profiles": public_profiles_for_model(model_id),
        "active_benefits": active,
        "pending_benefits": pending,
        "expired_benefits": expired,
        "platforms": sorted(platform_counts.values(), key=lambda x: (-(x["active_count"] * 10 + x["pending_count"]), x["name"])),
        "activities": related_activities,
        "change_logs": changes,
        "pending_note": "待核验线索仅用于发现入口，未确认为有效福利；请以平台实时页面为准。",
    }


def benefits_query(*, status: str = "active", resource_type: str = "", free_type: str = "",
                   platform_id: str = "", model_id: str = "", provider_id: str = "",
                   provider_type: str = "", verification_level: str = "", no_payment: bool = False,
                   no_real_name: bool = False, q: str = "", sort: str = "recommend",
                   page: int = 1, limit: int = 18) -> dict[str, Any]:
    rows = fetch_all("SELECT * FROM free_benefits")
    platforms = _platforms_map()
    providers = _providers_map()
    models = _models_map()
    now = now_local()
    if model_id:
        ids = {r["benefit_id"] for r in fetch_all("SELECT benefit_id FROM benefit_models WHERE model_id = ?", (model_id,))}
    else:
        ids = None
    low = q.strip().lower()
    filtered: list[dict[str, Any]] = []
    for row in rows:
        view = benefit_view(row, platforms=platforms, models=models, providers=providers, now=now)
        if view is None:
            continue
        if ids is not None and row["id"] not in ids:
            continue
        if status != "all" and view["status"] != status:
            continue
        if resource_type and view["resource_type"] != resource_type:
            continue
        if free_type and view["free_type"] != free_type:
            continue
        if platform_id and view["platform_id"] != platform_id:
            continue
        if provider_id and view["provider_id"] != provider_id:
            continue
        if provider_type and view["platform_provider_type"] != provider_type:
            continue
        if verification_level and view["verification_level"] != verification_level:
            continue
        if no_payment and view["requires_payment_binding"]:
            continue
        if no_real_name and view["requires_real_name"]:
            continue
        if low:
            hay = " ".join([view["title"], view["summary"], view["platform_name"], view.get("provider_name", ""),
                            " ".join(m["name"] for m in view["models"]), view.get("quota_text", "")]).lower()
            if low not in hay:
                continue
        filtered.append(view)
    if sort == "quality":
        filtered.sort(key=lambda x: (-int(x.get("quality_score") or 0), x.get("sort_order", 100), x["title"]))
    elif sort == "newest":
        filtered.sort(key=lambda x: (x.get("updated_at") or "", x.get("verified_at") or ""), reverse=True)
    elif sort == "quota":
        filtered.sort(key=lambda x: (-(x.get("quota_amount") or 0), x.get("sort_order", 100)))
    else:
        filtered.sort(key=lambda x: (-int(bool(x.get("is_featured"))), int(x.get("sort_order", 100)),
                                     -int(x.get("quality_score") or 0)))
    total = len(filtered)
    pages = max(1, math.ceil(total / limit))
    page = max(1, min(page, pages))
    return {
        "items": filtered[(page - 1) * limit: page * limit], "total": total, "page": page, "pages": pages,
        "limit": limit, "sort": sort, "status": status,
        "filters": {
            "resource_types": LABELS["resource_types"],
            "free_types": LABELS["free_types"],
            "verification_levels": LABELS["verification_levels"],
            "provider_types": LABELS["provider_types"],
            "platforms": [{"id": p["id"], "name": p["name"]} for p in sorted(platforms.values(), key=lambda x: x["name"])],
            "providers": [{"id": p["id"], "name": p["name"]} for p in sorted(providers.values(), key=lambda x: x["name"])],
            "models": [{"id": m["id"], "name": m["name"]} for m in sorted(models.values(), key=lambda x: x["name"])],
        },
    }


def benefit_detail(benefit_id: str) -> dict[str, Any] | None:
    row = fetch_one("SELECT * FROM free_benefits WHERE id = ?", (benefit_id,))
    if not row:
        return None
    view = benefit_view(row, detail=True)
    if view is None:
        return None
    model_ids = [m["id"] for m in view["models"]]
    benefit_ids = [benefit_id]
    related = []
    if model_ids:
        placeholders = ",".join("?" for _ in model_ids)
        related = fetch_all(
            f"SELECT * FROM free_benefits WHERE status = 'active' AND id IN (SELECT benefit_id FROM benefit_models WHERE model_id IN ({placeholders})) AND id != ? ORDER BY is_featured DESC, quality_score DESC LIMIT 6",
            (*model_ids, benefit_id),
        )
    view["related_benefits"] = [benefit_view(r) for r in related]
    view["alert"] = (
        "此条目已过活动结束时间或标记为失效，请勿依据旧攻略操作。" if view["status"] == "expired" else
        "此条为待核验线索，尚未确认为有效福利，请以官方页面为准。" if view["status"] == "pending" else
        "福利规则可能调整，领取前请以官方页面最新说明为准。"
    )
    return view


def activities_query(state: str = "all") -> list[dict[str, Any]]:
    models = _models_map()
    platforms = _platforms_map()
    result = []
    for row in fetch_all("SELECT * FROM activities ORDER BY ends_at IS NULL, ends_at ASC"):
        item = activity_view(row, models=models)
        item["platform_name"] = platforms.get(item.get("platform_id") or "", {}).get("name", item.get("platform_id") or "")
        if state != "all" and item["state"] != state:
            continue
        result.append(item)
    return result


def changes_query(change_type: str = "all", limit: int = 50) -> list[dict[str, Any]]:
    rows = fetch_all("SELECT * FROM change_logs ORDER BY occurred_at DESC, id DESC LIMIT ?", (limit * 2,))
    models = _models_map()
    platforms = _platforms_map()
    benefit_map: dict[str, dict[str, Any]] = {}
    for b in fetch_all("SELECT id, title, model_id, platform_id FROM free_benefits"):
        benefit_map[b["id"]] = b
    out = []
    for row in rows:
        if change_type != "all" and row["change_type"] != change_type:
            continue
        item = change_log_view(row)
        benefit = benefit_map.get(row.get("benefit_id") or "")
        item["benefit_title"] = benefit["title"] if benefit else ""
        item["model_name"] = models.get((benefit or {}).get("model_id") or "", {}).get("name", "")
        item["platform_name"] = platforms.get(row.get("platform_id") or (benefit or {}).get("platform_id") or "", {}).get("name", "")
        out.append(item)
        if len(out) >= limit:
            break
    return out


def stats() -> dict[str, Any]:
    rows = fetch_all("SELECT * FROM free_benefits")
    now = now_local()
    statuses = [public_status(r, now) for r in rows]
    active = [r for r, s in zip(rows, statuses) if s == "active"]
    return {
        "models": fetch_one("SELECT COUNT(*) AS c FROM models")["c"],
        "platforms": fetch_one("SELECT COUNT(*) AS c FROM platforms")["c"],
        "providers": fetch_one("SELECT COUNT(*) AS c FROM providers")["c"],
        "benefits_total": len(rows),
        "benefits_active": len(active),
        "benefits_pending": statuses.count("pending"),
        "benefits_expired": statuses.count("expired"),
        "api_active": sum(1 for r in active if r["resource_type"] in ("free_api", "registration_bonus")),
        "activities_active": sum(1 for a in activities_query() if a["state"] == "active"),
        "verified_a": sum(1 for r in active if r["verification_level"] == "A"),
        "verified_b": sum(1 for r in active if r["verification_level"] == "B"),
        "updated_at": max((r["updated_at"] for r in rows), default=BASELINE_DATE),
        "baseline_date": BASELINE_DATE,
        "counts_note": "有效福利只包含管理员确认后的 active 条目；待核验线索与失效条目不混入有效数量。",
    }


def config_payload() -> dict[str, Any]:
    return {
        "site": {
            "name": "赛博鸡蛋篮子",
            "name_en": "Cyber Egg Basket",
            "slogan": "先看篮子，再领鸡蛋；先读硬约束，再点领取。",
            "baseline_date": BASELINE_DATE,
        },
        "labels": LABELS,
        "quality_dimensions": DIMENSIONS,
        "scoring_note": "信息质量分由信息来源、额度完整度、时效、领取步骤、API 证据、平台透明度六个维度组成，只表示信息完整度，不代表模型能力、安全性或平台推荐。",
        "demand_formula": "站内关注度 = min(100, 已核实福利×9 + 待核验线索×2 + 进行中活动×4 + 用户提交×5 + 含 API 福利+10 + 含网页免费福利+5)",
        "demand_note": "站内关注度只反映本站供给与用户线索数量，不代表模型能力、真实市场需求或安全性排名。",
        "disclaimer": "平台为第三方信息整理与核验状态展示工具，不提供任何 API 中转、代充、代注册或额度转售；所有入口均指向平台官方地址。福利规则和额度可能随时变化，请以官方页面为准。",
        "counts": stats(),
    }


def home_payload() -> dict[str, Any]:
    models = _models_map()
    providers = _providers_map()
    platforms = _platforms_map()
    demand = _demand_for_models(models)
    model_items = [model_summary(m, demand=demand.get(m["id"], {}), providers=providers) for m in models.values()]
    model_items.sort(key=lambda x: (-x["demand"].get("score", 0), x["name"]))
    featured_rows = fetch_all("SELECT * FROM free_benefits WHERE status = 'active' ORDER BY is_featured DESC, sort_order ASC LIMIT 6")
    features = [benefit_view(r, platforms=platforms, models=models, providers=providers) for r in featured_rows]
    featured_models = model_items[:6]
    activities = [a for a in activities_query() if a["state"] in ("active", "upcoming")][:4]
    changes = changes_query(limit=5)
    return {
        "stats": stats(),
        "featured_models": featured_models,
        "featured_benefits": [f for f in features if f and f["status"] == "active"],
        "activities": activities,
        "changes": changes,
        "how_to_preview": [
            {"step": 1, "title": "选模型", "text": "先在模型库确认是否有已核实福利；只有“待核验线索”的模型不按有效福利展示。"},
            {"step": 2, "title": "看额度", "text": "打开福利卡核对额度、有效期、是否需要实名/绑卡/邀请，以及证据等级。"},
            {"step": 3, "title": "去官方领", "text": "领取与注册按钮只跳转官方或明确标注的第三方平台，不在本站输入手机号、密码或 API Key。"},
            {"step": 4, "title": "记入篮子", "text": "用本地清单记录已领取额度与到期日；清单只保存在当前浏览器，没有账号与云端同步。"},
        ],
    }
