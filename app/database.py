from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable, Iterator

from .config import BASELINE_DATE, db_path

SCHEMA = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS providers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_en TEXT DEFAULT '',
    country TEXT DEFAULT 'CN',
    official_url TEXT DEFAULT '',
    description TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS models (
    id TEXT PRIMARY KEY,
    provider_id TEXT,
    name TEXT NOT NULL,
    name_en TEXT DEFAULT '',
    description TEXT DEFAULT '',
    capabilities TEXT DEFAULT '[]',
    official_url TEXT DEFAULT '',
    tags TEXT DEFAULT '[]',
    is_domestic INTEGER DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(provider_id) REFERENCES providers(id)
);

CREATE TABLE IF NOT EXISTS platforms (
    id TEXT PRIMARY KEY,
    provider_id TEXT,
    name TEXT NOT NULL,
    name_en TEXT DEFAULT '',
    provider_type TEXT NOT NULL DEFAULT 'pending_review',
    category TEXT DEFAULT '',
    description TEXT DEFAULT '',
    official_url TEXT DEFAULT '',
    register_url TEXT DEFAULT '',
    claim_url TEXT DEFAULT '',
    api_base_url TEXT DEFAULT '',
    docs_url TEXT DEFAULT '',
    transparency_note TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(provider_id) REFERENCES providers(id)
);

