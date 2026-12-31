"""Open-data import pipeline.

External lists and community tables are discovery clues only.  The pipeline
validates, classifies, screens for domestic models, detects duplicates and
always stages accepted items as ``pending`` for manual verification.
"""
from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

from .database import connect, fetch_all, fetch_one, json_dump, now_iso
from .seed import BENEFITS, MODELS, PLATFORMS, PLATFORM_BY_ID, MODEL_BY_ID

SUPPORTED_FORMATS = ("json", "yaml", "markdown")
ROW_LIST_KEYS = ("items", "records", "benefits", "resources", "data", "rows", "list")

ALIASES = {
    "title": ("title", "name", "福利名称", "名称", "项目名称", "resource"),
    "model": ("model", "model_name", "模型", "模型名称", "models"),
    "platform": ("platform", "platform_name", "平台", "平台名称", "渠道", "provider"),
    "claim_url": ("claim_url", "url", "link", "领取网址", "领取链接", "链接", "入口"),
    "description": ("description", "desc", "benefit", "福利说明", "免费额度", "额度说明", "quota_text", "quota", "说明"),
    "evidence_url": ("evidence_url", "evidence", "source", "source_url", "证据来源", "来源", "信息来源", "官方链接"),
    "steps": ("steps", "领取步骤", "步骤", "acquisition_steps", "method", "领取方式"),
    "quota_text": ("quota", "quota_text", "额度", "额度内容"),
    "quota_period": ("period", "validity", "有效期", "额度有效期"),
    "updated_at": ("updated_at", "updated", "更新时间", "更新日期", "核实日期"),
    "tags": ("tags", "标签"),
}

FOREIGN_MODEL_WORDS = (
    "openai", "gpt-", "gpt4", "gpt-4", "chatgpt", "claude", "anthropic", "gemini", "google",
    "mistral", "llama", "meta ", "grok", "xai", "openrouter", "groq", "cohere", "perplexity",
    "deepmind", "azure openai", "aws bedrock", "海外", "国外",
)

MODEL_ALIASES = {
    "deepseek": ("deepseek", "深度求索"),
    "qwen": ("qwen", "通义千问", "通义", "千问"),
    "kimi": ("kimi", "moonshot", "月之暗面"),
    "glm": ("glm", "智谱", "chatglm", "bigmodel"),
    "doubao": ("doubao", "豆包", "火山方舟", "volcengine", "ark "),
    "minimax": ("minimax", "海螺", "hailuo"),
    "hunyuan": ("hunyuan", "混元", "元宝"),
    "ernie": ("ernie", "文心", "wenxin", "千帆"),
    "mimo": ("mimo", "小米"),
    "stepfun": ("stepfun", "阶跃", "step-", "step "),
    "spark": ("spark", "星火", "讯飞", "iflytek"),
}

PLATFORM_ALIASES = {
    "zhipu-bigmodel": ("智谱", "bigmodel", "glm"),
    "moonshot-api": ("kimi 开放平台", "moonshot", "月之暗面开放"),
    "aliyun-bailian": ("阿里云百炼", "百炼", "bailian", "dashscope"),
    "baidu-qianfan": ("百度千帆", "千帆", "qianfan"),
    "volcano-ark": ("火山方舟", "火山引擎", "volcano", "ark"),
    "iflytek-spark": ("讯飞星火", "星火开放平台", "sparkapi"),
    "siliconflow": ("硅基流动", "siliconflow"),
    "modelscope": ("魔搭", "modelscope"),
    "tencent-tokenhub": ("tokenhub", "腾讯云 tokenhub", "腾讯云大模型"),
    "scnet": ("超算互联网", "scnet"),
    "ctyun": ("天翼云", "息壤", "ctyun"),
    "deepseek-platform": ("deepseek 开放平台", "deepseek开放平台", "platform.deepseek"),
    "minimax-platform": ("minimax 开放平台", "minimax开放平台"),
    "stepfun-platform": ("阶跃星辰开放", "stepfun platform", "platform.stepfun"),
    "jdcloud-ai": ("京东云", "jdcloud"),
}


