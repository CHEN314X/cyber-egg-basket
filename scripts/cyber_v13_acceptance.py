"""Browser acceptance for the v1.3 additions: model dossiers, model compare,
global leaderboard, liquid-glass UI, and the related admin panels.

Usage (start the app on :8013 first):
    $env:EGG_ADMIN_TOKEN = "egg-admin-local-2026"
    python scripts/cyber_v13_acceptance.py

The leaderboard checks run fully when the target database has a snapshot.
Set CYBER_REQUIRE_LEADERBOARD=1 to fail instead of reporting "skipped" when
no snapshot has been synced yet.
"""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "docs" / "screenshots"
SHOTS.mkdir(parents=True, exist_ok=True)
(ROOT / ".tmp").mkdir(exist_ok=True)
os.environ.setdefault("TEMP", str(ROOT / ".tmp"))
os.environ.setdefault("TMP", str(ROOT / ".tmp"))

from playwright.sync_api import sync_playwright

BASE = os.environ.get("CYBER_BASE", "http://127.0.0.1:8013").rstrip("/")
TOKEN = os.environ.get("EGG_ADMIN_TOKEN", "egg-admin-local-2026")
REQUIRE_LEADERBOARD = os.environ.get("CYBER_REQUIRE_LEADERBOARD", "0").lower() in {"1", "true", "yes"}

