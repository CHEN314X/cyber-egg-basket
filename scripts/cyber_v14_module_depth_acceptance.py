"""v1.4 acceptance: global large-module 3D perspective parallax.

Read-only browser checks. Runs against CYBER_BASE (default http://127.0.0.1:8013).
"""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TMP = ROOT / ".tmp"
os.environ.setdefault("TEMP", str(TMP))
os.environ.setdefault("TMP", str(TMP))
SHOTS = ROOT / "docs" / "screenshots"
SHOTS.mkdir(parents=True, exist_ok=True)

from playwright.sync_api import sync_playwright

BASE = os.environ.get("CYBER_BASE", "http://127.0.0.1:8013").rstrip("/")
results: list[tuple[str, bool, str]] = []
errors: list[str] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, bool(ok), detail))


def read_module(el) -> dict:
    return el.evaluate(
        """e => {
            const s = getComputedStyle(e);
            return {
                cls: e.className,
                rx: s.getPropertyValue('--mx-rx').trim(),
                ry: s.getPropertyValue('--mx-ry').trim(),
                tx: s.getPropertyValue('--mx-tx').trim(),
                ty: s.getPropertyValue('--mx-ty').trim(),
                tz: s.getPropertyValue('--mx-tz').trim(),
                transform: s.transform,
            };
        }"""
    )


def deg(value: str) -> float:
    try:
        return abs(float(value.replace("deg", "").strip()))
    except ValueError:
        return 0.0


