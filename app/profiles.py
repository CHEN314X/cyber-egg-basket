"""Technical profiles: seed, read, compare and admin review workflows."""
from __future__ import annotations

import sqlite3
from typing import Any

from .database import connect, fetch_all, fetch_one, json_dump, now_iso
from .profile_data import PROFILES

STATUS_LABELS = {
    "draft": "草稿",
    "pending": "待审核",
    "published": "已发布",
    "rejected": "已驳回",
}

ASSESSMENT_KEYS = ("strengths", "weaknesses", "use_cases", "avoid_scenarios")
ASSESSMENT_LABELS = {
    "strengths": "显著优点",
    "weaknesses": "显著缺点",
    "use_cases": "适用场景",
    "avoid_scenarios": "不适用场景",
}

PROFILE_FIELDS = (
    "version_label", "architecture", "total_params", "active_params", "modalities",
    "context_window", "license", "open_source_status", "deployment_requirement",
    "reasoning_control", "positioning", "bottom_line",
)
TRAINING_FIELDS = ("data_summary", "pretraining", "post_training", "optimization", "disclosure")

DIMENSIONS = [
    {"key": "version_label", "label": "代表版本"},
    {"key": "provider_name", "label": "厂商"},
    {"key": "architecture", "label": "架构"},
    {"key": "params", "label": "总参数 / 激活参数"},
    {"key": "modalities", "label": "模态"},
    {"key": "context_window", "label": "上下文"},
    {"key": "license", "label": "许可证"},
    {"key": "training_summary", "label": "训练数据"},
    {"key": "training.disclosure", "label": "训练透明度"},
    {"key": "open_source_status", "label": "开放程度"},
    {"key": "deployment_requirement", "label": "部署门槛"},
    {"key": "reasoning_control", "label": "推理控制"},
    {"key": "assessments.use_cases", "label": "适用场景"},
    {"key": "assessments.strengths", "label": "显著优点"},
    {"key": "assessments.weaknesses", "label": "显著缺点"},
    {"key": "assessments.avoid_scenarios", "label": "不适用场景"},
]


def _hydrate(row: dict[str, Any]) -> dict[str, Any]:
    profile_id = row["id"]
    training = fetch_one("SELECT * FROM model_training_profiles WHERE profile_id = ?", (profile_id,)) or {}
    rows = fetch_all(
        "SELECT category, content, basis FROM model_assessments WHERE profile_id = ? ORDER BY category, display_order, id",
        (profile_id,),
    )
    assessments: dict[str, list[str]] = {key: [] for key in ASSESSMENT_KEYS}
    for item in rows:
        if item["category"] in assessments:
            assessments[item["category"]].append(item["content"])
    sources = fetch_all(
        "SELECT id, title, url, source_type, published_at, verified_at, note FROM model_profile_sources WHERE profile_id = ? ORDER BY display_order, id",
        (profile_id,),
    )
    row["status_label"] = STATUS_LABELS.get(row["verification_status"], row["verification_status"])
    row["training"] = {key: training.get(key, "") for key in TRAINING_FIELDS}
    row["assessments"] = assessments
    row["sources"] = sources
    return row


def list_profiles(*, include_unpublished: bool = False, status: str = "", model_id: str = "") -> list[dict[str, Any]]:
    sql = (
        "SELECT p.*, m.name AS model_name, m.name_en AS model_name_en, m.provider_id AS provider_id, "
        "pr.name AS provider_name, pr.official_url AS provider_official_url "
        "FROM model_profiles p JOIN models m ON m.id = p.model_id "
        "LEFT JOIN providers pr ON pr.id = m.provider_id"
    )
    clauses: list[str] = []
    params: list[Any] = []
    if not include_unpublished:
        clauses.append("p.verification_status = 'published'")
    elif status and status != "all":
        clauses.append("p.verification_status = ?")
        params.append(status)
    if model_id:
        clauses.append("p.model_id = ?")
        params.append(model_id)
    if clauses:
        sql += " WHERE " + " AND ".join(clauses)
    sql += " ORDER BY m.name, p.updated_at DESC, p.id"
    return [_hydrate(row) for row in fetch_all(sql, params)]


