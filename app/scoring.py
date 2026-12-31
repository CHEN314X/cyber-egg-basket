"""Transparent information-quality scoring.

The score is a reference for completeness and freshness, not a safety or
service-quality guarantee.  Each dimension maps to stored evidence fields so
the UI can explain every point.
"""
from __future__ import annotations

from datetime import date, datetime
from typing import Any

DIMENSIONS = {
    "source_credibility": 30,
    "quota_completeness": 15,
    "recency": 15,
    "steps_completeness": 15,
    "api_evidence": 15,
    "platform_transparency": 10,
}


def _as_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).date()
    except ValueError:
        try:
            return date.fromisoformat(value[:10])
        except ValueError:
            return None


def _bool(value: Any) -> bool:
    return bool(value)


def compute_quality(benefit: dict[str, Any], platform: dict[str, Any] | None = None, reference_date: date | None = None) -> tuple[int, dict[str, int]]:
    level = (benefit.get("verification_level") or "C").upper()[:1]
    ref = reference_date or date.today()

    source = {"A": 30, "B": 18, "C": 8}.get(level, 8)

    has_quota = bool(benefit.get("quota_amount") is not None or (benefit.get("quota_text") or "").strip())
    quota = 15 if has_quota and (benefit.get("quota_unit") or benefit.get("quota_text")) else (8 if has_quota else 0)
    if benefit.get("resource_type") == "open_source_tool":
        quota = 10  # not applicable; tools do not provide quota

    verified = _as_date(benefit.get("verified_at"))
    if verified is None:
        recency = 0
    else:
        age = max((ref - verified).days, 0)
        recency = 15 if age <= 30 else (10 if age <= 90 else (5 if age <= 180 else 0))

    steps = benefit.get("acquisition_steps") or []
    if isinstance(steps, str):
        import json

        try:
            steps = json.loads(steps)
        except ValueError:
            steps = []
    steps_score = 15 if len(steps) >= 3 else (8 if len(steps) >= 1 else 0)

    has_evidence = bool(benefit.get("official_docs_url") or benefit.get("source_url"))
    if benefit.get("resource_type") == "free_api":
        api_evidence = 15 if has_evidence else 0
    elif benefit.get("resource_type") == "free_trial":
        api_evidence = 8 if has_evidence else 0
    elif benefit.get("resource_type") == "open_source_tool":
        api_evidence = 10 if has_evidence else 0
    else:
        api_evidence = 6 if has_evidence else 0

    ptype = (platform or {}).get("provider_type") or benefit.get("provider_type") or "pending_review"
    platform_score = {
        "vendor_official": 10,
        "third_party": 7,
        "community": 6,
        "open_source_tool": 8,
        "pending_review": 3,
    }.get(ptype, 3)
    if not (platform or {}).get("official_url") and not benefit.get("platform_name"):
        platform_score = 0

    breakdown = {
        "source_credibility": source,
        "quota_completeness": quota,
        "recency": recency,
        "steps_completeness": steps_score,
        "api_evidence": api_evidence,
        "platform_transparency": platform_score,
    }
    total = max(0, min(100, sum(breakdown.values())))
    return total, breakdown


def quality_label(score: int) -> str:
    if score >= 85:
        return "信息较完整"
    if score >= 65:
        return "信息中等"
    if score >= 45:
        return "信息有限"
    return "需进一步核验"
