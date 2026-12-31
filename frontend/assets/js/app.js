/* SPA shell: header, footer, router, page mounting and global binders. */
import { api, escapeHtml as esc, parseQuery, navigate, debounce, safeUrl } from "./api.js";
import {
  icon, brandMark, toast, closeModal, bindStandardActions, bindChecklistActions, bindCompareActions,
  bindExternalLinks, closeModal as closeAnyModal,
} from "./ui.js";
import {
  state, setLabels, homeView, modelsView, modelDetailView, benefitsView, benefitDetailView,
  activitiesView, changesView, guidesView, guideCenterView, checklistView, submitView, submissionStatusView,
  aboutView, privacyView, radarView, walletView, compareView, notFoundView,
  bindGenericCopy, bindChecklistView, bindSubmissionView, bindStatusView, bindFilterForm,
  bindWalletView, bindCompareView, bindCharacterTalk, bindDetailTabs,
} from "./views.js";
import {
  profilesView, profileDetailView, modelCompareView, leaderboardView,
  bindProfilesList, bindProfileDetail, bindModelCompare, bindLeaderboardView,
} from "./profiles.js";
import { initLiquidUI, decorateLiquid } from "./liquid.js";
import { destroyCharacterInteractions } from "./characters/interactions.js";

const NAV = [
  { href: "/models", label: "模型库", key: "models", icon: "layers" },
  { href: "/profiles", label: "模型档案", key: "profiles", icon: "book" },
  { href: "/model-compare", label: "模型对比", key: "model-compare", icon: "compare" },
  { href: "/leaderboard", label: "全球榜单", key: "leaderboard", icon: "trophy" },
  { href: "/benefits", label: "免费福利", key: "benefits", icon: "egg" },
  { href: "/free-api", label: "免费 API", key: "free-api", icon: "spark" },
  { href: "/guides", label: "攻略中心", key: "guides", icon: "quote" },
  { href: "/calendar", label: "活动日历", key: "activities", icon: "clock" },
  { href: "/radar", label: "额度雷达", key: "radar", icon: "sliders" },
  { href: "/checklist", label: "我的蛋篮", key: "checklist", icon: "basket" },
];

const MOBILE_DOCK = [
  { href: "/", label: "首页", key: "home", icon: "egg" },
  { href: "/models", label: "模型库", key: "models", icon: "layers" },
  { href: "/benefits", label: "福利", key: "benefits", icon: "basket" },
  { href: "/leaderboard", label: "榜单", key: "leaderboard", icon: "trophy" },
  { href: "/checklist", label: "我的", key: "checklist", icon: "bookmark" },
];


const ROUTES = [
  { re: /^\/$/, view: () => homeView(), title: "赛博鸡蛋篮子｜国产大模型免费福利地图" },
  { re: /^\/models\/?$/, view: (m, q) => modelsView(), title: "模型库｜赛博鸡蛋篮子" },
  { re: /^\/models\/([^/]+)\/?$/, view: (m) => modelDetailView(decodeURIComponent(m[1])), title: "模型篮子｜赛博鸡蛋篮子" },
  { re: /^\/profiles\/?$/, view: () => profilesView(), title: "模型技术档案｜赛博鸡蛋篮子" },
  { re: /^\/profiles\/(\d+)\/?$/, view: (m) => profileDetailView(m[1]), title: "模型档案｜赛博鸡蛋篮子" },
  { re: /^\/model-compare\/?$/, view: () => modelCompareView(), title: "模型技术对比｜赛博鸡蛋篮子" },
  { re: /^\/leaderboard\/?$/, view: () => leaderboardView(), title: "全球模型榜｜赛博鸡蛋篮子" },
  { re: /^\/benefits\/?$/, view: () => benefitsView(), title: "免费福利｜赛博鸡蛋篮子" },
  { re: /^\/benefits\/([^/]+)\/?$/, view: (m) => benefitDetailView(decodeURIComponent(m[1])), title: "福利详情｜赛博鸡蛋篮子" },
  { re: /^\/free-api\/?$/, view: () => benefitsView(), title: "免费 API｜赛博鸡蛋篮子" },
  { re: /^\/free-trials\/?$/, view: () => benefitsView(), title: "免费体验｜赛博鸡蛋篮子" },
  { re: /^\/guides\/?$/, view: () => guideCenterView(), title: "攻略中心｜赛博鸡蛋篮子" },
  { re: /^\/how-to-play\/?$/, view: () => guidesView(), title: "玩法介绍｜赛博鸡蛋篮子" },
  { re: /^\/radar\/?$/, view: () => radarView(), title: "额度雷达｜赛博鸡蛋篮子" },
  { re: /^\/wallet\/?$/, view: () => walletView(), title: "额度钱包｜赛博鸡蛋篮子" },
  { re: /^\/compare\/?$/, view: () => compareView(), title: "福利对比｜赛博鸡蛋篮子" },
  { re: /^\/(calendar|activities)\/?$/, view: () => activitiesView(), title: "活动日历｜赛博鸡蛋篮子" },
  { re: /^\/changes\/?$/, view: () => changesView(), title: "更新现场｜赛博鸡蛋篮子" },
  { re: /^\/checklist\/?$/, view: () => checklistView(), title: "我的蛋篮｜赛博鸡蛋篮子" },
  { re: /^\/submit\/status\/?$/, view: () => submissionStatusView(), title: "线索状态查询｜赛博鸡蛋篮子" },
  { re: /^\/submit\/?$/, view: () => submitView(), title: "提交线索｜赛博鸡蛋篮子" },
  { re: /^\/about\/?$/, view: () => aboutView(), title: "关于本站｜赛博鸡蛋篮子" },
  { re: /^\/privacy\/?$/, view: () => privacyView(), title: "隐私与免责声明｜赛博鸡蛋篮子" },
];

