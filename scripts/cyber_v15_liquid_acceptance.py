"""Functional acceptance for the 2026 Liquid Glass layer.

Checks the three-way appearance switch, persistence, system colour-scheme
following, the four manual palettes, ambient light, reduced motion, search
navigation and mobile popover/dock state.  Requires the local server on :8013.
"""
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / ".tmp" / "liquid-ui"
OUT.mkdir(parents=True, exist_ok=True)
(ROOT / ".tmp" / "pytemp").mkdir(parents=True, exist_ok=True)
os.environ.setdefault("TEMP", str(ROOT / ".tmp" / "pytemp"))
os.environ.setdefault("TMP", str(ROOT / ".tmp" / "pytemp"))
from playwright.sync_api import sync_playwright

URL = os.environ.get("CYBER_BASE", "http://127.0.0.1:8013").rstrip("/") + "/"
checks = []
errors = []


def check(name, condition, detail=""):
    checks.append({"name": name, "pass": bool(condition), "detail": detail})
    print(("PASS " if condition else "FAIL ") + name + (f" :: {detail}" if detail else ""), flush=True)


def clear_storage(page):
    page.evaluate(
        """() => {
            for (const key of ['egg_theme', 'egg_theme_light', 'egg_theme_dark', 'egg_light', 'egg_motion', 'egg_appearance']) localStorage.removeItem(key);
        }"""
    )


def ready(page):
    page.wait_for_load_state("domcontentloaded", timeout=30000)
    page.wait_for_function("() => !document.querySelector('.boot-screen') && !!document.querySelector('[data-theme-toggle]')", timeout=30000)
    page.wait_for_timeout(250)


def state(page):
    return page.evaluate(
        """() => ({
            theme: document.documentElement.dataset.theme || null,
            appearance: document.documentElement.dataset.appearance || null,
            light: document.documentElement.dataset.light || null,
            motion: document.documentElement.dataset.motion || null,
            storage: {
                theme: localStorage.getItem('egg_theme'),
                light: localStorage.getItem('egg_light'),
                motion: localStorage.getItem('egg_motion'),
                appearance: localStorage.getItem('egg_appearance'),
                lightTheme: localStorage.getItem('egg_theme_light'),
                darkTheme: localStorage.getItem('egg_theme_dark'),
            },
        })"""
    )


def open_picker(page):
    if page.locator("#themePopover").count() == 0 or page.locator("#themePopover").is_hidden():
        page.locator("[data-theme-toggle]:visible").first.click()
        page.wait_for_timeout(100)
    assert page.locator("#themePopover").is_visible(), "theme popover should be visible"


def click_picker(page, selector):
    open_picker(page)
    page.locator(selector).click()
    page.wait_for_timeout(80)