def profile_detail(profile_id: int, *, include_unpublished: bool = False) -> dict[str, Any] | None:
    row = fetch_one(
        "SELECT p.*, m.name AS model_name, m.name_en AS model_name_en, m.provider_id AS provider_id, "
        "pr.name AS provider_name, pr.official_url AS provider_official_url "
        "FROM model_profiles p JOIN models m ON m.id = p.model_id "
        "LEFT JOIN providers pr ON pr.id = m.provider_id WHERE p.id = ?",
        (profile_id,),
    )
    if not row:
        return None
    if not include_unpublished and row["verification_status"] != "published":
        return None
    return _hydrate(row)


def public_profiles_for_model(model_id: str) -> list[dict[str, Any]]:
    return list_profiles(include_unpublished=False, model_id=model_id)


def compare_profiles(profile_ids: list[int]) -> dict[str, Any]:
    if len(profile_ids) < 2:
        raise ValueError("请选择至少 2 个模型档案进行对比。")
    if len(profile_ids) > 6:
        raise ValueError("一次最多对比 6 个模型档案。")
    if len(set(profile_ids)) != len(profile_ids):
        raise ValueError("对比列表中不能有重复的档案。")
    placeholders = ",".join("?" for _ in profile_ids)
    rows = fetch_all(
        "SELECT p.*, m.name AS model_name, m.name_en AS model_name_en, m.provider_id AS provider_id, "
        "pr.name AS provider_name, pr.official_url AS provider_official_url "
        "FROM model_profiles p JOIN models m ON m.id = p.model_id "
        "LEFT JOIN providers pr ON pr.id = m.provider_id "
        f"WHERE p.id IN ({placeholders}) AND p.verification_status = 'published'",
        profile_ids,
    )
    by_id = {int(row["id"]): _hydrate(row) for row in rows}
    if len(by_id) != len(profile_ids):
        raise ValueError("所选档案中有不存在或尚未发布的条目。")
    items = [by_id[pid] for pid in profile_ids]
    models_seen = {item["model_id"] for item in items}
    if len(models_seen) != len(items):
        raise ValueError("每个模型家族在同一组对比中只能选择一个版本。")
    for item in items:
        item["params"] = f"{item.get('total_params') or '官方未披露'} / {item.get('active_params') or '官方未披露'}"
        item["training_summary"] = (item.get("training") or {}).get("data_summary") or "官方未披露"
    return {
        "dimensions": DIMENSIONS,
        "items": items,
        "count": len(items),
        "note": "所有技术描述均绑定档案资料来源；不同来源的分数不可直接合并，未披露信息保持为空或标注“官方未披露”。",
    }


def _seed_sources(sources: list[Any]) -> list[dict[str, Any]]:
    normalized = []
    for source in sources:
        if isinstance(source, dict):
            normalized.append(source)
        else:
            title, url, source_type = source
            normalized.append({"title": title, "url": url, "source_type": source_type})
    return normalized