let routeSeq = 0;
let currentNav = "home";
let lastPath = location.pathname;

function currentKey(path) {
  if (path === "/models" || path.startsWith("/models/")) return "models";
  if (path.startsWith("/profiles")) return "profiles";
  if (path.startsWith("/model-compare")) return "model-compare";
  if (path.startsWith("/leaderboard")) return "leaderboard";
  if (path === "/benefits" || path.startsWith("/benefits/")) return "benefits";
  if (path === "/free-api" || path === "/free-trials") return path === "/free-api" ? "free-api" : "benefits";
  if (path === "/guides" || path === "/how-to-play") return "guides";
  if (path === "/radar") return "radar";
  if (path === "/compare") return "benefits";
  if (path.startsWith("/activities") || path.startsWith("/changes") || path.startsWith("/calendar")) return "activities";
  if (path.startsWith("/checklist") || path.startsWith("/wallet")) return "checklist";
  return "home";
}

function renderHeader() {
  const header = document.getElementById("site-header");
  const q = parseQuery().q || "";
  header.innerHTML = `<div class="header-inner">
    <a class="brand" href="/" data-link aria-label="赛博鸡蛋篮子 首页">${brandMark()}<span class="brand-text"><span class="brand-name">赛博鸡蛋篮子</span><span class="brand-en">Cyber Egg Basket</span></span></a>
    <nav class="site-nav" id="dockNav" aria-label="主导航">
      <span class="nav-pill" aria-hidden="true"></span>
      ${NAV.map((item) => `<a class="nav-link ${currentNav === item.key ? "is-active" : ""}" href="${item.href}" data-link aria-label="${item.label}" title="${item.label}">${icon(item.icon)}<span class="nav-tip" aria-hidden="true">${item.label}</span></a>`).join("")}
    </nav>
    <div class="header-actions">
      <form class="header-search" id="headerSearchForm" role="search">
        ${icon("search")}<input id="headerSearchInput" name="q" type="search" value="${esc(q)}" placeholder="搜福利 / 模型 / 平台" aria-label="全站搜索" autocomplete="off">
      </form>
      <button class="icon-btn more-btn" id="moreBtn" type="button" aria-label="更多入口" aria-haspopup="true" aria-expanded="false" aria-controls="moreMenu">${icon("list")}<span class="more-btn__text">更多</span></button>
      <button class="icon-btn theme-btn" type="button" data-theme-toggle aria-label="切换界面配色" aria-haspopup="true" aria-expanded="false" title="界面配色">${icon("palette")}</button>
      <button class="icon-btn menu-btn" id="menuBtn" type="button" aria-label="打开导航菜单" aria-expanded="false" aria-controls="mobile-panel">${icon("menu")}</button>
    </div>
  </div>
  <div class="more-menu" id="moreMenu" role="menu" aria-label="更多入口" hidden>
    <a class="more-menu__item" role="menuitem" href="/free-trials" data-link>${icon("eye")}<span>免费体验</span></a>
    <a class="more-menu__item" role="menuitem" href="/wallet" data-link>${icon("lock")}<span>额度钱包</span></a>
    <a class="more-menu__item" role="menuitem" href="/compare" data-link>${icon("compare")}<span>福利对比</span></a>
    <span class="more-menu__sep" role="separator"></span>
    <a class="more-menu__item" role="menuitem" href="/submit" data-link>${icon("plus")}<span>提交线索</span></a>
    <a class="more-menu__item" role="menuitem" href="/about" data-link>${icon("info")}<span>关于本站</span></a>
  </div>`;
  const form = document.getElementById("headerSearchForm");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = document.getElementById("headerSearchInput").value.trim();
    navigate("/benefits" + (value ? `?q=${encodeURIComponent(value)}` : ""));
  });
  const menuBtn = document.getElementById("menuBtn");
  menuBtn.addEventListener("click", () => togglePanel());
  bindMoreMenu();
  bindHeaderSearchShortcut();
}