class ImportErrorDetail(ValueError):
    """Parsing error safe to show in the admin interface."""


def _clean_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, (list, tuple)):
        return " ".join(_clean_text(v) for v in value)
    if isinstance(value, dict):
        return json.dumps(value, ensure_ascii=False)
    return str(value).strip()


def _pick(record: dict[str, Any], key: str) -> Any:
    for alias in ALIASES[key]:
        if alias in record and record[alias] not in (None, ""):
            return record[alias]
    lowered = {str(k).lower(): v for k, v in record.items()}
    for alias in ALIASES[key]:
        if alias.lower() in lowered and lowered[alias.lower()] not in (None, ""):
            return lowered[alias.lower()]
    return ""


def detect_format(content: str) -> str:
    stripped = content.lstrip("\ufeff \t\r\n")
    if stripped.startswith("{") or stripped.startswith("["):
        return "json"
    if re.search(r"^\s*\|.+\|\s*$\n\s*\|?\s*:?-{2,}", stripped, re.M):
        return "markdown"
    return "yaml"


def _unwrap(data: Any) -> list[dict[str, Any]]:
    if isinstance(data, list):
        items = data
    elif isinstance(data, dict):
        items = None
        for key in ROW_LIST_KEYS:
            if isinstance(data.get(key), list):
                items = data[key]
                break
        if items is None:
            items = [data]
    else:
        items = []
    result: list[dict[str, Any]] = []
    for item in items:
        if isinstance(item, dict):
            result.append(item)
        else:
            result.append({"name": _clean_text(item)})
    return result


def _parse_json(content: str) -> list[dict[str, Any]]:
    try:
        return _unwrap(json.loads(content))
    except json.JSONDecodeError as exc:
        raise ImportErrorDetail(f"JSON 格式错误：{exc.msg}（第 {exc.lineno} 行）") from exc


def _parse_yaml(content: str) -> list[dict[str, Any]]:
    try:
        import yaml
    except ImportError as exc:  # pragma: no cover - dependency is in requirements
        raise ImportErrorDetail("服务器未安装 PyYAML，无法解析 YAML") from exc
    try:
        return _unwrap(yaml.safe_load(content))
    except Exception as exc:  # PyYAML raises several YAML error types
        raise ImportErrorDetail(f"YAML 格式错误：{exc}") from exc


def _split_md_row(line: str) -> list[str]:
    text = line.strip()
    if text.startswith("|"):
        text = text[1:]
    if text.endswith("|"):
        text = text[:-1]
    return [cell.strip().replace("\\|", "|") for cell in re.split(r"(?<!\\)\|", text)]


def _parse_markdown(content: str) -> list[dict[str, Any]]:
    lines = content.splitlines()
    records: list[dict[str, Any]] = []
    i = 0
    table_count = 0
    while i < len(lines):
        if "|" in lines[i] and i + 1 < len(lines) and re.match(r"^\s*\|?\s*:?-{2,}", lines[i + 1]):
            headers = _split_md_row(lines[i])
            i += 2
            rows = []
            while i < len(lines) and "|" in lines[i] and lines[i].strip():
                cells = _split_md_row(lines[i])
                if len(cells) < len(headers):
                    cells += [""] * (len(headers) - len(cells))
                rows.append(dict(zip(headers, cells[:len(headers)])))
                i += 1
            if rows:
                table_count += 1
                records.extend(rows)
            continue
        i += 1
    if not records:
        raise ImportErrorDetail("Markdown 中没有找到可用表格（需要表头行 + 分隔行 + 数据行）")
    return records