def ensure_profile_seed(path: str | None = None) -> int:
    """Insert seed profiles only when the profile tables are still empty."""
    conn = connect(path)
    try:
        if conn.execute("SELECT COUNT(*) FROM model_profiles").fetchone()[0] > 0:
            return 0
        created = 0
        for item in PROFILES:
            profile = item["profile"]
            now = item["profile"].get("verified_at") or now_iso()
            cols = ["model_id", "version_label", "architecture", "total_params", "active_params", "modalities",
                    "context_window", "license", "open_source_status", "deployment_requirement",
                    "reasoning_control", "positioning", "bottom_line", "verification_status", "review_note",
                    "verified_at", "created_at", "updated_at"]
            vals = [item["model_id"], profile.get("version_label", ""), profile.get("architecture", ""),
                    profile.get("total_params", ""), profile.get("active_params", ""), profile.get("modalities", ""),
                    profile.get("context_window", ""), profile.get("license", ""),
                    profile.get("open_source_status", ""), profile.get("deployment_requirement", ""),
                    profile.get("reasoning_control", ""), profile.get("positioning", ""),
                    profile.get("bottom_line", ""), profile.get("verification_status", "draft"),
                    profile.get("review_note", ""), profile.get("verified_at"), now, now]
            cur = conn.execute(f"INSERT INTO model_profiles ({','.join(cols)}) VALUES ({','.join('?' for _ in cols)})", vals)
            profile_id = int(cur.lastrowid)
            training = item["training"]
            tcols = ["profile_id", "data_summary", "pretraining", "post_training", "optimization", "disclosure",
                     "created_at", "updated_at"]
            conn.execute(
                f"INSERT INTO model_training_profiles ({','.join(tcols)}) VALUES ({','.join('?' for _ in tcols)})",
                [profile_id, training.get("data_summary", ""), training.get("pretraining", ""),
                 training.get("post_training", ""), training.get("optimization", ""),
                 training.get("disclosure", ""), now, now],
            )
            for category, contents in item["assessments"].items():
                for order, content in enumerate(contents):
                    conn.execute(
                        "INSERT INTO model_assessments (profile_id, category, content, display_order, created_at) VALUES (?,?,?,?,?)",
                        (profile_id, category, content, order, now),
                    )
            for order, source in enumerate(_seed_sources(item["sources"])):
                conn.execute(
                    "INSERT INTO model_profile_sources (profile_id, title, url, source_type, published_at, verified_at, note, display_order, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
                    (profile_id, source.get("title", ""), source.get("url", ""), source.get("source_type", "official"),
                     source.get("published_at"), source.get("verified_at") or profile.get("verified_at"),
                     source.get("note", ""), order, now),
                )
            created += 1
        conn.commit()
        return created
    finally:
        conn.close()


def _validate_source(source: dict[str, Any]) -> None:
    if not source.get("title", "").strip() or not source.get("url", "").strip():
        raise ValueError("每条来源都必须填写标题和网址。")
    if not str(source.get("url", "")).startswith(("http://", "https://")):
        raise ValueError("来源网址必须以 http:// 或 https:// 开头。")


def _replace_assessments(conn, profile_id: int, assessments: dict[str, Any], now: str) -> None:
    conn.execute("DELETE FROM model_assessments WHERE profile_id = ?", (profile_id,))
    for category in ASSESSMENT_KEYS:
        for order, content in enumerate(assessments.get(category) or []):
            content = str(content).strip()
            if not content:
                continue
            conn.execute(
                "INSERT INTO model_assessments (profile_id, category, content, display_order, created_at) VALUES (?,?,?,?,?)",
                (profile_id, category, content, order, now),
            )


def _replace_sources(conn, profile_id: int, sources: list[dict[str, Any]], now: str) -> None:
    cleaned = []
    for source in sources:
        source = {**source}
        _validate_source(source)
        if source not in cleaned:
            cleaned.append(source)
    conn.execute("DELETE FROM model_profile_sources WHERE profile_id = ?", (profile_id,))
    for order, source in enumerate(cleaned):
        conn.execute(
            "INSERT INTO model_profile_sources (profile_id, title, url, source_type, published_at, verified_at, note, display_order, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
            (profile_id, source.get("title", "").strip(), source.get("url", "").strip(),
             source.get("source_type", "official"), (source.get("published_at") or "").strip() or None,
             (source.get("verified_at") or "").strip() or None, (source.get("note") or "").strip(), order, now),
        )