function toggleMore(force) {
  const menu = document.getElementById("moreMenu");
  const btn = document.getElementById("moreBtn");
  if (!menu || !btn) return;
  const open = force ?? menu.hidden;
  menu.hidden = !open;
  btn.setAttribute("aria-expanded", String(open));
  btn.classList.toggle("is-open", open);
  if (open) menu.querySelector(".more-menu__item")?.focus({ preventScroll: true });
}

function bindMoreMenu() {
  const btn = document.getElementById("moreBtn");
  if (!btn || btn.dataset.bound) return;
  btn.dataset.bound = "1";
  btn.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    toggleMore();
  });
  document.addEventListener("click", (event) => {
    const menu = document.getElementById("moreMenu");
    if (!menu || menu.hidden) return;
    if (event.target.closest("#moreMenu") || event.target.closest("#moreBtn")) return;
    toggleMore(false);
  });
  document.addEventListener("keydown", (event) => {
    const menu = document.getElementById("moreMenu");
    if (event.key === "Escape" && menu && !menu.hidden) {
      toggleMore(false);
      document.getElementById("moreBtn")?.focus({ preventScroll: true });
    }
  });
}

function renderMobileDock() {
  if (document.getElementById("dockNavMobile")) return;
  const dock = document.createElement("nav");
  dock.id = "dockNavMobile";
  dock.className = "mobile-dock";
  dock.setAttribute("aria-label", "快捷导航");
  dock.innerHTML = `<span class="nav-pill" aria-hidden="true"></span>${MOBILE_DOCK.map((item) => `<a class="nav-link ${currentNav === item.key ? "is-active" : ""}" href="${item.href}" data-link aria-label="${item.label}">${icon(item.icon)}<span class="nav-text">${item.label}</span></a>`).join("")}`;
  const modalRoot = document.getElementById("modal-root");
  if (modalRoot?.parentNode) modalRoot.parentNode.insertBefore(dock, modalRoot);
  else document.body.appendChild(dock);
}


function togglePanel(force) {
  const panel = document.getElementById("mobile-panel");
  const menuBtn = document.getElementById("menuBtn");
  const open = force ?? panel.hidden;
  panel.hidden = !open;
  menuBtn?.setAttribute("aria-expanded", String(open));
  if (open) {
    panel.innerHTML = `<div class="mobile-panel__search"><form class="header-search" id="panelSearch">${icon("search")}<input name="q" type="search" placeholder="搜索福利 / 模型" aria-label="搜索"></form></div>
      ${NAV.map((item) => `<a class="nav-link ${currentNav === item.key ? "is-active" : ""}" href="${item.href}" data-link>${item.label}</a>`).join("")}
      <a class="nav-link" href="/free-trials" data-link>免费体验</a>
      <a class="nav-link" href="/wallet" data-link>额度钱包</a>
      <a class="nav-link" href="/submit" data-link>提交线索</a>
      <a class="nav-link" href="/about" data-link>关于本站</a>`;
    panel.querySelector("#panelSearch").addEventListener("submit", (event) => {
      event.preventDefault();
      const value = event.target.querySelector("input").value.trim();
      togglePanel(false);
      navigate("/benefits" + (value ? `?q=${encodeURIComponent(value)}` : ""));
    });
  }
}

