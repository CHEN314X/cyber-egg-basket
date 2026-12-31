"""浏览器验收（v1.2 新增车道）：免费 API/体验、攻略中心、雷达、钱包、对比、日历、清单备注。

运行前先启动服务（默认 http://127.0.0.1:8013）。脚本只会在当前浏览器的 localStorage
写入测试记录，并通过真实 UI 生成一条清单备注；不修改数据库。可重复执行。
"""
from __future__ import annotations

import json
import os
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "docs" / "screenshots"
SHOTS.mkdir(parents=True, exist_ok=True)
TMP = ROOT / ".tmp"
TMP.mkdir(exist_ok=True)
os.environ["TEMP"] = str(TMP)
os.environ["TMP"] = str(TMP)

from playwright.sync_api import sync_playwright  # noqa: E402

BASE = os.environ.get("CYBER_BASE", "http://127.0.0.1:8013").rstrip("/")
checks: list[tuple[str, bool, str]] = []
console_errors: list[str] = []
page_errors: list[str] = []


def check(name: str, condition: bool, detail: str = "") -> None:
    checks.append((name, bool(condition), detail))
    print(("PASS " if condition else "FAIL ") + name + (f" :: {detail}" if detail and not condition else ""))


def api_get(path: str) -> dict:
    with urllib.request.urlopen(BASE + path, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def overflow(page) -> int:
    return int(page.evaluate("document.documentElement.scrollWidth - window.innerWidth"))


def make_page(browser, *, mobile: bool = False):
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 1000},
        is_mobile=mobile,
        has_touch=mobile,
        locale="zh-CN",
    )
    page = ctx.new_page()
    page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
    page.on("pageerror", lambda exc: page_errors.append(str(exc)))
    return ctx, page


def settle(page, ms: int = 180) -> None:
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(ms)