CREATE TABLE IF NOT EXISTS free_benefits (
    id TEXT PRIMARY KEY,
    model_id TEXT,
    provider_id TEXT,
    platform_id TEXT NOT NULL,
    platform_name TEXT NOT NULL,
    provider_type TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    free_type TEXT NOT NULL,
    benefit_subtype TEXT DEFAULT '',
    title TEXT NOT NULL,
    summary TEXT DEFAULT '',
    quota_amount REAL,
    quota_unit TEXT DEFAULT '',
    quota_text TEXT DEFAULT '',
    quota_period TEXT DEFAULT '',
    quota_scope TEXT DEFAULT '',
    acquisition_method TEXT DEFAULT '',
    acquisition_steps TEXT DEFAULT '[]',
    register_url TEXT DEFAULT '',
    claim_url TEXT DEFAULT '',
    official_docs_url TEXT DEFAULT '',
    source_url TEXT DEFAULT '',
    requires_registration INTEGER DEFAULT 0,
    requires_real_name INTEGER DEFAULT 0,
    requires_payment_binding INTEGER DEFAULT 0,
    requires_invitation INTEGER DEFAULT 0,
    requires_tasks INTEGER DEFAULT 0,
    login_required INTEGER,
    expiration_date TEXT,
    expiry_days INTEGER,
    activity_end_at TEXT,
    usage_limit TEXT DEFAULT '',
    supported_model_ids TEXT DEFAULT '[]',
    verification_level TEXT DEFAULT 'C',
    verification_status TEXT DEFAULT 'pending',
    status TEXT DEFAULT 'pending',
    verified_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    source_kind TEXT DEFAULT 'excel_baseline',
    quality_score INTEGER DEFAULT 0,
    quality_breakdown TEXT DEFAULT '{}',
    evidence_note TEXT DEFAULT '',
    risk_note TEXT DEFAULT '',
    difficulty TEXT DEFAULT 'medium',
    is_featured INTEGER DEFAULT 0,
    sort_order INTEGER DEFAULT 100,
    meta TEXT DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS benefit_models (
    benefit_id TEXT NOT NULL,
    model_id TEXT NOT NULL,
    PRIMARY KEY (benefit_id, model_id),
    FOREIGN KEY (benefit_id) REFERENCES free_benefits(id) ON DELETE CASCADE,
    FOREIGN KEY (model_id) REFERENCES models(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS claim_guides (
    id TEXT PRIMARY KEY,
    benefit_id TEXT NOT NULL UNIQUE,
    platform_id TEXT NOT NULL,
    title TEXT NOT NULL,
    steps TEXT DEFAULT '[]',
    conditions TEXT DEFAULT '',
    quota_summary TEXT DEFAULT '',
    validity TEXT DEFAULT '',
    cautions TEXT DEFAULT '',
    claim_url TEXT DEFAULT '',
    official_url TEXT DEFAULT '',
    evidence_url TEXT DEFAULT '',
    verified_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activities (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    platform_id TEXT,
    benefit_id TEXT,
    activity_type TEXT DEFAULT 'limited_time',
    starts_at TEXT,
    ends_at TEXT,
    description TEXT DEFAULT '',
    claim_url TEXT DEFAULT '',
    source_url TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS verification_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    benefit_id TEXT NOT NULL,
    level TEXT DEFAULT 'C',
    status TEXT DEFAULT 'pending',
    verified_at TEXT,
    evidence_url TEXT DEFAULT '',
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (benefit_id) REFERENCES free_benefits(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS change_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    benefit_id TEXT,
    platform_id TEXT,
    change_type TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT DEFAULT '',
    old_value TEXT DEFAULT '',
    new_value TEXT DEFAULT '',
    source_url TEXT DEFAULT '',
    source_kind TEXT DEFAULT 'baseline',
    occurred_at TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY,
    model_id TEXT DEFAULT '',
    model_name TEXT DEFAULT '',
    platform_name TEXT DEFAULT '',
    claim_url TEXT DEFAULT '',
    description TEXT DEFAULT '',
    evidence_url TEXT DEFAULT '',
    steps TEXT DEFAULT '',
    submitter_note TEXT DEFAULT '',
    status TEXT DEFAULT 'pending',
    review_note TEXT DEFAULT '',
    created_benefit_id TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    reviewed_at TEXT
);

CREATE TABLE IF NOT EXISTS admin_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL,
    target_type TEXT DEFAULT '',
    target_id TEXT DEFAULT '',
    detail TEXT DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS import_batches (
    id TEXT PRIMARY KEY,
    source_name TEXT DEFAULT '',
    format TEXT DEFAULT '',
    counts TEXT DEFAULT '{}',
    records TEXT DEFAULT '[]',
    created_at TEXT NOT NULL
);

-- Local-first tool tables.  The browser uses localStorage; these tables exist
-- so the data model matches the documented PostgreSQL-ready boundary.
CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_key TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    category TEXT DEFAULT '未分类',
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    UNIQUE(owner_key, target_type, target_id)
);

CREATE TABLE IF NOT EXISTS user_quota_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_key TEXT NOT NULL,
    model_id TEXT DEFAULT '',
    platform_name TEXT DEFAULT '',
    quota_amount REAL,
    quota_unit TEXT DEFAULT '',
    remaining_amount REAL,
    claimed_at TEXT DEFAULT '',
    expires_at TEXT,
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS task_lists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_key TEXT NOT NULL,
    benefit_id TEXT NOT NULL,
    status TEXT DEFAULT 'todo',
    steps TEXT DEFAULT '[]',
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- Model-family technical profiles.  A family is stored in ``models`` and a
-- concrete representative version is stored here; parameters, context and
-- training facts must never be treated as interchangeable across versions.
CREATE TABLE IF NOT EXISTS model_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id TEXT NOT NULL,
    version_label TEXT NOT NULL,
    architecture TEXT DEFAULT '',
    total_params TEXT DEFAULT '',
    active_params TEXT DEFAULT '',
    modalities TEXT DEFAULT '',
    context_window TEXT DEFAULT '',
    license TEXT DEFAULT '',
    open_source_status TEXT DEFAULT '',
    deployment_requirement TEXT DEFAULT '',
    reasoning_control TEXT DEFAULT '',
    positioning TEXT DEFAULT '',
    bottom_line TEXT DEFAULT '',
    verification_status TEXT NOT NULL DEFAULT 'draft',
    review_note TEXT DEFAULT '',
    verified_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(model_id, version_label),
    FOREIGN KEY(model_id) REFERENCES models(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS model_training_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id INTEGER NOT NULL UNIQUE,
    data_summary TEXT DEFAULT '',
    pretraining TEXT DEFAULT '',
    post_training TEXT DEFAULT '',
    optimization TEXT DEFAULT '',
    disclosure TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(profile_id) REFERENCES model_profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS model_assessments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id INTEGER NOT NULL,
    category TEXT NOT NULL,
    content TEXT NOT NULL,
    basis TEXT DEFAULT '',
    display_order INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY(profile_id) REFERENCES model_profiles(id) ON DELETE CASCADE,
    UNIQUE(profile_id, category, content)
);

CREATE TABLE IF NOT EXISTS model_profile_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    source_type TEXT DEFAULT 'official',
    published_at TEXT,
    verified_at TEXT,
    note TEXT DEFAULT '',
    display_order INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY(profile_id) REFERENCES model_profiles(id) ON DELETE CASCADE,
    UNIQUE(profile_id, url)
);

-- Independent global leaderboard snapshots.  A snapshot is validated before it
-- becomes current; a failed sync leaves the previous successful snapshot in
-- place and records the failure in leaderboard_sync_logs.
CREATE TABLE IF NOT EXISTS leaderboard_sources (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    homepage TEXT DEFAULT '',
    embed_url TEXT DEFAULT '',
    description TEXT DEFAULT '',
    enabled INTEGER DEFAULT 1,
    adapter TEXT DEFAULT 'artificial_analysis',
    sort_order INTEGER DEFAULT 100,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    source_updated_at TEXT,
    method_version TEXT DEFAULT '',
    entry_count INTEGER NOT NULL DEFAULT 0,
    is_current INTEGER NOT NULL DEFAULT 0,
    raw_file TEXT DEFAULT '',
    raw_rows TEXT DEFAULT '[]',
    dropped TEXT DEFAULT '[]',
    created_at TEXT NOT NULL,
    FOREIGN KEY(source_id) REFERENCES leaderboard_sources(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS leaderboard_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    snapshot_id INTEGER NOT NULL,
    rank INTEGER NOT NULL,
    model_name TEXT NOT NULL,
    developer TEXT DEFAULT '',
    score REAL,
    score_unit TEXT DEFAULT '',
    summary TEXT DEFAULT '',
    source_url TEXT DEFAULT '',
    metric_json TEXT DEFAULT '{}',
    rank_change INTEGER,
    change_label TEXT DEFAULT 'first',
    created_at TEXT NOT NULL,
    UNIQUE(snapshot_id, rank),
    FOREIGN KEY(snapshot_id) REFERENCES leaderboard_snapshots(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS leaderboard_sync_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id TEXT NOT NULL,
    action TEXT NOT NULL DEFAULT 'manual',
    status TEXT NOT NULL,
    message TEXT DEFAULT '',
    entry_count INTEGER DEFAULT 0,
    snapshot_id INTEGER,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_benefits_platform ON free_benefits(platform_id);
CREATE INDEX IF NOT EXISTS idx_benefits_model ON free_benefits(model_id);
CREATE INDEX IF NOT EXISTS idx_benefits_status ON free_benefits(status);
CREATE INDEX IF NOT EXISTS idx_benefits_resource ON free_benefits(resource_type);
CREATE INDEX IF NOT EXISTS idx_benefit_models_model ON benefit_models(model_id);
CREATE INDEX IF NOT EXISTS idx_change_occurred ON change_logs(occurred_at);
CREATE INDEX IF NOT EXISTS idx_activities_ends ON activities(ends_at);
CREATE INDEX IF NOT EXISTS idx_model_profiles_model ON model_profiles(model_id);
CREATE INDEX IF NOT EXISTS idx_model_profiles_status ON model_profiles(verification_status);
CREATE INDEX IF NOT EXISTS idx_leaderboard_snapshots_source ON leaderboard_snapshots(source_id, is_current);
CREATE INDEX IF NOT EXISTS idx_leaderboard_entries_snapshot ON leaderboard_entries(snapshot_id, rank);
"""


def now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def today() -> str:
    return datetime.now().astimezone().date().isoformat()


def connect(path: str | Path | None = None) -> sqlite3.Connection:
    target = Path(path) if path else db_path()
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target), timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def transaction() -> Iterator[sqlite3.Connection]:
    conn = connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(path: str | Path | None = None) -> None:
    conn = sqlite3.connect(str(path or db_path()))
    try:
        conn.executescript(SCHEMA)
        conn.commit()
    finally:
        conn.close()


def reset_db(path: str | Path | None = None) -> None:
    target = Path(path) if path else db_path()
    if target.exists():
        target.unlink()
    init_db(target)


def dict_rows(rows: Iterable[sqlite3.Row]) -> list[dict[str, Any]]:
    return [dict(row) for row in rows]


def fetch_all(sql: str, params: Iterable[Any] = ()) -> list[dict[str, Any]]:
    with connect() as conn:
        return [dict(r) for r in conn.execute(sql, tuple(params)).fetchall()]


def fetch_one(sql: str, params: Iterable[Any] = ()) -> dict[str, Any] | None:
    with connect() as conn:
        row = conn.execute(sql, tuple(params)).fetchone()
        return dict(row) if row else None


def execute(sql: str, params: Iterable[Any] = ()) -> int:
    with transaction() as conn:
        cur = conn.execute(sql, tuple(params))
        return int(cur.lastrowid or 0)


def execute_many(sql: str, seq: Iterable[Iterable[Any]]) -> None:
    with transaction() as conn:
        conn.executemany(sql, [tuple(x) for x in seq])


def json_load(value: Any, default: Any) -> Any:
    if value is None or value == "":
        return default
    if isinstance(value, (list, dict)):
        return value
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return default


def json_dump(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def baseline_date() -> str:
    return os.environ.get("EGG_BASELINE_DATE", BASELINE_DATE)