def parse_records(content: str, fmt: str = "auto") -> tuple[list[dict[str, Any]], str]:
    if not content or not content.strip():
        raise ImportErrorDetail("导入内容不能为空")
    fmt = (fmt or "auto").lower()
    if fmt == "auto":
        fmt = detect_format(content)
    if fmt == "json":
        return _parse_json(content), "json"
    if fmt in ("yaml", "yml"):
        return _parse_yaml(content), "yaml"
    if fmt in ("markdown", "md"):
        return _parse_markdown(content), "markdown"
    raise ImportErrorDetail(f"不支持的格式：{fmt}，请使用 json / yaml / markdown")


def _match_model(text: str) -> tuple[str | None, list[str]]:
    low = (text or "").lower()
    matches = []
    for mid, aliases in MODEL_ALIASES.items():
        if any(alias.lower() in low for alias in aliases):
            matches.append(mid)
    return (matches[0] if matches else None), matches


def _match_platform(text: str) -> str | None:
    low = (text or "").lower()
    for pid, aliases in PLATFORM_ALIASES.items():
        if any(alias.lower() in low for alias in aliases):
            return pid
    for p in PLATFORMS:
        if p["name"].lower() in low or p["id"].lower() in low:
            return p["id"]
    return None


def _looks_foreign(record: dict[str, Any], model_id: str | None, platform_id: str | None) -> bool:
    if model_id:
        return False
    text = " ".join(_clean_text(v) for v in record.values()).lower()
    if platform_id and PLATFORM_BY_ID.get(platform_id, {}).get("provider_type") in ("vendor_official", "third_party", "community"):
        # A known domestic platform/community clue is not rejected solely for
        # mentioning a foreign model in a mixed list; model must still resolve.
        return False
    return any(word in text for word in FOREIGN_MODEL_WORDS)


def _parse_quota(text: str) -> tuple[float | None, str]:
    if not text:
        return None, ""
    m = re.search(r"(\d+(?:\.\d+)?)\s*(万|亿)?\s*(?:个)?\s*(tokens?|Token|token)", text, re.I)
    if m:
        amount = float(m.group(1))
        if m.group(2) == "万":
            amount *= 10_000
        elif m.group(2) == "亿":
            amount *= 100_000_000
        return amount, "tokens"
    m = re.search(r"(\d+(?:\.\d+)?)\s*(万|亿)?\s*(?:元|CNY|RMB)", text, re.I)
    if m:
        amount = float(m.group(1))
        if m.group(2) == "万":
            amount *= 10_000
        elif m.group(2) == "亿":
            amount *= 100_000_000
        return amount, "CNY"
    return None, ""


def _classify(text: str) -> tuple[str, str, str]:
    low = (text or "").lower()
    if any(w in low for w in ("不提供额度", "聚合", "网关", "工具", "导航清单", "代理")):
        return "open_source_tool", "tool_no_quota", "tool_no_quota"
    if any(w in low for w in ("api", "接口", "sdk", "endpoint", "接入", "key")):
        resource = "free_api"
    elif any(w in low for w in ("网页", "app", "聊天", "对话", "体验")):
        resource = "free_trial"
    else:
        resource = "free_api"
    if any(w in low for w in ("签到", "每日", "每天")):
        free = "daily_free_quota"
    elif any(w in low for w in ("邀请", "拉新")):
        free = "invite_reward"
    elif any(w in low for w in ("学生", "校园")):
        free = "student"
    elif any(w in low for w in ("积分", "兑换")):
        free = "points_task"
    elif any(w in low for w in ("限时", "活动", "截止", "双十一")):
        free = "limited_time_activity"
    elif any(w in low for w in ("注册", "新用户", "新人", "首登", "首次")):
        free = "new_user_quota"
    elif any(w in low for w in ("长期", "永久", "免费模型")):
        free = "permanent_free"
    else:
        free = "new_user_quota"
    return resource, free, "imported"


def _valid_url(url: str) -> bool:
    try:
        parsed = urlparse(url)
        return parsed.scheme in ("http", "https") and bool(parsed.netloc)
    except ValueError:
        return False


def _normalize_claim_url(value: str) -> str:
    return value.strip().rstrip("/").lower()