def assert_theme(page, theme, appearance, label):
    s = state(page)
    check(label, s["theme"] == theme and s["appearance"] == appearance, json.dumps(s, ensure_ascii=False))
    return s


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)

    # ------------------------------------------------------------------ desktop
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000}, locale="zh-CN", color_scheme="light")
    page = ctx.new_page()
    page.on("console", lambda msg: errors.append({"type": msg.type, "text": msg.text}) if msg.type == "error" else None)
    page.on("pageerror", lambda exc: errors.append({"type": "pageerror", "text": str(exc)}))
    page.goto(URL, wait_until="domcontentloaded", timeout=30000)
    ready(page)
    clear_storage(page)
    page.reload(wait_until="domcontentloaded", timeout=30000)
    ready(page)
    assert_theme(page, "silver", "system", "default follows system (light -> 晨雾珠光)")
    check("default has no explicit appearance storage", state(page)["storage"]["appearance"] is None)
    check("no horizontal overflow on desktop home", page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") == 0)
    split_layout = page.evaluate(
        """() => {
            const splits = [...document.querySelectorAll('.home-split')];
            const last = splits[splits.length - 1];
            return {
                align: getComputedStyle(last).alignItems,
                heights: [...last.children].map((el) => Math.round(el.getBoundingClientRect().height)),
                methodAlign: getComputedStyle(document.querySelector('.home-split > .method-grid')).alignItems,
            };
        }"""
    )
    check("home-split glass panels hug their content", split_layout["align"] == "start" and split_layout["methodAlign"] == "start" and split_layout["heights"][1] < split_layout["heights"][0], json.dumps(split_layout))

    # manual dark
    click_picker(page, "[data-appearance-option='dark']")
    s = assert_theme(page, "obsidian", "dark", "appearance dark -> obsidian")
    check("dark persisted in egg_theme / egg_theme_dark", s["storage"]["theme"] == "obsidian" and s["storage"]["darkTheme"] == "obsidian", str(s["storage"]))
    check("appearance mode storage removed for explicit choice", s["storage"]["appearance"] is None)
    check("theme-shift animation hook fires", "lg-theme-shift" in page.evaluate("document.documentElement.className"))
    page.wait_for_timeout(520)
    check("theme-shift hook clears after transition", "lg-theme-shift" not in page.evaluate("document.documentElement.className"))
    page.reload(wait_until="domcontentloaded", timeout=30000)
    ready(page)
    assert_theme(page, "obsidian", "dark", "explicit dark survives reload")

    # manual light
    click_picker(page, "[data-appearance-option='light']")
    assert_theme(page, "silver", "light", "appearance light -> silver")
    page.reload(wait_until="domcontentloaded", timeout=30000)
    ready(page)
    assert_theme(page, "silver", "light", "explicit light survives reload")

    # system mode (light now)
    click_picker(page, "[data-appearance-option='system']")
    s = assert_theme(page, "silver", "system", "appearance system -> light theme")
    check("system mode persisted", s["storage"]["appearance"] == "system", str(s["storage"]))
    page.reload(wait_until="domcontentloaded", timeout=30000)
    ready(page)
    assert_theme(page, "silver", "system", "system mode persists across reload")

    # system scheme -> dark and back
    page.emulate_media(color_scheme="dark")
    page.wait_for_function("document.documentElement.dataset.theme === 'obsidian'", timeout=5000)
    assert_theme(page, "obsidian", "system", "system colour-scheme change -> obsidian")
    page.emulate_media(color_scheme="light")
    page.wait_for_function("document.documentElement.dataset.theme === 'silver'", timeout=5000)
    assert_theme(page, "silver", "system", "system colour-scheme change back -> silver")

    # four glass palettes still selectable
    for theme, appearance in (("obsidian", "dark"), ("ink", "dark"), ("ice", "light"), ("silver", "light")):
        click_picker(page, f"[data-theme-option='{theme}']")
        assert_theme(page, theme, appearance, f"palette option {theme} -> {appearance}")
        check(f"palette aria-checked {theme}", page.locator(f"[data-theme-option='{theme}']").get_attribute("aria-checked") == "true")
    page.reload(wait_until="domcontentloaded", timeout=30000)
    ready(page)
    assert_theme(page, "silver", "light", "last manual palette silver survives reload")

    # ambient light
    click_picker(page, "[data-light-option='aurora']")
    s = state(page)
    check("ambient light aurora applies + persists", s["light"] == "aurora" and s["storage"]["light"] == "aurora", json.dumps(s, ensure_ascii=False))
    page.reload(wait_until="domcontentloaded", timeout=30000)
    ready(page)
    check("ambient light survives reload", state(page)["light"] == "aurora")
    click_picker(page, "[data-light-option='auto']")
    s = state(page)
    check("ambient light auto clears dataset + storage", s["light"] is None and s["storage"]["light"] is None, json.dumps(s, ensure_ascii=False))

    # reduced motion toggle
    click_picker(page, "#motionToggle")
    s = state(page)
    check("reduce-motion toggle sets data-motion=off + persists", s["motion"] == "off" and s["storage"]["motion"] == "off", json.dumps(s, ensure_ascii=False))
    page.reload(wait_until="domcontentloaded", timeout=30000)
    ready(page)
    check("reduce-motion survives reload", state(page)["motion"] == "off")
    click_picker(page, "#motionToggle")
    s = state(page)
    check("reduce-motion toggle can be restored", s["motion"] is None and s["storage"]["motion"] is None, json.dumps(s, ensure_ascii=False))

    # Escape closes popover and keeps focus on the toggle
    open_picker(page)
    page.keyboard.press("Escape")
    page.wait_for_timeout(80)
    check("Escape closes theme popover", page.locator("#themePopover").is_hidden())
    check("Escape returns focus to toggle", page.evaluate("document.activeElement?.matches('[data-theme-toggle]')") is True)

    # search still works
    page.fill("#headerSearchInput", "DeepSeek")
    page.press("#headerSearchInput", "Enter")
    page.wait_for_function("() => location.pathname === '/benefits' && location.search.includes('q=')", timeout=8000)
    page.wait_for_selector("#app .page-head", timeout=15000)
    check("header search navigates to /benefits with query", "q=DeepSeek" in page.url or "q=deepseek" in page.url.lower(), page.url)
    check("search results render", page.locator("#app .result-meta, #app .benefit-list").count() > 0, page.url)
    page.screenshot(path=str(OUT / "verify-search.png"))
    ctx.close()

    # reduced-motion media preference suppresses the shift hook
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000}, locale="zh-CN", color_scheme="light", reduced_motion="reduce")
    page = ctx.new_page()
    page.on("pageerror", lambda exc: errors.append({"type": "pageerror", "text": str(exc)}))
    page.goto(URL, wait_until="domcontentloaded", timeout=30000)
    ready(page)
    clear_storage(page)
    page.reload(wait_until="domcontentloaded", timeout=30000)
    ready(page)
    click_picker(page, "[data-appearance-option='dark']")
    s = state(page)
    check("prefers-reduced-motion still switches theme", s["theme"] == "obsidian" and s["appearance"] == "dark", json.dumps(s))
    check("prefers-reduced-motion skips shift animation hook", "lg-theme-shift" not in page.evaluate("document.documentElement.className"))
    ctx.close()

    # ------------------------------------------------------------------- mobile
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="zh-CN", color_scheme="light")
    page = ctx.new_page()
    page.on("console", lambda msg: errors.append({"type": msg.type, "text": msg.text}) if msg.type == "error" else None)
    page.on("pageerror", lambda exc: errors.append({"type": "pageerror", "text": str(exc)}))
    page.goto(URL, wait_until="domcontentloaded", timeout=30000)
    ready(page)
    clear_storage(page)
    page.reload(wait_until="domcontentloaded", timeout=30000)
    ready(page)
    mobile = page.evaluate(
        """() => {
            const dock = document.querySelector('#dockNavMobile');
            const active = dock?.querySelector('.nav-link.is-active');
            const r = dock?.getBoundingClientRect();
            const cs = active ? getComputedStyle(active, '::after') : null;
            return {
                dockVisible: !!dock && getComputedStyle(dock).display !== 'none',
                dockActiveAfter: cs ? cs.display : null,
                activePill: !!dock?.querySelector('.nav-pill'),
                overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                view: [window.innerWidth, window.innerHeight],
            };
        }"""
    )
    check("mobile dock visible", mobile["dockVisible"], json.dumps(mobile))
    check("mobile dock legacy gold underline hidden", mobile["dockActiveAfter"] == "none", json.dumps(mobile))
    check("mobile dock active glass pill present", mobile["activePill"], json.dumps(mobile))
    check("no horizontal overflow mobile home", mobile["overflow"] == 0, json.dumps(mobile))
    page.screenshot(path=str(OUT / "after-mobile-silver.png"))
    page.locator("[data-theme-toggle]:visible").first.click()
    page.wait_for_timeout(120)
    box = page.locator("#themePopover").bounding_box()
    check("mobile popover within viewport", box is not None and box["x"] >= 0 and box["x"] + box["width"] <= 390 and box["y"] >= 0 and box["y"] + box["height"] <= 844, json.dumps(box))
    check("mobile popover width about 366px", box is not None and abs(box["width"] - 366) <= 2, json.dumps(box))
    page.screenshot(path=str(OUT / "verify-mobile-popover.png"))
    page.locator("[data-appearance-option='dark']").click()
    page.wait_for_timeout(150)
    assert_theme(page, "obsidian", "dark", "mobile dark appearance -> obsidian")
    page.keyboard.press("Escape")
    page.wait_for_timeout(120)
    page.screenshot(path=str(OUT / "after-mobile-obsidian.png"))
    check("no horizontal overflow mobile dark", page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") == 0)
    page.goto(URL + "models", wait_until="domcontentloaded", timeout=30000)
    ready(page)
    page.wait_for_selector(".result-meta", timeout=15000)
    meta = page.locator(".result-meta").first
    text = meta.inner_text()
    check("models result-meta text intact after wrapper span", "共 11 个模型" in " ".join(text.split()), text.replace("\n", " | "))
    check("models result-meta wraps as one inline group", page.evaluate("document.querySelector('.result-meta')?.firstElementChild?.tagName") == "SPAN")
    page.screenshot(path=str(OUT / "verify-mobile-models-meta.png"))
    check("no horizontal overflow mobile models", page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") == 0)
    ctx.close()

    browser.close()

failed = [item["name"] for item in checks if not item["pass"]]
report = {"total": len(checks), "passed": len(checks) - len(failed), "failed": failed, "console_errors": errors, "checks": checks}
(OUT / "verify_2026_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print("VERIFY_SUMMARY", json.dumps({"total": report["total"], "passed": report["passed"], "failed": failed, "console_errors": errors}, ensure_ascii=False), flush=True)
if failed or errors:
    raise SystemExit(1)