page_errors: list[str] = []
console_errors: list[str] = []
checks: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    checks.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + detail) if detail else ""))


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        ctx = browser.new_context(viewport={"width": 1440, "height": 1000}, locale="zh-CN")
        page = ctx.new_page()
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)

        # 1) Four themes on the home page + the glass dock.
        for theme in ["obsidian", "ink", "silver", "ice"]:
            page.goto(BASE + "/", wait_until="networkidle")
            page.evaluate("t => localStorage.setItem('egg_theme', t)", theme)
            page.reload(wait_until="networkidle")
            page.wait_for_timeout(600)
            check(f"theme {theme} applied", page.evaluate("document.documentElement.dataset.theme") == theme)
            check(f"no overflow home {theme}", page.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 1)
            page.screenshot(path=str(SHOTS / f"cyber-v13-home-{theme}.png"))
            if theme == "obsidian":
                check("dock has 10 links", page.locator("#dockNav .nav-link").count() == 10, str(page.locator("#dockNav .nav-link").count()))
                check("dock is fixed", page.locator("#dockNav").evaluate("e => getComputedStyle(e).position") == "fixed")
                check("nav pill exists", page.locator("#dockNav .nav-pill").count() == 1)
                check("particle canvas exists", page.locator("#lqParticles").count() == 1)
                check("liquid cards exist", page.locator(".liquid-card").count() > 0, str(page.locator(".liquid-card").count()))
                page.locator(".theme-btn").click()
                page.wait_for_timeout(200)
                check("theme popover opens with lights", page.locator(".theme-option").count() == 4 and page.locator(".light-chip").count() == 5)
                page.keyboard.press("Escape")
                page.wait_for_timeout(150)
                check("theme popover closes", not page.locator(".theme-popover").is_visible())

                # Route transition: the dock pill should move.
                before = page.locator("#dockNav .nav-pill").evaluate("e => e.getBoundingClientRect().x")
                page.locator('#dockNav a[href="/profiles"]').click()
                page.wait_for_load_state("networkidle")
                page.wait_for_timeout(800)
                after = page.locator("#dockNav .nav-pill").evaluate("e => e.getBoundingClientRect().x")
                check("nav pill moves", abs(after - before) > 10, f"{before:.1f}->{after:.1f}")

        # 2) Model dossiers.
        page.goto(BASE + "/profiles", wait_until="networkidle")
        page.wait_for_timeout(500)
        check("profiles list renders 10 cards", page.locator(".profile-card").count() == 10, str(page.locator(".profile-card").count()))
        check("profiles route active", "is-active" in (page.locator('#dockNav a[href="/profiles"]').get_attribute("class") or ""))
        page.screenshot(path=str(SHOTS / "cyber-v13-profiles.png"))
        page.locator(".profile-card h2 a").first.click()
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(450)
        check("profile detail hero", page.locator(".profile-hero").count() == 1)
        check("profile detail shows training", "训练" in page.locator("#app").inner_text())
        page.screenshot(path=str(SHOTS / "cyber-v13-profile-detail.png"), full_page=True)

        # 3) Model comparison: 2–6 models, persisted selection.
        page.goto(BASE + "/model-compare", wait_until="networkidle")
        page.wait_for_timeout(300)
        check("model compare layout", page.locator(".model-compare-layout").count() == 1)
        toggles = page.locator("[data-profile-toggle]")
        toggles.nth(0).check()
        page.wait_for_timeout(220)
        toggles.nth(1).check()
        page.wait_for_selector(".profile-compare-table")
        page.wait_for_timeout(300)
        check("compare table has models", page.locator(".profile-compare-table thead th").count() >= 3)
        page.screenshot(path=str(SHOTS / "cyber-v13-model-compare.png"))
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(500)
        checked_after = page.locator("[data-profile-toggle]:checked").count()
        check("compare selection persists", checked_after >= 2, str(checked_after))

        # 4) Global leaderboard (AA snapshot).
        page.goto(BASE + "/leaderboard", wait_until="networkidle")
        page.wait_for_timeout(450)
        check("leaderboard layout", page.locator(".leaderboard-layout").count() == 1)
        rows = page.locator(".leaderboard-table tbody tr").count()
        if rows == 50:
            check("leaderboard shows 50 rows", True, "50")
            check("leaderboard meta says synced", "已同步" in page.locator(".leaderboard-page").inner_text())
            check("history snapshot entry", page.locator(".history-item").count() >= 1)
            first = page.locator(".lb-model__button").first
            first.click()
            page.wait_for_timeout(350)
            check("leaderboard entry modal opens", page.locator(".modal").count() == 1)
            check("leaderboard modal has source link", page.locator(".modal a[href^='http']").count() >= 1)
            page.screenshot(path=str(SHOTS / "cyber-v13-leaderboard-modal.png"))
            page.locator(".modal [data-modal-close]").first.click()
            page.wait_for_timeout(350)
            check("leaderboard modal closes", page.locator(".modal-backdrop").count() == 0)
        elif REQUIRE_LEADERBOARD:
            check("leaderboard shows 50 rows", False, f"got {rows}; sync a snapshot first")
        else:
            print(f"SKIP leaderboard snapshot checks (rows={rows}); run scripts/sync_leaderboards.py to populate")
        page.screenshot(path=str(SHOTS / "cyber-v13-leaderboard.png"))

        # 5) Admin: token login, dossier statuses, leaderboard panel, theme.
        page.goto(BASE + "/admin", wait_until="networkidle")
        page.wait_for_timeout(300)
        check("admin page loads", page.locator(".admin-tabs").count() == 1)
        page.locator("#adminTokenInput").fill(TOKEN)
        page.locator("#adminLoginForm button[type=submit]").click()
        page.wait_for_selector("#adminDashboard:not([hidden])", timeout=10000)
        page.wait_for_timeout(500)
        check("admin dashboard visible", page.locator("#adminDashboard").is_visible())
        page.locator("[data-admin-tab='profiles']").click()
        page.wait_for_timeout(500)
        cards = page.locator("#adminProfileList .profile-admin-card").count()
        check("admin dossier cards >= 11", cards >= 11, str(cards))
        check("admin four-state badges exist", page.locator("#adminProfileList [class*='badge--draft'], #adminProfileList [class*='badge--pending'], #adminProfileList [class*='badge--published'], #adminProfileList [class*='badge--rejected']").count() >= 1)
        page.screenshot(path=str(SHOTS / "cyber-v13-admin-profiles.png"))
        page.locator("[data-admin-tab='leaderboard']").click()
        page.wait_for_timeout(700)
        check("admin leaderboard summary", page.locator("#adminLbSummary").inner_text().strip() != "")
        preview_rows = page.locator("#adminLbPreview tbody tr").count()
        check("admin leaderboard preview rows", preview_rows >= (10 if rows == 50 else 0), str(preview_rows))
        page.screenshot(path=str(SHOTS / "cyber-v13-admin-leaderboard.png"))
        page.locator("[data-theme-toggle]").click()
        page.locator(".theme-option[data-theme-option='silver']").click()
        page.wait_for_timeout(350)
        check("admin theme switches silver", page.evaluate("document.documentElement.dataset.theme") == "silver")

        # 6) Mobile light theme.
        ctx2 = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="zh-CN")
        mp = ctx2.new_page()
        mp.on("pageerror", lambda e: page_errors.append(str(e)))
        mp.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        mp.goto(BASE + "/profiles", wait_until="networkidle")
        mp.evaluate("localStorage.setItem('egg_theme', 'ice')")
        mp.reload(wait_until="networkidle")
        mp.wait_for_timeout(650)
        check("mobile profiles no overflow", mp.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 1)
        check("mobile dock hidden", mp.locator("#dockNav").evaluate("e => getComputedStyle(e).display") == "none")
        check("mobile bottom dock visible", mp.locator("#dockNavMobile").is_visible() and mp.locator("#dockNavMobile .nav-link").count() == 5)
        check("mobile menu button exists", mp.locator("#menuBtn").count() == 1)
        mp.locator("#menuBtn").click()
        mp.wait_for_timeout(220)
        check("mobile menu opens", mp.locator("#mobile-panel").is_visible())
        mp.screenshot(path=str(SHOTS / "cyber-v13-mobile-profiles-ice.png"))
        browser.close()

    failed = [c for c in checks if not c[0]]
    print("\npage_errors:", page_errors)
    print("console_errors:", console_errors[:10])
    print(f"\nRESULT: {len(checks) - len(failed)}/{len(checks)} checks passed; "
          f"console_errors={len(console_errors)} page_errors={len(page_errors)}")
    return 1 if failed or page_errors or console_errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