def _fingerprint(normalized: dict[str, Any], platform_id: str | None) -> tuple[str, str]:
    key = platform_id or normalized["platform_name"].lower()
    title = re.sub(r"\s+", " ", normalized["title"].lower()).strip()
    return key, title


def _existing_duplicate(normalized: dict[str, Any], platform_id: str | None) -> dict[str, Any] | None:
    url = _normalize_claim_url(normalized["claim_url"])
    if url:
        row = fetch_one("SELECT id, title, platform_id FROM free_benefits WHERE lower(rtrim(claim_url, '/')) = ?", (url,))
        if row:
            return row
    pkey, title = _fingerprint(normalized, platform_id)
    rows = fetch_all("SELECT id, title, platform_id FROM free_benefits WHERE platform_id = ?", (platform_id,)) if platform_id else []
    for row in rows:
        if re.sub(r"\s+", " ", row["title"].lower()).strip() == title:
            return row
    return None


def normalize_record(record: dict[str, Any]) -> dict[str, Any]:
    return {
        "title": _clean_text(_pick(record, "title")),
        "model_text": _clean_text(_pick(record, "model")),
        "platform_name": _clean_text(_pick(record, "platform")),
        "claim_url": _clean_text(_pick(record, "claim_url")),
        "description": _clean_text(_pick(record, "description")),
        "evidence_url": _clean_text(_pick(record, "evidence_url")),
        "steps": _pick(record, "steps"),
        "quota_text": _clean_text(_pick(record, "quota_text")),
        "quota_period": _clean_text(_pick(record, "quota_period")),
        "updated_at": _clean_text(_pick(record, "updated_at")),
        "tags": _pick(record, "tags"),
    }


def analyze_records(records: list[dict[str, Any]], existing_ids: set[str] | None = None) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    batch_seen: dict[tuple[str, str], int] = {}
    batch_urls: dict[str, int] = {}
    for index, raw in enumerate(records, 1):
        normalized = normalize_record(raw)
        combined = " ".join(str(v) for v in normalized.values() if isinstance(v, str))
        model_id, model_matches = _match_model(" ".join([normalized["model_text"], combined]))
        platform_id = _match_platform(" ".join([normalized["platform_name"], normalized["claim_url"], normalized["title"]]))
        if platform_id is None and normalized["platform_name"]:
            # preserve the new platform name for admin review; never auto-link a
            # guessed provider
            pass
        resource_type, free_type, subtype = _classify(combined)
        quota_amount, quota_unit = _parse_quota(normalized["quota_text"] or combined)
        issues: list[str] = []
        warnings: list[str] = []
        if not normalized["title"]:
            issues.append("缺少福利名称")
        if not normalized["claim_url"]:
            issues.append("缺少领取链接")
        elif not _valid_url(normalized["claim_url"]):
            issues.append("领取链接不是合法 http(s) URL")
        if not normalized["evidence_url"]:
            warnings.append("缺少证据来源")
        elif not _valid_url(normalized["evidence_url"]):
            warnings.append("证据来源不是合法 http(s) URL")
        if not normalized["updated_at"]:
            warnings.append("缺少更新时间")
        if _looks_foreign(raw, model_id, platform_id):
            issues.append("疑似海外模型/平台，超出国产模型范围")
        if not model_id:
            warnings.append("未匹配到已收录国产模型")
        if not platform_id:
            warnings.append("未匹配到已收录平台，提交后将作为待核验平台线索")
        if resource_type == "free_api" and quota_amount is None and not normalized["quota_text"]:
            warnings.append("缺少额度说明")

        dup_of = None
        existing = _existing_duplicate(normalized, platform_id) if normalized["title"] or normalized["claim_url"] else None
        if existing:
            dup_of = existing["id"]
            issues.append(f"与现有资源重复：{existing['id']}")
        else:
            url_key = _normalize_claim_url(normalized["claim_url"])
            if url_key and url_key in batch_urls:
                dup_of = f"batch:{batch_urls[url_key]}"
                issues.append(f"与本批次第 {batch_urls[url_key]} 条领取链接重复")
            elif normalized["title"]:
                fp = _fingerprint(normalized, platform_id)
                if fp in batch_seen:
                    dup_of = f"batch:{batch_seen[fp]}"
                    issues.append(f"与本批次第 {batch_seen[fp]} 条平台+名称重复")
                else:
                    batch_seen[fp] = index
            if url_key and url_key not in batch_urls:
                batch_urls[url_key] = index

        if dup_of:
            decision = "duplicate"
        elif issues:
            decision = "reject"
        else:
            decision = "review"
        results.append({
            "index": index,
            "raw_keys": sorted(str(k) for k in raw.keys()),
            "normalized": normalized,
            "resolved_model_id": model_id,
            "model_matches": model_matches,
            "resolved_platform_id": platform_id,
            "resolved_platform_name": PLATFORM_BY_ID.get(platform_id, {}).get("name") if platform_id else normalized["platform_name"],
            "resource_type": resource_type,
            "free_type": free_type,
            "benefit_subtype": subtype,
            "quota_amount": quota_amount,
            "quota_unit": quota_unit,
            "link_valid": _valid_url(normalized["claim_url"]),
            "duplicate_of": dup_of,
            "issues": issues,
            "warnings": warnings,
            "decision": decision,
        })
    return results