def main() -> int:
    active = api_get("/api/benefits?status=active&limit=100")
    assert active["items"], "没有 active 福利"
    benefit = active["items"][0]
    print(f"BASE={BASE} active={active['total']} test_benefit={benefit['id']}")

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)

        # ---------------- desktop ----------------
        ctx, page = make_page(browser)
        page.goto(BASE + "/", wait_until="networkidle")
        settle(page)
        check("首页底部玻璃导航 10 项", page.locator(".site-nav .nav-link").count() == 10, str(page.locator(".site-nav .nav-link").count()))
        for href in ["/free-api", "/free-trials", "/guides", "/radar", "/wallet", "/compare"]:
            check(f"首页入口 {href}", page.locator(f'a[href="{href}"]').count() >= 1)
        check("首页车道快捷入口", page.locator(".lane-pill").count() >= 4, str(page.locator(".lane-pill").count()))
        check("首页无横向溢出", overflow(page) <= 1, str(overflow(page)))

        page.goto(BASE + "/free-api", wait_until="networkidle")
        page.wait_for_selector(".benefit-card")
        settle(page)
        check("免费 API 页标题", "API 额度" in page.locator("h1").inner_text(), page.locator("h1").inner_text())
        check("免费 API 有卡片", page.locator(".benefit-card").count() >= 1)
        check("免费 API 隐藏资源类型下拉", page.locator('#benefitFilters select[name="resource_type"]').count() == 0)
        check("免费 API 无横向溢出", overflow(page) <= 1, str(overflow(page)))
        page.screenshot(path=str(SHOTS / "cyber-v12-free-api.png"))

        page.goto(BASE + "/free-trials", wait_until="networkidle")
        page.wait_for_selector(".benefit-card")
        settle(page)
        first_card_text = page.locator(".benefit-card").first.inner_text()
        check("免费体验页标题", "不接 API" in page.locator("h1").inner_text(), page.locator("h1").inner_text())
        check("免费体验有卡片", page.locator(".benefit-card").count() >= 1)
        check("免费体验卡片类型正确", "免费体验" in first_card_text, first_card_text[:120])
        check("免费体验无横向溢出", overflow(page) <= 1, str(overflow(page)))

        page.goto(BASE + "/guides", wait_until="networkidle")
        page.wait_for_selector(".guide-card")
        settle(page)
        check("攻略中心标题", "先看攻略" in page.locator("h1").inner_text())
        check("攻略中心分组与卡片", page.locator(".guide-card").count() >= 1 and page.locator(".guide-group").count() >= 1)
        check("攻略中心有领取步骤", page.locator(".guide-steps li").count() >= 1, str(page.locator(".guide-steps li").count()))
        check("攻略卡链接到详情", page.locator(".guide-card h3 a").first.get_attribute("href").startswith("/benefits/"))
        check("攻略中心无横向溢出", overflow(page) <= 1, str(overflow(page)))
        page.screenshot(path=str(SHOTS / "cyber-v12-guides.png"))

        page.goto(BASE + "/radar", wait_until="networkidle")
        page.wait_for_selector(".radar-panel")
        settle(page)
        check("雷达标题", "额度会变" in page.locator("h1").inner_text())
        check("雷达四个统计卡", page.locator(".radar-stat").count() == 4, str(page.locator(".radar-stat").count()))
        check("雷达至少一个面板", page.locator(".radar-panel").count() >= 1)
        check("雷达无横向溢出", overflow(page) <= 1, str(overflow(page)))
        page.locator('a.lane-pill[href="/radar?view=expiring"]').click()
        page.wait_for_url("**/radar?view=expiring")
        settle(page)
        check("雷达子视图切换", "view=expiring" in page.url and page.locator(".radar-panel").count() >= 1)
        page.screenshot(path=str(SHOTS / "cyber-v12-radar.png"))

        page.goto(BASE + "/wallet", wait_until="networkidle")
        page.wait_for_selector("#walletQuotaForm")
        settle(page)
        check("钱包标题", "每一笔额度" in page.locator("h1").inner_text())
        page.fill("#walletModel", "验收测试模型")
        page.fill("#walletAmount", "100 万 Tokens")
        page.fill("#walletDate", "2026-12-25")
        page.locator("#walletQuotaForm button[type=submit]").click()
        page.wait_for_selector(".wallet-record")
        settle(page)
        check("钱包添加本机记录", "验收测试模型" in page.locator(".wallet-record").first.inner_text())
        page.fill("#calcTokens", "1000000")
        page.fill("#calcPrice", "2")
        page.locator("#valueCalcForm button[type=submit]").click()
        page.wait_for_selector("#valueCalcOut strong")
        check("钱包价值计算器", "2.00" in page.locator("#valueCalcOut strong").inner_text(), page.locator("#valueCalcOut").inner_text())
        check("钱包无横向溢出", overflow(page) <= 1, str(overflow(page)))
        page.screenshot(path=str(SHOTS / "cyber-v12-wallet.png"))

        page.goto(BASE + "/compare", wait_until="networkidle")
        settle(page)
        check("对比页标题", "把几枚鸡蛋" in page.locator("h1").inner_text())
        check("对比页空态", "还没有放入对比的福利" in page.locator("main").inner_text())
        page.locator(".compare-pick [data-compare]").first.click()
        page.wait_for_selector(".compare-table")
        settle(page)
        check("对比表 1 条后 2 列", page.locator(".compare-table thead th").count() == 2, str(page.locator(".compare-table thead th").count()))
        page.locator(".compare-pick [data-compare]").first.click()
        page.wait_for_function("document.querySelectorAll('.compare-table thead th').length === 3")
        settle(page)
        check("对比表 2 条后 3 列", page.locator(".compare-table thead th").count() == 3, str(page.locator(".compare-table thead th").count()))
        check("对比表包含风险/额度行", "风险与透明度" in page.locator(".compare-table").inner_text() and "免费额度" in page.locator(".compare-table").inner_text())
        check("对比页无横向溢出", overflow(page) <= 1, str(overflow(page)))
        page.screenshot(path=str(SHOTS / "cyber-v12-compare.png"))

        page.goto(BASE + "/calendar", wait_until="networkidle")
        settle(page)
        check("日历标题", "活动会结束" in page.locator("h1").inner_text(), page.locator("h1").inner_text())
        check("日历时间筛选存在", page.locator('a[href*="when=week"]').count() >= 1)
        check("日历无横向溢出", overflow(page) <= 1, str(overflow(page)))
        page.locator('a[href*="when=week"]').first.click()
        page.wait_for_url("**/calendar?when=week")
        settle(page)
        check("日历时间筛选切换", "when=week" in page.url and "活动会结束" in page.locator("h1").inner_text())

        page.goto(BASE + f"/benefits/{benefit['id']}", wait_until="networkidle")
        page.wait_for_selector("[data-add-checklist]")
        page.locator("[data-add-checklist]").first.click()
        page.wait_for_timeout(250)
        page.goto(BASE + "/checklist", wait_until="networkidle")
        page.wait_for_selector(".check-item")
        settle(page)
        check("清单按资源类型分组", page.locator(".check-group").count() >= 1)
        check("清单存在备注输入", page.locator("[data-check-note]").count() >= 1)
        note = page.locator("[data-check-note]").first
        note.fill("验收备注：需要学生认证")
        note.blur()
        page.wait_for_timeout(250)
        page.reload(wait_until="networkidle")
        page.wait_for_selector("[data-check-note]")
        settle(page)
        check("清单备注刷新后保留", page.locator("[data-check-note]").first.input_value() == "验收备注：需要学生认证", page.locator("[data-check-note]").first.input_value())
        check("清单无横向溢出", overflow(page) <= 1, str(overflow(page)))

        ctx.close()

        # ---------------- mobile ----------------
        mctx, mpage = make_page(browser, mobile=True)
        for path, name in [("/free-api", "免费API"), ("/free-trials", "免费体验"), ("/guides", "攻略中心"), ("/radar", "额度雷达"), ("/wallet", "额度钱包"), ("/compare", "福利对比")]:
            mpage.goto(BASE + path, wait_until="networkidle")
            settle(mpage, 220)
            check(f"移动端 {name} 无横向溢出", overflow(mpage) <= 1, str(overflow(mpage)))
            check(f"移动端 {name} 渲染标题", mpage.locator("h1").count() == 1)
        check("移动端汉堡/菜单可见", mpage.locator("#menuBtn").count() >= 1)
        mpage.goto(BASE + "/guides", wait_until="networkidle")
        mpage.wait_for_selector(".guide-card")
        settle(mpage)
        mpage.screenshot(path=str(SHOTS / "cyber-v12-guides-mobile.png"))
        mctx.close()

        browser.close()

    check("无 JS 控制台错误", not console_errors, " | ".join(console_errors[:5]))
    check("无页面异常", not page_errors, " | ".join(page_errors[:5]))
    failed = [c for c in checks if not c[1]]
    print(f"\nRESULT: {len(checks) - len(failed)}/{len(checks)} passed; console_errors={len(console_errors)} page_errors={len(page_errors)}")
    if failed:
        for name, _, detail in failed:
            print("FAILED ::", name, detail)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