function renderFooter() {
  const footer = document.getElementById("site-footer");
  footer.innerHTML = `<div class="container">
    <div class="footer-grid">
      <div class="footer-brand">
        <a class="brand" href="/" data-link>${brandMark()}<span class="brand-text"><span class="brand-name">赛博鸡蛋篮子</span><span class="brand-en">Cyber Egg Basket</span></span></a>
        <p>国产大模型免费福利地图。先看证据、硬约束与有效期，再决定要不要把这枚鸡蛋放进篮子。</p>
        <p class="kofi-note mt-12">信息整理与核验状态展示工具，不提供 API 中转、代充、代注册或额度转售。所有福利以平台官方页面为准。</p>
      </div>
      <div class="footer-col"><h4>找福利</h4><a href="/models" data-link>模型库</a><a href="/profiles" data-link>技术档案</a><a href="/model-compare" data-link>模型对比</a><a href="/leaderboard" data-link>全球榜单</a><a href="/benefits" data-link>有效福利</a><a href="/free-api" data-link>免费 API</a><a href="/free-trials" data-link>免费体验</a><a href="/calendar" data-link>活动日历</a><a href="/changes" data-link>更新现场</a></div>
      <div class="footer-col"><h4>我的篮子</h4><a href="/checklist" data-link>我的蛋篮</a><a href="/wallet" data-link>额度钱包</a><a href="/compare" data-link>福利对比</a><a href="/submit" data-link>提交线索</a><a href="/submit/status" data-link>线索状态查询</a><a href="/benefits?status=pending" data-link>待核验线索</a></div>
      <div class="footer-col"><h4>规则与边界</h4><a href="/guides" data-link>攻略中心</a><a href="/how-to-play" data-link>玩法介绍</a><a href="/radar" data-link>额度雷达</a><a href="/about" data-link>关于本站</a><a href="/privacy" data-link>隐私与免责声明</a><a href="/admin">管理员入口</a></div>
    </div>
    <div class="footer-bottom">
      <p>科普与信息整理工具，不构成领取成功、额度到账或持续可用的保证；不评价模型能力、安全性或合规性。请勿向任何人提供你的账号密码、短信验证码或 API Key。</p>
      <span>© ${new Date().getFullYear()} Cyber Egg Basket</span>
    </div>
  </div>`;
}

function bindHeaderSearchShortcut() {
  if (window.__eggShortcutBound) return;
  window.__eggShortcutBound = true;
  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
    if (event.key === "/" && !typing) {
      event.preventDefault();
      const input = document.getElementById("headerSearchInput");
      if (input) { input.focus(); input.select(); }
    }
    if (event.key === "Escape") {
      const panel = document.getElementById("mobile-panel");
      if (panel && !panel.hidden) togglePanel(false);
    }
  });
}

function matchRoute(path) {
  for (const route of ROUTES) {
    const m = path.match(route.re);
    if (m) return { route, m };
  }
  return null;
}

function updateActiveNav(path) {
  currentNav = currentKey(path);
  document.querySelectorAll(".site-nav .nav-link, #mobile-panel .nav-link, #dockNavMobile .nav-link").forEach((el) => {
    const href = el.getAttribute("href") || "";
    const active = currentKey(href.split("?")[0]) === currentNav;
    el.classList.toggle("is-active", active);
    if (active) el.setAttribute("aria-current", "page"); else el.removeAttribute("aria-current");
  });
  document.dispatchEvent(new CustomEvent("egg:nav-change"));
}

function setMeta(title, description = "") {
  document.title = title;
  if (description) {
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", description);
  }
}

export async function renderRoute({ path = location.pathname, query = location.search } = {}) {
  /* /characters 角色大厅已取消：深链重定向到对应模型专区 */
  if (path === "/characters" || path.startsWith("/characters/")) {
    const seg = decodeURIComponent((path.split("/")[2] || "").trim());
    const target = seg ? `/models/${encodeURIComponent(seg)}` : "/models";
    history.replaceState({}, "", target);
    return renderRoute({ path: target, query });
  }
  const seq = ++routeSeq;
  destroyCharacterInteractions();
  lastPath = path;
  closeModal(); togglePanel(false); toggleMore(false);
  updateActiveNav(path);
  const app = document.getElementById("app");
  const found = matchRoute(path);
  app.setAttribute("aria-busy", "true");
  app.innerHTML = `<div class="boot-screen"><span class="boot-spinner" aria-hidden="true"></span><p>正在整理篮子…</p></div>`;
  try {
    let html, title;
    if (!found) { html = await notFoundView(); title = "页面未找到｜赛博鸡蛋篮子"; }
    else { html = await found.route.view(found.m, query); title = found.route.title; }
    if (seq !== routeSeq) return;
    app.innerHTML = html;
    setMeta(title);
    app.removeAttribute("aria-busy");
    bindPage(path, found);
    decorateLiquid(app);
    app.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  } catch (error) {
    if (seq !== routeSeq) return;
    app.removeAttribute("aria-busy");
    const message = error?.message || "加载失败，请稍后重试。";
    if (error?.status === 404) {
      app.innerHTML = await notFoundView(); setMeta("页面未找到｜赛博鸡蛋篮子");
    } else {
      app.innerHTML = `<div class="container"><div class="glass panel error-panel" role="alert"><span class="eyebrow">加载遇到问题</span><h2>篮子暂时没提上来</h2><p class="muted">${esc(message)}</p><div class="row gap-8 wrap mt-16"><button class="btn btn--primary" type="button" id="retryRoute">${icon("refresh")} 重新加载</button><a class="btn btn--ghost" href="/" data-link>回首页</a></div></div></div>`;
      document.getElementById("retryRoute")?.addEventListener("click", () => renderRoute());
    }
  }
}