def _write_training(conn, profile_id: int, training: dict[str, Any], now: str) -> None:
    existing = conn.execute("SELECT id FROM model_training_profiles WHERE profile_id = ?", (profile_id,)).fetchone()
    values = [str(training.get(key) or "") for key in TRAINING_FIELDS]
    if existing:
        conn.execute(
            "UPDATE model_training_profiles SET data_summary = ?, pretraining = ?, post_training = ?, optimization = ?, disclosure = ?, updated_at = ? WHERE profile_id = ?",
            (*values, now, profile_id),
        )
    else:
        conn.execute(
            "INSERT INTO model_training_profiles (profile_id, data_summary, pretraining, post_training, optimization, disclosure, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
            (profile_id, *values, now, now),
        )


def _log(conn, action: str, target_id: int, detail: dict[str, Any], now: str) -> None:
    conn.execute(
        "INSERT INTO admin_logs (action, target_type, target_id, detail, created_at) VALUES (?,?,?,?,?)",
        (action, "profile", str(target_id), json_dump(detail), now),
    )


def create_profile(data: dict[str, Any], admin_key: str = "admin") -> dict[str, Any]:
    model_id = (data.get("model_id") or "").strip()
    version_label = (data.get("version_label") or "").strip()
    if not model_id or not version_label:
        raise ValueError("新增档案必须填写模型家族和代表版本。")
    now = now_iso()
    try:
        with connect() as conn:
            if not conn.execute("SELECT id FROM models WHERE id = ?", (model_id,)).fetchone():
                raise ValueError("模型家族不存在，请先在模型库中选择。")
            cols = ["model_id", *PROFILE_FIELDS, "verification_status", "review_note", "created_at", "updated_at"]
            vals = [model_id, *[str(data.get(field) or "") for field in PROFILE_FIELDS], "draft",
                    str(data.get("review_note") or ""), now, now]
            try:
                cur = conn.execute(
                    f"INSERT INTO model_profiles ({','.join(cols)}) VALUES ({','.join('?' for _ in cols)})", vals
                )
            except sqlite3.IntegrityError as exc:
                raise ValueError("该模型家族已存在相同代表版本的档案，请改为编辑已有条目。") from exc
            profile_id = int(cur.lastrowid)
            if data.get("training") is not None:
                _write_training(conn, profile_id, data["training"], now)
            if data.get("assessments") is not None:
                _replace_assessments(conn, profile_id, data["assessments"], now)
            if data.get("sources") is not None:
                _replace_sources(conn, profile_id, data["sources"], now)
            _log(conn, "profile_create", profile_id, {"model_id": model_id, "version_label": version_label}, now)
            conn.commit()
    except sqlite3.IntegrityError as exc:
        raise ValueError("档案数据冲突，请检查版本或来源是否重复。") from exc
    return profile_detail(profile_id, include_unpublished=True)  # type: ignore[return-value]


def update_profile(profile_id: int, data: dict[str, Any], admin_key: str = "admin") -> dict[str, Any]:
    row = fetch_one("SELECT * FROM model_profiles WHERE id = ?", (profile_id,))
    if not row:
        raise LookupError("未找到该模型档案。")
    now = now_iso()
    new_status = row["verification_status"]
    if new_status == "published":
        new_status = "pending"
    elif new_status == "rejected":
        new_status = "draft"
    allowed_fields = [field for field in PROFILE_FIELDS if field in data and data.get(field) is not None]
    model_id = (data.get("model_id") or row["model_id"]).strip()
    version_label = (data.get("version_label") or row["version_label"]).strip()
    if not model_id or not version_label:
        raise ValueError("模型家族和代表版本不能为空。")
    try:
        with connect() as conn:
            if not conn.execute("SELECT id FROM models WHERE id = ?", (model_id,)).fetchone():
                raise ValueError("模型家族不存在。")
            assignments = ["model_id = ?", "version_label = ?", "verification_status = ?", "verified_at = ?", "updated_at = ?"]
            values: list[Any] = [model_id, version_label, new_status, None if new_status != "published" else row["verified_at"], now]
            for field in allowed_fields:
                if field in ("version_label",):
                    continue
                assignments.append(f"{field} = ?")
                values.append(str(data[field]))
            if "review_note" in data and data["review_note"] is not None:
                assignments.append("review_note = ?")
                values.append(str(data["review_note"]))
            values.append(profile_id)
            try:
                conn.execute(f"UPDATE model_profiles SET {', '.join(assignments)} WHERE id = ?", values)
            except sqlite3.IntegrityError as exc:
                raise ValueError("修改后的模型家族与代表版本组合已存在。") from exc
            if data.get("training") is not None:
                _write_training(conn, profile_id, data["training"], now)
            if data.get("assessments") is not None:
                _replace_assessments(conn, profile_id, data["assessments"], now)
            if data.get("sources") is not None:
                _replace_sources(conn, profile_id, data["sources"], now)
            _log(conn, "profile_update", profile_id, {"status_after": new_status}, now)
            conn.commit()
    except sqlite3.IntegrityError as exc:
        raise ValueError("档案数据冲突，请检查版本或来源是否重复。") from exc
    return profile_detail(profile_id, include_unpublished=True)  # type: ignore[return-value]


