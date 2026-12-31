from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.main import create_app  # noqa: E402

ADMIN_TOKEN = "test-admin-token"


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Each test gets a freshly seeded SQLite database and an isolated app."""
    monkeypatch.setenv("EGG_DB_PATH", str(tmp_path / "egg_test.sqlite3"))
    monkeypatch.setenv("EGG_ADMIN_TOKEN", ADMIN_TOKEN)
    monkeypatch.setenv("EGG_DOCS_ENABLED", "true")
    monkeypatch.setenv("EGG_LEADERBOARD_AUTO_SYNC", "0")
    with TestClient(create_app()) as test_client:
        yield test_client


@pytest.fixture()
def docs_off_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("EGG_DB_PATH", str(tmp_path / "egg_docs_off.sqlite3"))
    monkeypatch.setenv("EGG_ADMIN_TOKEN", ADMIN_TOKEN)
    monkeypatch.setenv("EGG_DOCS_ENABLED", "false")
    monkeypatch.setenv("EGG_LEADERBOARD_AUTO_SYNC", "0")
    with TestClient(create_app()) as test_client:
        yield test_client


@pytest.fixture()
def admin_headers() -> dict[str, str]:
    return {"X-Admin-Token": ADMIN_TOKEN}
