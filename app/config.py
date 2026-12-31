from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
FRONTEND_DIR = BASE_DIR / "frontend"
DOCS_DIR = BASE_DIR / "docs"


def _load_dotenv() -> None:
    """Load simple KEY=VALUE pairs from an optional project .env file.

    Real environment variables always win, so deployment platforms and tests
    can override the file.  This keeps local setup dependency-free.
    """
    env_file = BASE_DIR / ".env"
    if not env_file.exists():
        return
    try:
        lines = env_file.read_text(encoding="utf-8-sig").splitlines()
    except OSError:
        return
    for raw in lines:
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        if not key or not key.replace("_", "").isalnum():
            continue
        value = value.strip().strip("\"'")
        os.environ.setdefault(key, value)


_load_dotenv()

# ISO date used for labels in the baseline.  Business logic uses real UTC time
# through helper functions so the app keeps working as dates pass.
BASELINE_DATE = "2026-12-17"
BASELINE_VERIFIED_AT = "2026-12-17T00:00:00+08:00"


def db_path() -> Path:
    raw = os.environ.get("EGG_DB_PATH", "").strip()
    return Path(raw) if raw else DATA_DIR / "egg_basket.sqlite3"


def admin_token() -> str:
    # Development fallback only; production should set EGG_ADMIN_TOKEN.
    return os.environ.get("EGG_ADMIN_TOKEN", "egg-admin-demo")


def docs_enabled() -> bool:
    return os.environ.get("EGG_DOCS_ENABLED", "true").lower() not in {"0", "false", "no", "off"}