def px(value: str) -> float:
    try:
        return abs(float(value.replace("px", "").strip()))
    except ValueError:
        return 0.0


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))

        # 1. home modules
        page.goto(BASE + "/", wait_until="networkidle")
        page.wait_for_timeout(800)
        check("home has large modules", page.locator(".tilt-module").count() >= 2, str(page.locator(".tilt-module").count()))
        hero = page.locator(".hero-visual").first
        hero.hover(position={"x": 40, "y": 40})
        page.wait_for_timeout(380)
        info = read_module(hero)
        check("hero tilts", "is-tilting" in info["cls"] and info["transform"] != "none", info["transform"][:36])
        check("hero angle 2-3 deg", 1.6 <= deg(info["rx"]) <= 3.0 and 1.6 <= deg(info["ry"]) <= 3.0, f"{info['rx']} / {info['ry']}")
        check("hero shift 3-5 px", px(info["tx"]) <= 5.0 and px(info["ty"]) <= 5.0 and px(info["tx"]) + px(info["ty"]) > 0, f"{info['tx']} / {info['ty']}")
        check("hero depth", px(info["tz"]) >= 4.0, info["tz"])
        page.screenshot(path=str(SHOTS / "cyber-v14-hero-tilt.png"))

        manifesto = page.locator(".manifesto").first
        if manifesto.count():
            manifesto.scroll_into_view_if_needed()
            page.wait_for_timeout(300)
            mrest = read_module(manifesto)
            mbox = manifesto.bounding_box()
            manifesto.hover(position={"x": mbox["width"] * 0.5, "y": 8})
            page.wait_for_timeout(380)
            minfo = read_module(manifesto)
            check("home manifesto tilts", "is-tilting" in minfo["cls"] and deg(minfo["rx"]) <= 2.0, minfo["cls"][:48])
            check("home manifesto transform applies", minfo["transform"] != mrest["transform"] and deg(minfo["rx"]) > 0, minfo["transform"][:36])
        else:
            check("home manifesto exists", False, "missing .manifesto")

        stats = page.locator(".stat-strip").first
        stats.hover(position={"x": 1100, "y": 20})
        page.wait_for_timeout(380)
        sinfo = read_module(stats)
        check("stats tilt", "is-tilting" in sinfo["cls"], sinfo["cls"][:48])
        check("stats angle <= 2 deg", deg(sinfo["rx"]) <= 2.0 and deg(sinfo["ry"]) <= 2.0, f"{sinfo['rx']} / {sinfo['ry']}")

        # 2. toolbar module and priority
        page.goto(BASE + "/models", wait_until="networkidle")
        page.wait_for_timeout(800)
        toolbar = page.locator(".toolbar").first
        tb = toolbar.bounding_box()
        trest = read_module(toolbar)
        toolbar.hover(position={"x": tb["width"] - 24, "y": tb["height"] - 12})
        page.wait_for_timeout(380)
        tinfo = read_module(toolbar)
        check("filter panel tilts", "is-tilting" in tinfo["cls"], tinfo["cls"][:48])
        check("filter angle <= 2 deg", deg(tinfo["rx"]) <= 2.0 and deg(tinfo["ry"]) <= 2.0, f"{tinfo['rx']} / {tinfo['ry']}")
        check("filter shift 2-3 px", px(tinfo["tx"]) <= 3.0 and px(tinfo["ty"]) <= 3.0, f"{tinfo['tx']} / {tinfo['ty']}")
        check("filter transform applies", tinfo["transform"] != trest["transform"], tinfo["transform"][:36])
        page.screenshot(path=str(SHOTS / "cyber-v14-filter-tilt.png"))

        search = page.locator(".toolbar .search-field input").first
        search.hover()
        page.wait_for_timeout(380)
        tinfo2 = read_module(toolbar)
        check("input blocks parent tilt", "is-tilting" not in tinfo2["cls"] and deg(tinfo2["rx"]) == 0, tinfo2["cls"][:48])

        card = page.locator(".model-card").first
        card.hover(position={"x": 260, "y": 80})
        page.wait_for_timeout(380)
        check("inner card tilt wins", "is-spot" in (card.get_attribute("class") or ""))
        tinfo3 = read_module(toolbar)
        check("parent stays reset over card", "is-tilting" not in tinfo3["cls"], tinfo3["cls"][:48])

        # 3. detail dossier module
        page.goto(BASE + "/models/deepseek", wait_until="networkidle")
        page.wait_for_timeout(800)
        page.locator('[data-detail-tab="tech"]').first.click()
        page.wait_for_timeout(500)
        dossier = page.locator(".model-dossier").first
        dossier.locator("h2").first.hover()
        page.wait_for_timeout(380)
        dinfo = read_module(dossier)
        check("detail panel tilts", "is-tilting" in dinfo["cls"], dinfo["cls"][:48])
        check("detail angle <= 2 deg", deg(dinfo["rx"]) <= 2.0 and deg(dinfo["ry"]) <= 2.0, f"{dinfo['rx']} / {dinfo['ry']}")
        page.screenshot(path=str(SHOTS / "cyber-v14-detail-tilt.png"))
        link = page.locator(".model-dossier__sources a").first
        if link.count():
            link.hover()
            page.wait_for_timeout(380)
            dinfo2 = read_module(dossier)
            check("detail links block parent tilt", "is-tilting" not in dinfo2["cls"] and deg(dinfo2["rx"]) == 0, dinfo2["cls"][:48])

        # 3b. global large modules across routes
        page.goto(BASE + "/profiles", wait_until="networkidle")
        page.wait_for_timeout(800)
        ptoolbar = page.locator(".profile-toolbar").first
        ptoolbar.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        pbox = ptoolbar.bounding_box()
        ptoolbar.hover(position={"x": pbox["width"] * 0.5, "y": 6})
        page.wait_for_timeout(380)
        pinfo = read_module(ptoolbar)
        check("profile toolbar tilts", "is-tilting" in pinfo["cls"] and deg(pinfo["rx"]) <= 2.0, f"{pinfo['rx']} / {pinfo['ry']}")

        page.goto(BASE + "/model-compare", wait_until="networkidle")
        page.wait_for_timeout(800)
        scene = page.locator(".compare-scene-bar").first
        scene.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        sbox = scene.bounding_box()
        scene.hover(position={"x": sbox["width"] * 0.5, "y": 6})
        page.wait_for_timeout(380)
        scinfo = read_module(scene)
        check("compare scene bar tilts", "is-tilting" in scinfo["cls"] and deg(scinfo["rx"]) <= 2.0, scinfo["cls"][:48])
        picker = page.locator(".compare-picker-panel").first
        picker.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        pkbox = picker.bounding_box()
        picker.hover(position={"x": 12, "y": 12})
        page.wait_for_timeout(380)
        pkinfo = read_module(picker)
        check("compare picker panel tilts", "is-tilting" in pkinfo["cls"] and deg(pkinfo["rx"]) <= 2.0, f"{pkinfo['rx']} / {pkinfo['ry']}")

        page.goto(BASE + "/leaderboard", wait_until="networkidle")
        page.wait_for_timeout(800)
        meta = page.locator(".leaderboard-meta").first
        meta.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        mbbox = meta.bounding_box()
        meta.hover(position={"x": mbbox["width"] * 0.5, "y": 8})
        page.wait_for_timeout(380)
        metainfo = read_module(meta)
        check("leaderboard meta tilts", "is-tilting" in metainfo["cls"] and deg(metainfo["rx"]) <= 2.0, metainfo["cls"][:48])

        page.goto(BASE + "/benefits/zhipu-free-models", wait_until="networkidle")
        page.wait_for_timeout(800)
        starter = page.locator(".api-starter").first
        if starter.count():
            starter.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})")
            page.wait_for_timeout(350)
            starter.locator(".section-head h2").first.hover()
            page.wait_for_timeout(380)
            stinfo = read_module(starter)
            check("global panel module tilts", "is-tilting" in stinfo["cls"] and deg(stinfo["rx"]) <= 2.0, f"{stinfo['rx']} / {stinfo['ry']}")
        else:
            check("global panel module exists", False, "missing .api-starter")

        # 4. tablet reduced strength
        tablet = browser.new_page(viewport={"width": 768, "height": 1024})
        tablet.on("pageerror", lambda e: errors.append("t:" + str(e)))
        tablet.goto(BASE + "/", wait_until="networkidle")
        tablet.wait_for_timeout(800)
        thero = tablet.locator(".hero-visual").first
        thero.hover(position={"x": 30, "y": 30})
        tablet.wait_for_timeout(380)
        tinfo = read_module(thero)
        check("tablet tilt enabled", "is-tilting" in tinfo["cls"], tinfo["cls"][:48])
        check("tablet strength reduced", deg(tinfo["rx"]) <= 2.0 and deg(tinfo["ry"]) <= 2.0, f"{tinfo['rx']} / {tinfo['ry']}")

        # 5. narrow viewport disables mouse tilt
        narrow = browser.new_page(viewport={"width": 390, "height": 844})
        narrow.goto(BASE + "/", wait_until="networkidle")
        narrow.wait_for_timeout(800)
        nhero = narrow.locator(".hero-visual").first
        nb = nhero.bounding_box()
        if nb and nb["width"] > 0:
            narrow.mouse.move(nb["x"] + nb["width"] * 0.3, nb["y"] + nb["height"] * 0.2)
            narrow.wait_for_timeout(380)
        ninfo = read_module(nhero)
        check("mobile disables module tilt", "is-tilting" not in ninfo["cls"] and deg(ninfo["rx"]) == 0, ninfo["cls"][:48])

        # 6. reduced motion
        rm = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        rm.goto(BASE + "/", wait_until="networkidle")
        rm.wait_for_timeout(600)
        rheme = rm.locator(".hero-visual").first
        rheme.hover(position={"x": 40, "y": 40})
        rm.wait_for_timeout(320)
        rinfo = read_module(rheme)
        check("reduced motion disables tilt", "is-tilting" not in rinfo["cls"], rinfo["cls"][:48])

        browser.close()

    failed = [item for item in results if not item[1]]
    for name, ok, detail in results:
        print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    if errors:
        print("\nCONSOLE / PAGE ERRORS:")
        for item in errors[:8]:
            print(" -", item)
    return 1 if failed or errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