def preview_import(content: str, fmt: str = "auto", source_name: str = "") -> dict[str, Any]:
    records, actual_format = parse_records(content, fmt)
    analyzed = analyze_records(records)
    counts = {
        "total": len(analyzed),
        "review": sum(1 for x in analyzed if x["decision"] == "review"),
        "reject": sum(1 for x in analyzed if x["decision"] == "reject"),
        "duplicate": sum(1 for x in analyzed if x["decision"] == "duplicate"),
    }
    return {
        "source_name": source_name,
        "format": actual_format,
        "counts": counts,
        "items": analyzed,
        "policy": "所有通过格式检查的条目只会进入待核验队列；管理员核验前不会显示为有效福利。",
    }


def _slug(text: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return base[:32] or "item"


def commit_import(content: str, fmt: str = "auto", source_name: str = "", admin_key: str = "admin") -> dict[str, Any]:
    preview = preview_import(content, fmt, source_name)
    created: list[str] = []
    skipped: list[dict[str, Any]] = []
    batch_id = "imp_" + uuid.uuid4().hex[:10]
    now = now_iso()
    with connect() as conn:
        for item in preview["items"]:
            if item["decision"] != "review":
                skipped.append({"index": item["index"], "decision": item["decision"], "issues": item["issues"]})
                continue
            norm = item["normalized"]
            platform_id = item["resolved_platform_id"]
            if not platform_id:
                # New platform is created only in pending state.
                platform_id = "pending-" + _slug(norm["platform_name"] or "platform") + "-" + uuid.uuid4().hex[:6]
                conn.execute(
                    "INSERT OR IGNORE INTO platforms (id, provider_id, name, name_en, provider_type, category, description, official_url, register_url, claim_url, api_base_url, docs_url, transparency_note, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (platform_id, None, norm["platform_name"] or "待核验平台", norm["platform_name"] or "待核验平台", "pending_review",
                     "导入待核验", "来源导入的新平台线索，尚未核验。", "", "", norm["claim_url"], "", "", "社区导入线索，需管理员核验", now, now),
                )
            platform = conn.execute("SELECT * FROM platforms WHERE id = ?", (platform_id,)).fetchone()
            model_id = item["resolved_model_id"]
            bid = "imp-" + _slug(norm["title"]) + "-" + uuid.uuid4().hex[:8]
            provider_id = None
            if model_id:
                row = conn.execute("SELECT provider_id FROM models WHERE id = ?", (model_id,)).fetchone()
                provider_id = row["provider_id"] if row else None
            steps = norm["steps"]
            if isinstance(steps, str):
                steps = [s.strip() for s in re.split(r"[\n；;。]", steps) if s.strip()]
            if not isinstance(steps, list):
                steps = []
            title = norm["title"]
            quota_text = norm["quota_text"] or norm["description"]
            conn.execute(
                f"""INSERT INTO free_benefits
                (id, model_id, provider_id, platform_id, platform_name, provider_type, resource_type, free_type, benefit_subtype,
                 title, summary, quota_amount, quota_unit, quota_text, quota_period, quota_scope, acquisition_method,
                 acquisition_steps, register_url, claim_url, official_docs_url, source_url, requires_registration,
                 requires_real_name, requires_payment_binding, requires_invitation, requires_tasks, login_required,
                 expiration_date, expiry_days, activity_end_at, usage_limit, supported_model_ids, verification_level,
                 verification_status, status, verified_at, created_at, updated_at, source_kind, quality_score,
                 quality_breakdown, evidence_note, risk_note, difficulty, is_featured, sort_order, meta)
                VALUES ({",".join(["?"] * 48)})""",
                (bid, model_id, provider_id, platform_id, platform["name"], platform["provider_type"], item["resource_type"],
                 item["free_type"], item["benefit_subtype"], title, norm["description"], item["quota_amount"], item["quota_unit"],
                 quota_text, norm["quota_period"], "", "", json_dump(steps), norm["claim_url"][:500], norm["claim_url"][:500],
                 norm["evidence_url"][:500], norm["evidence_url"][:500], 1, None, None, 0, 0, None, None, None, None, "",
                 json_dump([model_id] if model_id else []), "C", "pending", "pending", None, now, now, "import",
                 0, "{}", norm["evidence_url"], "来源导入线索，尚未人工核验；请以官方页面为准。", "medium", 0, 200,
                 json_dump({"import_batch": batch_id, "source_name": source_name, "updated_at_claim": norm["updated_at"],
                            "warnings": item["warnings"]})),
            )
            if model_id:
                conn.execute("INSERT OR IGNORE INTO benefit_models (benefit_id, model_id) VALUES (?, ?)", (bid, model_id))
            conn.execute(
                "INSERT INTO claim_guides (id, benefit_id, platform_id, title, steps, conditions, quota_summary, validity, cautions, claim_url, official_url, evidence_url, verified_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                ("guide-" + bid, bid, platform_id, f"{platform['name']} · {title} 领取攻略（待核验）", json_dump(steps),
                 "来源导入，待管理员核验", quota_text, norm["quota_period"], "未经核验，请勿直接作为有效福利使用。",
                 norm["claim_url"][:500], platform["official_url"], norm["evidence_url"][:500], None, now, now),
            )
            conn.execute(
                "INSERT INTO verification_records (benefit_id, level, status, verified_at, evidence_url, note, created_at) VALUES (?,?,?,?,?,?,?)",
                (bid, "C", "pending", None, norm["evidence_url"][:500], f"来源导入批次 {batch_id}；待人工核验", now),
            )
            created.append(bid)
        counts = {"total": preview["counts"]["total"], "created_pending": len(created), "skipped": len(skipped)}
        conn.execute(
            "INSERT INTO import_batches (id, source_name, format, counts, records, created_at) VALUES (?,?,?,?,?,?)",
            (batch_id, source_name, preview["format"], json_dump(counts), json_dump({"created": created, "skipped": skipped,
                                                                                  "preview_items": preview["items"]}), now),
        )
        conn.execute(
            "INSERT INTO admin_logs (action, target_type, target_id, detail, created_at) VALUES (?,?,?,?,?)",
            ("import_commit", "import_batch", batch_id, json_dump({"source_name": source_name, "counts": counts, "admin": admin_key}), now),
        )
        conn.commit()
    return {"batch_id": batch_id, "counts": counts, "created_benefit_ids": created, "skipped": skipped, "format": preview["format"]}