def publish_missing(profile_id: int) -> list[str]:
    row = profile_detail(profile_id, include_unpublished=True)
    if not row:
        return ["档案"]
    labels = {
        "version_label": "代表版本", "architecture": "架构", "total_params": "总参数",
        "active_params": "激活参数", "modalities": "模态", "context_window": "上下文",
        "license": "许可", "open_source_status": "开放程度", "deployment_requirement": "部署门槛",
        "reasoning_control": "推理控制", "positioning": "适用场景（定位）", "bottom_line": "一句话结论",
    }
    missing = [label for key, label in labels.items() if not str(row.get(key) or "").strip()]
    for key in TRAINING_FIELDS:
        if not str((row.get("training") or {}).get(key) or "").strip():
            missing.append(f"训练档案/{key}")
    for category in ASSESSMENT_KEYS:
        if not row["assessments"].get(category):
            missing.append(ASSESSMENT_LABELS[category])
    if not row.get("sources"):
        missing.append("资料来源")
    return missing


def change_profile_status(profile_id: int, action: str, note: str = "") -> dict[str, Any]:
    row = fetch_one("SELECT * FROM model_profiles WHERE id = ?", (profile_id,))
    if not row:
        raise LookupError("未找到该模型档案。")
    current = row["verification_status"]
    now = now_iso()
    if action == "submit":
        if current == "published":
            raise ValueError("已发布档案不能直接重新提交；请先退回草稿。")
        new_status = "pending"
    elif action == "approve":
        if current != "pending":
            raise ValueError("只有待审核档案可以批准发布。")
        missing = publish_missing(profile_id)
        if missing:
            raise ValueError("发布前仍需补全：" + "、".join(missing))
        new_status = "published"
    elif action == "reject":
        if current != "pending":
            raise ValueError("只有待审核档案可以驳回。")
        new_status = "rejected"
    elif action == "draft":
        new_status = "draft"
    else:
        raise ValueError("不支持的档案状态操作。")
    with connect() as conn:
        if new_status == "published":
            conn.execute(
                "UPDATE model_profiles SET verification_status = ?, verified_at = ?, review_note = CASE WHEN ? != '' THEN ? ELSE review_note END, updated_at = ? WHERE id = ?",
                (new_status, now, note.strip(), note.strip(), now, profile_id),
            )
        else:
            conn.execute(
                "UPDATE model_profiles SET verification_status = ?, verified_at = NULL, review_note = CASE WHEN ? != '' THEN ? ELSE review_note END, updated_at = ? WHERE id = ?",
                (new_status, note.strip(), note.strip(), now, profile_id),
            )
        _log(conn, f"profile_{action}", profile_id, {"from": current, "to": new_status, "note": note}, now)
        conn.commit()
    return profile_detail(profile_id, include_unpublished=True)  # type: ignore[return-value]
