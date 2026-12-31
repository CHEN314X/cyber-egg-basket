"""浏览器端到端验收：赛博鸡蛋篮子（Playwright + 本机 Chrome）。

运行前：先启动服务（默认 http://127.0.0.1:8013），并设置环境变量：
    EGG_ADMIN_TOKEN  管理台令牌（脚本默认 egg-admin-local-2026）
    CYBER_BASE       可选，覆盖服务地址

脚本会在目标数据库中创建一条用户提交、一条待核验福利（发布）、一条导入线索，
用于验证真实流程；不会清理这些测试记录。
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime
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
TOKEN = os.environ.get("EGG_ADMIN_TOKEN", "egg-admin-local-2026")
TS = int(time.time())
checks: list[tuple[str, str]] = []
console_errors: list[str] = []
page_errors: list[str] = []


def check(name: str, condition: bool, detail: str = "") -> None:
    checks.append((name, "PASS" if condition else "FAIL"))
    print(("PASS " if condition else "FAIL ") + name + (f" :: {detail}" if detail and not condition else ""))
    if not condition:
        raise AssertionError(name + (f" :: {detail}" if detail else ""))


def api_get(path: str, token: str | None = None) -> dict:
    req = urllib.request.Request(BASE + path)
    if token:
        req.add_header("X-Admin-Token", token)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def wait_idle(page, ms: int = 250) -> None:
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(ms)


def overflow(page) -> int:
    return int(page.evaluate("document.documentElement.scrollWidth - window.innerWidth"))


def make_page(browser, *, mobile: bool = False):
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 1000},
        is_mobile=mobile,
        has_touch=mobile,
        locale="zh-CN",
    )
    try:
        ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
    except Exception:
        pass
    page = ctx.new_page()
    page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
    page.on("pageerror", lambda exc: page_errors.append(str(exc)))
    return ctx, page


def main() -> int:
    print(f"BASE={BASE} TS={TS}")
    active = api_get("/api/benefits?limit=24&status=active")
    assert active["total"] >= 1, "no active benefit in DB"
    benefit_id = active["items"][0]["id"]
    benefit_title = active["items"][0]["title"]
    models = api_get("/api/models?limit=100")
    assert models["total"] >= 1
    model_id = models["items"][0]["id"]

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)

        # ---------------- desktop ----------------
        ctx, page = make_page(browser)
        page.goto(BASE + "/", wait_until="networkidle")
        page.wait_for_selector(".hero h1")
        wait_idle(page)
        h1 = page.locator(".hero h1").inner_text()
        check("首页标题与新视觉", "先看篮子" in h1 and "再领鸡蛋" in h1, h1)
        check("首页导航可见", page.locator(".site-nav").is_visible())
        check("首页展示真实福利卡片", page.locator(".benefit-card").count() >= 1)
        check("首页无横向溢出", overflow(page) <= 1, str(overflow(page)))
        page.screenshot(path=str(SHOTS / "cyber-01-home-desktop.png"))

        page.fill("#headerSearchInput", "GLM")
        page.press("#headerSearchInput", "Enter")
        page.wait_for_url("**/benefits?q=GLM")
        page.wait_for_selector("#benefitFilters")
        wait_idle(page)
        check("全站搜索跳转福利并筛选", "q=GLM" in page.url and page.locator(".benefit-card").count() >= 1)
        check("搜索条件标签展示", "关键词" in page.locator(".result-meta").inner_text())

        page.goto(BASE + "/models", wait_until="networkidle")
        page.wait_for_selector(".model-card")
        wait_idle(page)
        check("模型库展示 11 个模型", page.locator(".model-card").count() == 11, str(page.locator(".model-card").count()))
        page.fill("#modelSearch", "DeepSeek")
        page.press("#modelSearch", "Enter")
        page.wait_for_url("**/models?q=DeepSeek**")
        wait_idle(page)
        check("模型库搜索 DeepSeek", page.locator(".model-card").count() >= 1 and "DeepSeek" in page.locator(".model-card").first.inner_text())
        page.screenshot(path=str(SHOTS / "cyber-02-models-desktop.png"))

        page.goto(BASE + f"/models/{model_id}", wait_until="networkidle")
        page.wait_for_selector(".detail-hero h1")
        wait_idle(page)
        check("模型详情页可打开", page.locator(".detail-hero h1").count() == 1)

        page.goto(BASE + "/benefits", wait_until="networkidle")
        page.wait_for_selector("#benefitFilters")
        wait_idle(page)
        check("福利列表加载", page.locator(".benefit-card").count() >= 1)
        page.select_option('#benefitFilters select[name="verification_level"]', "A")
        page.wait_for_url("**/benefits?**verification_level=A**")
        wait_idle(page)
        check("证据等级筛选 A 级生效", "verification_level=A" in page.url and page.locator(".benefit-card").count() >= 1)
        page.screenshot(path=str(SHOTS / "cyber-03-benefits-desktop.png"))

        page.goto(BASE + f"/benefits/{benefit_id}", wait_until="networkidle")
        page.wait_for_selector(".detail-hero h1")
        wait_idle(page)
        check("福利详情页标题正确", benefit_title in page.locator(".detail-hero h1").inner_text())
        page.click(".detail-hero [data-favorite]")
        check("收藏按钮切换为已收藏", page.locator(".detail-hero [data-favorite]").get_attribute("aria-pressed") == "true")
        page.click(".detail-hero [data-add-checklist]")
        page.wait_for_selector(".detail-hero [data-add-checklist].is-on", timeout=10000)
        check("加入清单按钮切换为已加入", "is-on" in (page.locator(".detail-hero [data-add-checklist]").get_attribute("class") or ""))
        page.click(".detail-hero button[data-copy]")
        page.wait_for_timeout(250)
        copied = page.evaluate("navigator.clipboard.readText()")
        check("复制摘要写入剪贴板", benefit_title in copied and "/benefits/" in copied, copied[:80])
        page.screenshot(path=str(SHOTS / "cyber-04-benefit-desktop.png"))

        page.goto(BASE + "/checklist", wait_until="networkidle")
        page.wait_for_selector(".check-item")
        wait_idle(page)
        check("我的清单显示收藏的福利", benefit_title in page.locator(".check-item").first.inner_text())
        step_count = page.locator("[data-check-step]").count()
        if step_count:
            page.locator("[data-check-step]").first.click()
            page.wait_for_selector(".check-item")
            page.wait_for_timeout(350)
            check("清单步骤可勾选", "已完成 1 /" in page.locator("main").inner_text())
        else:
            check("清单步骤可勾选（无步骤则跳过）", True)
        page.screenshot(path=str(SHOTS / "cyber-05-checklist-desktop.png"))

        # submit a clue
        claim = "https://docs.bigmodel.cn/cn/guide/start/model-overview?qa=" + str(TS)
        page.goto(BASE + "/submit", wait_until="networkidle")
        page.wait_for_selector("#submissionForm")
        page.fill("#subPlatform", "智谱 BigModel")
        # The importer de-duplicates by platform + title. Use a per-run model
        # label so repeated acceptance runs do not collide with an earlier
        # approved submission's pending benefit.
        page.fill("#subModel", f"GLM-4.7-Flash 验收{TS}")
        page.fill("#subUrl", claim)
        page.fill("#subEvidence", "https://docs.bigmodel.cn/cn/guide/start/model-overview")
        page.fill("#subDesc", "浏览器自动化验收线索：新用户注册后可体验免费模型，具体额度以官方页面为准。")
        page.fill("#subSteps", "打开官方文档\n查看免费模型列表\n按页面提示注册体验")
        page.fill("#subNote", "浏览器端到端验收")
        page.screenshot(path=str(SHOTS / "cyber-06-submit-desktop.png"))
        page.click("#submitBtn")
        page.wait_for_selector("#submissionResult .success-panel", timeout=15000)
        success_text = page.locator("#submissionResult").inner_text()
        m = re.search(r"sub-[A-Za-z0-9_-]+", success_text)
        check("提交线索成功并返回编号", bool(m), success_text[:120])
        sub_id = m.group(0)
        page.click("#submissionResult a[href^='/submit/status']")
        page.wait_for_url("**/submit/status?id=**")
        page.wait_for_selector(".info-grid")
        wait_idle(page)
        status_text = page.locator("main").inner_text()
        check("线索状态查询页显示编号与待处理状态", sub_id in status_text and "待处理" in status_text)
        check("状态查询页未出现 undefined", "undefined" not in status_text)
        page.screenshot(path=str(SHOTS / "cyber-07-status-desktop.png"))
        ctx.close()

        # ---------------- admin + import ----------------
        actx, apage = make_page(browser)
        apage.goto(BASE + "/admin", wait_until="networkidle")
        apage.wait_for_selector("#adminLoginForm")
        apage.fill("#adminTokenInput", TOKEN)
        apage.click("#adminLoginForm button[type=submit]")
        apage.wait_for_selector("#adminDashboard:not([hidden])", timeout=15000)
        apage.wait_for_selector("#adminBenefitList .admin-card")
        wait_idle(apage)
        check("管理台令牌登录成功", apage.locator("#adminDashboard").is_visible())
        check("管理台展示待核验福利", apage.locator("#adminBenefitList .admin-card").count() >= 1)
        apage.screenshot(path=str(SHOTS / "cyber-08-admin-desktop.png"))

        apage.click('[data-admin-tab="submissions"]')
        apage.wait_for_selector('[data-admin-panel="submissions"]:not([hidden])')
        sub_card = apage.locator(f'[data-submission-card="{sub_id}"]')
        sub_card.wait_for(state="visible", timeout=10000)
        check("管理台看到刚提交的用户线索", sub_card.count() == 1)
        sub_card.locator(".sub-note").fill("浏览器验收：证据链接与说明完整")
        sub_card.locator("[data-submission-approve]").click()
        # 通过后自动切到福利核验 tab；等待新待核验福利出现
        deadline = time.time() + 12
        tracked = None
        while time.time() < deadline:
            tracked = api_get(f"/api/submissions/{sub_id}")
            if tracked.get("created_benefit_id") or tracked.get("benefit_id"):
                break
            apage.wait_for_timeout(300)
        new_benefit_id = tracked.get("created_benefit_id") or tracked.get("benefit_id")
        check("用户线索通过后生成待核验福利", bool(new_benefit_id) and tracked.get("status") == "approved", str(tracked))
        card = apage.locator(f'#adminBenefitList .admin-card[data-benefit-card="{new_benefit_id}"]')
        card.wait_for(state="visible", timeout=10000)
        check("待核验队列出现新福利", card.count() == 1)
        card.locator(".admin-level").select_option("A")
        card.locator(".admin-evidence").fill("https://docs.bigmodel.cn/cn/guide/start/model-overview")
        card.locator(".admin-note").fill("浏览器验收：官方页面可核对")
        card.locator("[data-admin-approve]").click()
        deadline = time.time() + 12
        public_benefit = None
        while time.time() < deadline:
            public_benefit = api_get(f"/api/benefits/{new_benefit_id}")
            if public_benefit.get("status") == "active":
                break
            apage.wait_for_timeout(300)
        check("福利核验通过后进入有效列表", public_benefit.get("status") == "active" and public_benefit.get("verification_level") == "A", str(public_benefit.get("status")))

        # import flow
        apage.click('[data-admin-tab="import"]')
        apage.wait_for_selector('[data-admin-panel="import"]:not([hidden])')
        import_name = f"浏览器验收 · DeepSeek 免费 Tokens {TS}"
        item = {
            "name": import_name, "model": "DeepSeek", "platform": "DeepSeek 开放平台",
            "claim_url": f"https://api-docs.deepseek.com/quick_start/pricing?qa={TS}",
            "description": "自动化验收导入线索：新用户可获得免费 Tokens，具体额度以官方页面为准。",
            "evidence_url": "https://api-docs.deepseek.com/quick_start/pricing",
            "quota_text": "免费 Tokens 体验额度", "updated_at": "2026-12-17",
        }
        apage.fill("#importSourceName", "浏览器验收导入")
        apage.fill("#importContent", json.dumps([item], ensure_ascii=False))
        apage.click("#adminImportForm button[type=submit]")
        apage.wait_for_selector("#adminPreviewList .preview-item", timeout=15000)
        check("导入预览解析成功", "共 1 条" in apage.locator("#adminPreviewSummary").inner_text())
        check("导入预览匹配平台与模型", "DeepSeek 开放平台" in apage.locator("#adminPreviewList").inner_text() and "deepseek" in apage.locator("#adminPreviewList").inner_text())
        apage.screenshot(path=str(SHOTS / "cyber-09-admin-import-preview.png"))
        apage.once("dialog", lambda dialog: dialog.accept())
        apage.click("#adminCommitBtn")
        apage.wait_for_selector("#adminBenefitList .admin-card:has-text('" + import_name + "')", timeout=15000)
        check("导入写入待核验队列并可回查", apage.locator("#adminBenefitList .admin-card").filter(has_text=import_name).count() == 1)
        apage.screenshot(path=str(SHOTS / "cyber-10-admin-import-committed.png"))
        actx.close()

        # ---------------- mobile ----------------
        mctx, mpage = make_page(browser, mobile=True)
        mpage.goto(BASE + "/", wait_until="networkidle")
        mpage.wait_for_selector(".hero h1")
        wait_idle(mpage)
        check("移动端首页无横向溢出", overflow(mpage) <= 1, str(overflow(mpage)))
        check("移动端显示菜单按钮", mpage.locator("#menuBtn").is_visible())
        mpage.click("#menuBtn")
        check("移动端导航菜单可展开", mpage.locator("#mobile-panel").is_visible() and mpage.locator("#mobile-panel .nav-link").count() >= 5)
        mpage.keyboard.press("Escape")
        mpage.wait_for_timeout(150)
        mpage.screenshot(path=str(SHOTS / "cyber-11-mobile-home.png"))

        mpage.goto(BASE + "/models", wait_until="networkidle")
        mpage.wait_for_selector(".model-card")
        wait_idle(mpage)
        check("移动端模型库无横向溢出", overflow(mpage) <= 1, str(overflow(mpage)))

        mpage.goto(BASE + f"/benefits/{benefit_id}", wait_until="networkidle")
        mpage.wait_for_selector(".detail-hero h1")
        wait_idle(mpage)
        check("移动端福利详情无横向溢出", overflow(mpage) <= 1, str(overflow(mpage)))
        mpage.screenshot(path=str(SHOTS / "cyber-12-mobile-benefit.png"))

        mpage.goto(BASE + "/submit", wait_until="networkidle")
        mpage.wait_for_selector("#submissionForm")
        wait_idle(mpage)
        check("移动端提交表单无横向溢出", overflow(mpage) <= 1, str(overflow(mpage)))
        mpage.screenshot(path=str(SHOTS / "cyber-13-mobile-submit.png"))
        mctx.close()

        browser.close()

    check("浏览器 console 无报错", len(console_errors) == 0, " | ".join(console_errors[:3]))
    check("浏览器无未捕获异常", len(page_errors) == 0, " | ".join(page_errors[:3]))
    passed = sum(1 for _, status in checks if status == "PASS")
    print(f"\n==== {passed}/{len(checks)} checks passed; console_errors={len(console_errors)} page_errors={len(page_errors)} ====")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except AssertionError as exc:
        print("ACCEPTANCE FAILED:", exc)
        print(f"checks recorded: {len(checks)}; console_errors={console_errors[:5]}; page_errors={page_errors[:5]}")
        sys.exit(1)