function bindPage(path, found) {
  // common component actions
  bindStandardActions();
  bindChecklistActions();
  bindCompareActions();
  bindGenericCopy();
  bindCharacterTalk();
  bindDetailTabs();
  const form = document.querySelector("#benefitFilters, #modelFilters");
  const filterPath = path.startsWith("/models") ? "/models"
    : path.startsWith("/free-api") ? "/free-api"
      : path.startsWith("/free-trials") ? "/free-trials" : "/benefits";
  if (form) bindFilterForm(form, filterPath);

  if (path === "/checklist" || path === "/checklist/") bindChecklistView();
  if (path === "/wallet" || path === "/wallet/") bindWalletView();
  if (path === "/compare" || path === "/compare/") bindCompareView();
  if (path === "/profiles" || path === "/profiles/") bindProfilesList();
  if (/^\/profiles\/\d+\/?$/.test(path)) bindProfileDetail();
  if (path === "/model-compare" || path === "/model-compare/") bindModelCompare();
  if (path === "/leaderboard" || path === "/leaderboard/") bindLeaderboardView();
  if (path === "/submit" || path === "/submit/") bindSubmissionView(document);
  if (path.startsWith("/submit/status")) bindStatusView();
  if (/^\/benefits\/[^/]+\/?$/.test(path)) {
    bindExternalLinks(document, () => document.querySelector(".detail-hero h1")?.textContent || "官方页面", () => "领取、注册与实名都将在平台官方页面完成。");
    const bar = document.getElementById("mobileActionBar");
    const side = document.querySelector(".detail-side");
    if (bar && side) {
      const io = new IntersectionObserver((entries) => {
        bar.classList.toggle("is-visible", !entries[0].isIntersecting);
      }, { threshold: 0.05, rootMargin: "0px 0px -40px 0px" });
      io.observe(side);
    }
  }
  if (/^\/models\/[^/]+\/?$/.test(path)) {
    bindExternalLinks(document, (id, el) => el?.dataset?.benefitTitle || document.querySelector(".detail-hero h1")?.textContent || "官方页面", () => "领取、注册与实名都将在平台官方页面完成。");
  }
  if (path.startsWith("/changes")) {
    const sel = document.getElementById("changeTypeFilter");
    if (sel) sel.addEventListener("change", () => navigate("/changes" + (sel.value === "all" ? "" : `?type=${encodeURIComponent(sel.value)}`)));
  }
}

function interceptLinks() {
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const a = event.target.closest("a[href]");
    if (!a) return;
    if (a.target === "_blank" || a.hasAttribute("download") || a.dataset.external) return;
    const raw = a.getAttribute("href");
    if (!raw || raw.startsWith("#") || raw.startsWith("mailto:") || raw.startsWith("tel:") || raw.startsWith("javascript:")) return;
    let url;
    try { url = new URL(a.href, location.origin); } catch { return; }
    if (url.origin !== location.origin) return;
    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/static/") || url.pathname.startsWith("/docs") || url.pathname.startsWith("/openapi") || url.pathname === "/admin") return;
    event.preventDefault();
    if (url.pathname + url.search === location.pathname + location.search) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const opts = { replace: false };
    navigate(url.pathname + url.search + url.hash, opts);
  });
}

async function boot() {
  try {
    const config = await api.get("/api/config");
    state.config = config;
    setLabels(config.labels);
  } catch (error) {
    // The shell still works with fallback labels; pages will surface their own errors.
    console.warn("config load failed", error?.message);
  }
  renderHeader();
  renderFooter();
  renderMobileDock();
  document.body.classList.add("has-dock");
  initLiquidUI();
  interceptLinks();
  window.addEventListener("popstate", () => renderRoute());
  document.addEventListener("visibilitychange", closeAnyModal);
  await renderRoute();
}

boot();
