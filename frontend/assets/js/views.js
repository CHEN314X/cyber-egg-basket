/* All page views. Every view returns HTML; app.js mounts it and binds events. */
import {
  api, store, escapeHtml as esc, parseQuery, formatDate, countdownText, fmtNumber,
  quotaShort, safeUrl, navigate, debounce, requirementSummary,
} from "./api.js";
import {
  icon, brandMark, eggSvg, levelBadge, levelLabel, statusBadge, platformDot, modelCard,
  benefitCard, activityCard, changeItem, emptyState, favoriteButton, checklistButton, compareButton,
  bindStandardActions, bindChecklistActions, bindExternalLinks, confirmModal, externalModal,
  toast, openModal, closeModal, requirementPills, fmt, plainQuota, scrollTop,
} from "./ui.js";
import { characterPortraitFor, CHARACTERS, PORTRAIT_NO_LEFT_FADE } from "./characters/config.js";
import { initCharacterInteractions } from "./characters/interactions.js";

const LABELS_FALLBACK = {
  resource_types: { free_api: "API 免费额度", free_trial: "网页 / App 免费体验", open_source_tool: "开源工具（不提供额度）", cloud_credit: "云资源代金券" },
  free_types: { new_user_quota: "新用户额度", daily_free_quota: "每日免费额度", permanent_free: "长期免费模型", limited_time_activity: "限时活动", invite_reward: "邀请奖励", student: "学生认证", points_task: "积分 / 任务", import_review: "暂未核实" },
  verification_levels: { A: "A 级 · 官方页面或官方文档", B: "B 级 · 官方入口线索", C: "C 级 · 社区线索 / 未核验" },
  provider_types: { vendor_official: "模型厂商官方", third_party: "第三方平台", community: "社区线索" },
};

export function setLabels(labels) { state.labels = labels || LABELS_FALLBACK; }
export const state = { labels: LABELS_FALLBACK, config: null };

function label(group, key) { return state.labels?.[group]?.[key] || key || "未注明"; }
function option(value, text, current) { return `<option value="${esc(value)}" ${String(current ?? "") === String(value) ? "selected" : ""}>${esc(text)}</option>`; }
function optionsFrom(obj, current, allText = "全部") {
  return [option("", allText, current), ...Object.entries(obj || {}).map(([k, v]) => option(k, v, current))].join("");
}
function crumbs(items) {
  return `<nav class="breadcrumb" aria-label="面包屑">${items.map((item, i) => `${i ? '<span class="sep">/</span>' : ""}${item.href ? `<a href="${esc(item.href)}" data-link>${esc(item.label)}</a>` : `<span>${esc(item.label)}</span>`}`).join("")}</nav>`;
}
function queryUrl(path, params = {}) {
  const url = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== "" && v !== undefined && v !== null) url.set(k, String(v)); });
  const qs = url.toString();
  return qs ? `${path}?${qs}` : path;
}
function pager(base, query, data) {
  if (!data.pages || data.pages <= 1) return "";
  const prev = Math.max(1, data.page - 1), next = Math.min(data.pages, data.page + 1);
  return `<nav class="pagination" aria-label="分页">
    ${data.page > 1 ? `<a class="btn btn--ghost btn--sm" href="${queryUrl(base, { ...query, page: prev })}" data-link>${icon("chevronLeft")} 上一页</a>` : `<button class="btn btn--ghost btn--sm" disabled>${icon("chevronLeft")} 上一页</button>`}
    <span>第 ${data.page} / ${data.pages} 页 · 共 ${data.total} 条</span>
    ${data.page < data.pages ? `<a class="btn btn--ghost btn--sm" href="${queryUrl(base, { ...query, page: next })}" data-link>下一页 ${icon("chevronRight")}</a>` : `<button class="btn btn--ghost btn--sm" disabled>下一页 ${icon("chevronRight")}</button>`}
  </nav>`;
}
function sectionHead(kicker, title, desc = "", moreHref = "", moreText = "查看全部") {
  return `<div class="section-head"><div><span class="eyebrow">${esc(kicker)}</span><h2>${title}</h2>${desc ? `<p>${desc}</p>` : ""}</div>${moreHref ? `<a class="btn btn--quiet" href="${esc(moreHref)}" data-link>${esc(moreText)} ${icon("arrowRight")}</a>` : ""}</div>`;
}
function searchBox(id, value, placeholder = "搜索模型、平台、福利或额度…") {
  return `<div class="search-field">${icon("search")}<input id="${id}" type="search" name="q" value="${esc(value || "")}" placeholder="${esc(placeholder)}" autocomplete="off" aria-label="搜索"></div>`;
}
function daysLeft(value) {
  if (!value) return null;
  const raw = String(value);
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw + "T23:59:59" : raw);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / 86400000);
}

/* ------------------------------------------------------------------------- home */
function basketArt() {
  return `<svg class="basket-art" viewBox="0 0 480 380" role="img" aria-label="装着几枚鸡蛋的篮子插画">
    <defs>
      <linearGradient id="basketBody" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b88a4f"/><stop offset=".5" stop-color="#8a6034"/><stop offset="1" stop-color="#5e3d20"/></linearGradient>
      <linearGradient id="basketRim" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f0cf96"/><stop offset="1" stop-color="#a17445"/></linearGradient>
      <radialGradient id="eggA" cx=".35" cy=".25" r=".9"><stop stop-color="#fff7dc"/><stop offset=".55" stop-color="#ffd783"/><stop offset="1" stop-color="#dfa33c"/></radialGradient>
      <radialGradient id="eggB" cx=".35" cy=".25" r=".9"><stop stop-color="#f5fbff"/><stop offset=".55" stop-color="#cfe6f0"/><stop offset="1" stop-color="#91b3c3"/></radialGradient>
      <radialGradient id="eggC" cx=".35" cy=".25" r=".9"><stop stop-color="#fff4ea"/><stop offset=".55" stop-color="#f2c7ac"/><stop offset="1" stop-color="#bd8b72"/></radialGradient>
      <filter id="softBlur"><feGaussianBlur stdDeviation="16"/></filter>
      <pattern id="weave" width="28" height="22" patternUnits="userSpaceOnUse"><path d="M0 0h28M0 22h28M14 0v22" stroke="rgba(37,20,8,.28)" stroke-width="2" fill="none"/><path d="M0 11h28" stroke="rgba(255,233,201,.13)" stroke-width="1"/></pattern>
    </defs>
    <ellipse cx="240" cy="340" rx="165" ry="22" fill="rgba(0,0,0,.55)" filter="url(#softBlur)"/>
    <circle cx="355" cy="120" r="52" fill="rgba(255,209,102,.15)"/>
    <ellipse cx="240" cy="210" rx="130" ry="72" fill="rgba(255,197,92,.16)" filter="url(#softBlur)"/>
    <!-- eggs -->
    <g transform="translate(153 128) rotate(-16)"><ellipse rx="37" ry="50" fill="url(#eggB)"/><ellipse cx="-10" cy="-19" rx="10" ry="16" fill="rgba(255,255,255,.55)" transform="rotate(-20 -10 -19)"/><path d="M-7 14c8 5 19 4 26-3" stroke="rgba(23,43,56,.35)" stroke-width="2" fill="none" stroke-linecap="round"/></g>
    <g transform="translate(242 95) rotate(4)"><ellipse rx="41" ry="55" fill="url(#eggA)"/><ellipse cx="-12" cy="-21" rx="11" ry="18" fill="rgba(255,255,255,.6)" transform="rotate(-12 -12 -21)"/></g>
    <g transform="translate(328 140) rotate(18)"><ellipse rx="35" ry="47" fill="url(#eggC)"/><ellipse cx="-9" cy="-18" rx="9" ry="15" fill="rgba(255,255,255,.5)" transform="rotate(-18 -9 -18)"/></g>
    <!-- handle -->
    <path d="M122 205C124 74 356 74 358 205" fill="none" stroke="url(#basketRim)" stroke-width="17" stroke-linecap="round"/>
    <path d="M126 198C136 88 344 88 354 198" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="3" stroke-linecap="round"/>
    <!-- basket -->
    <path d="M84 196h312l-34 122c-3 13-14 22-28 22H146c-14 0-25-9-28-22z" fill="url(#basketBody)"/>
    <path d="M84 196h312l-34 122c-3 13-14 22-28 22H146c-14 0-25-9-28-22z" fill="url(#weave)" opacity=".85"/>
    <rect x="70" y="180" width="340" height="38" rx="19" fill="url(#basketRim)"/>
    <rect x="82" y="188" width="316" height="9" rx="5" fill="rgba(255,255,255,.28)"/>
    <path d="M117 226c22 72 28 100 38 103M180 226c11 76 13 104 16 112M243 226c2 80 2 106 3 112M306 226c-7 76-11 102-19 112M363 226c-17 70-24 94-35 100" stroke="rgba(40,22,8,.32)" stroke-width="3" fill="none" stroke-linecap="round"/>
    <ellipse cx="157" cy="193" rx="17" ry="4" fill="rgba(255,255,255,.25)"/>
    <ellipse cx="322" cy="191" rx="14" ry="3.5" fill="rgba(0,0,0,.16)"/>
  </svg>`;
}

export async function homeView() {
  const data = await api.get("/api/home");
  const s = data.stats || {};
  const featured = data.featured_benefits || [];
  const models = data.featured_models || [];
  return `<div class="container">
    <section class="hero">
      <div class="hero-grid">
        <div class="hero-copy">
          <span class="eyebrow">${icon("egg")} 国产大模型免费福利地图 · 先看证据再领取</span>
          <h1 class="hero-title">先看<span>篮子</span>，<br>再领<em>鸡蛋</em>。</h1>
          <p class="hero-sub">国产大模型免费 API、Tokens、代金券与网页体验入口，逐条标注证据等级、额度有效期、实名/绑卡条件和最近变化。篮子能装多少，不只听平台宣传。</p>
          <div class="hero-actions">
            <a class="btn btn--primary btn--lg" href="/benefits" data-link data-magnetic>${icon("basket")} 去领免费鸡蛋 ${icon("arrowRight")}</a>
            <a class="btn btn--ghost btn--lg" href="/models" data-link>${icon("search")} 找模型福利</a>
          </div>
          <div class="hero-proof">
            <span><i class="dot"></i>${fmtNumber(s.benefits_active)} 项有效福利</span>
            <span><i class="dot"></i>${fmtNumber(s.verified_a)} 项 A 级核验 / ${fmtNumber(s.verified_b)} 项 B 级</span>
            <span><i class="dot"></i>${fmtNumber(s.pending)} 条待核验线索单独标注</span>
            <span><i class="dot"></i>${fmtNumber(s.benefits_expired)} 项已标记失效</span>
          </div>
          <div class="hero-note">${icon("shield")} 我们只做信息整理与证据展示：不代注册、不代领、不中转 API，也不会向你索取手机号、验证码、密码或 API Key。</div>
        </div>
        <div class="hero-visual">
          <div class="basket-stage">
            ${basketArt()}
            <div class="basket-caption">
              <span class="basket-caption__egg">${eggSvg()}</span>
              <div><strong>${fmtNumber(s.benefits_active)} 枚已核实的鸡蛋</strong><span>${fmtNumber(s.benefits_pending)} 枚线索蛋 · ${fmtNumber(s.benefits_expired)} 枚过期蛋单列</span></div>
            </div>
          </div>
        </div>
      </div>
      <div class="stat-strip glass" aria-label="站内收录概览">
        <div class="stat-cell stat-cell--accent"><strong>${fmtNumber(s.benefits_active)}</strong><span>有效福利（只统计已核验）</span></div>
        <div class="stat-cell"><strong>${fmtNumber(s.api_active)}</strong><span>有效 API 免费额度</span></div>
        <div class="stat-cell"><strong>${fmtNumber(s.models)}</strong><span>收录国产模型</span></div>
        <div class="stat-cell"><strong>${fmtNumber(s.platforms)}</strong><span>收录平台（含独立线索）</span></div>
        <div class="stat-cell"><strong>${fmtNumber(s.activities_active)}</strong><span>进行中的福利活动</span></div>
      </div>
    </section>

    <section class="section">
      ${sectionHead("几条车道，一个篮子", "你想先从哪里开始？", "按模型、API 或免费体验进入，或者先看攻略中心；额度雷达、钱包和对比工具也都在这里。", "", "")}
      <div class="grid grid--4">
        <a class="card glass card--lift entry-card" href="/models" data-link>
          <span class="entry-icon">${icon("spark")}</span>
          <span class="entry-copy"><h3>按模型找</h3><p>DeepSeek、通义千问、Kimi、智谱 GLM、豆包、混元……看每个模型有哪些已经核实的免费入口。</p></span>
          <span class="entry-more">进入模型库 ${icon("arrowRight")}</span>
        </a>
        <a class="card glass card--lift entry-card" href="/free-api" data-link>
          <span class="entry-icon">${icon("basket")}</span>
          <span class="entry-copy"><h3>免费 API 专区</h3><p>只看免费 API 额度、Tokens 和注册赠送，适合准备接 API 的开发者。</p></span>
          <span class="entry-more">进入 API 车道 ${icon("arrowRight")}</span>
        </a>
        <a class="card glass card--lift entry-card" href="/free-trials" data-link>
          <span class="entry-icon">${icon("eye")}</span>
          <span class="entry-copy"><h3>免费体验专区</h3><p>网页、App 和在线体验入口，不接 API 也能先验证效果。</p></span>
          <span class="entry-more">进入体验车道 ${icon("arrowRight")}</span>
        </a>
        <a class="card glass card--lift entry-card" href="/guides" data-link>
          <span class="entry-icon">${icon("book")}</span>
          <span class="entry-copy"><h3>攻略中心</h3><p>按模型查看已核验福利的领取步骤、证据等级和额度说明。</p></span>
          <span class="entry-more">打开攻略中心 ${icon("arrowRight")}</span>
        </a>
      </div>
      <div class="lane-links mt-18">
        <a class="lane-pill" href="/radar" data-link>${icon("clock")} 额度雷达</a>
        <a class="lane-pill" href="/wallet" data-link>${icon("lock")} 额度钱包</a>
        <a class="lane-pill" href="/compare" data-link>${icon("compare")} 福利对比</a>
        <a class="lane-pill" href="/how-to-play" data-link>${icon("book")} 玩法介绍</a>
      </div>
    </section>

    <section class="section">
      ${sectionHead("站内关注度", "热门模型篮子", "关注度是站内收录的已核实福利、待核验线索、活动与用户线索的综合计数，不代表模型能力、安全性或真实市场需求。", "/models", "全部模型")}
      <div class="grid grid--3">${models.map(modelCard).join("")}</div>
    </section>

    <section class="section">
      ${sectionHead("可以放进篮子的", "精选有效福利", "这些条目已经管理员确认有效（A/B 级）；额度、有效期和条件仍可能变化，领取前请再核对官方页面。", "/benefits", "浏览全部有效福利")}
      <div class="grid grid--3">${featured.slice(0, 6).map(benefitCard).join("") || emptyState({ title: "还没有有效福利", text: "可以先看模型线索库。" })}</div>
    </section>

    <section class="section">
      <div class="home-split">
        <div class="manifesto glass">
          <div><span class="eyebrow">领取前先记住</span><h3>免费的鸡蛋，<br>也有自己的条件。</h3><p>额度、有效期、证据等级、是否需实名绑卡，任何一个没看清，都可能让“免费”变成时间成本。</p></div>
          <a class="btn btn--primary" href="/how-to-play" data-link>${icon("book")} 看完整玩法 ${icon("arrowRight")}</a>
        </div>
        <div class="method-grid">${(data.how_to_preview || []).map((step) => `<div class="method-card"><div class="method-card__num">0${esc(step.step)}</div><h3>${esc(step.title)}</h3><p>${esc(step.text)}</p></div>`).join("")}</div>
      </div>
    </section>

    <section class="section">
      ${sectionHead("福利日历", "正在进行与即将开始", "临期活动单独提示；已经结束的活动不会混入有效福利。", "/activities", "查看活动日历")}
      <div class="activity-list">${(data.activities || []).slice(0, 4).map(activityCard).join("") || emptyState({ title: "暂时没有活动", text: "活动更新后会出现在这里。" })}</div>
    </section>

    <section class="section">
      <div class="home-split">
        <div class="glass panel">
          ${sectionHead("更新现场", "最近变化", "平台规则、额度或状态发生变化时，原条目会保留更新记录。", "/changes", "全部更新")}
          <div class="change-list">${(data.changes || []).slice(0, 5).map(changeItem).join("") || `<p class="muted">暂无变化记录。</p>`}</div>
        </div>
        <div class="glass panel">
          ${sectionHead("给篮子添线索", "发现新福利或变化？", "用户提交会进入待核验队列，由人工确认后才可能成为有效福利。")}
          <div class="stack-16">
            <div class="alert alert--warn">${icon("alert")} 请不要提交来源不明、需要付费解锁、或要求填写账号密码的“羊毛”。待核验不是有效，线索不会直接展示为有效福利。</div>
            <div class="row gap-8 wrap"><a class="btn btn--primary" href="/submit" data-link>${icon("plus")} 提交一条线索</a><a class="btn btn--ghost" href="/checklist" data-link>${icon("list")} 我的清单</a></div>
            <p class="small muted">更新时间口径：只按本站记录到的来源与管理员核实日期展示；未核实或已过期内容不会被标成“有效”。</p>
          </div>
        </div>
      </div>
    </section>
  </div>`;
}

/* ------------------------------------------------------------------------- models */
export async function modelsView() {
  const q = parseQuery();
  const params = { q: q.q || "", provider_id: q.provider_id || "", basket: q.basket || "", sort: q.sort || "demand", page: q.page || 1 };
  const data = await api.get("/api/models?" + new URLSearchParams(params));
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "模型库" }])}
    <header class="page-head"><span class="eyebrow">Model Library</span><h1>先选模型，<br>再看它的篮子。</h1><p>站内收录的国产模型福利索引。只有已核实的福利才计入有效数量；没有已核实福利时不会用线索凑数。</p></header>
    <form class="toolbar glass" id="modelFilters" data-filter-form>
      <div class="toolbar-row">
        ${searchBox("modelSearch", params.q, "搜索模型名称、厂商或说明…")}
        <select class="select" name="provider_id" aria-label="厂商">${option("", "全部厂商", params.provider_id)}${(data.filters?.providers || []).map((p) => option(p.id, p.name, params.provider_id)).join("")}</select>
        <select class="select" name="basket" aria-label="篮子状态">
          ${option("", "全部状态", params.basket)}
          ${option("verified", "有已核实福利", params.basket)}
          ${option("clue", "仅有待核验线索", params.basket)}
          ${option("none", "暂无可用记录", params.basket)}
        </select>
        <select class="select" name="sort" aria-label="排序">
          ${option("demand", "按站内关注度", params.sort)}
          ${option("github", "按 GitHub Star（参考）", params.sort)}
          ${option("name", "按名称", params.sort)}
          ${option("active", "按有效福利数", params.sort)}
        </select>
        <button class="btn btn--primary" type="submit">筛选</button>
        <a class="btn btn--quiet" href="/models" data-link>重置</a>
      </div>
      <div class="result-meta"><span>共 <strong>${data.total}</strong> 个模型 · 关注度公式公开，仅表示本站信息供给与线索热度${params.sort === "github" ? ' · 当前按 GitHub 官方仓库 Star（2026-12-21 快照）排序，仅作开源社区热度参考' : ""}</span></div>
    </form>
    <div class="grid grid--3">${data.items.map(modelCard).join("") || emptyState({ title: "没有匹配的模型", text: "换一个关键词或厂商，或者查看全部模型。", action: `<a class="btn btn--ghost btn--sm" href="/models" data-link>清空筛选</a>` })}</div>
    ${pager("/models", params, data)}
    <p class="small muted icon-credit">模型图标来自各厂商官方应用商店或官网，仅用于识别，版权归各厂商所有。</p>
  </div>`;
}

function modelBenefitRow(b) {
  const claim = safeUrl(b.claim_url || b.register_url || "");
  const isClue = b.status === "pending";
  const isExpired = b.status === "expired";
  const requirements = requirementSummary(b);
  const models = (b.models || []).map((x) => x.name).filter(Boolean).join("、") || "—";
  const deadlineParts = [];
  if (b.expiration_date) deadlineParts.push(`至 ${esc(b.expiration_date)}`);
  if (b.activity_end_at) deadlineParts.push(`${esc(formatDate(b.activity_end_at))} 截止${isExpired ? "" : `（${esc(countdownText(b.activity_end_at))}）`}`);
  if (b.quota_period) deadlineParts.push(esc(b.quota_period));
  const deadline = deadlineParts.join(" · ") || "未注明，以官方页面为准";
  const sources = [];
  String(b.source_url || "").split(/[；;]/).map((x) => x.trim()).filter(Boolean).forEach((url) => {
    const safe = safeUrl(url);
    if (safe && !sources.some((s) => s.url === safe)) sources.push({ url: safe, label: "官方来源" });
  });
  const docs = safeUrl(b.official_docs_url || "");
  if (docs && !sources.some((s) => s.url === docs)) sources.push({ url: docs, label: "官方文档" });
  const steps = (b.acquisition_steps || []).map((x) => (typeof x === "string" ? x : (x?.text || x?.title || ""))).filter(Boolean);
  const details = [];
  if (b.usage_limit) details.push(`<div><dt>使用限制</dt><dd>${esc(b.usage_limit)}</dd></div>`);
  if (requirements.length) details.push(`<div><dt>领取条件</dt><dd>${esc(requirements.join(" · "))}</dd></div>`);
  if (b.quota_scope) details.push(`<div><dt>额度范围</dt><dd>${esc(b.quota_scope)}</dd></div>`);
  if (b.quota_text && b.quota_text !== b.quota_scope) details.push(`<div><dt>额度说明</dt><dd>${esc(b.quota_text)}</dd></div>`);
  if (b.evidence_note) details.push(`<div><dt>核验依据</dt><dd>${esc(b.evidence_note)}</dd></div>`);
  if (b.risk_note) details.push(`<div><dt>风险提示</dt><dd>${esc(b.risk_note)}</dd></div>`);
  if (steps.length) details.push(`<div><dt>领取步骤</dt><dd><ol class="benefit-steps">${steps.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></dd></div>`);
  const claimBtn = (!isClue && !isExpired && claim)
    ? `<a class="btn btn--primary btn--sm" href="${esc(claim)}" target="_blank" rel="noopener noreferrer" data-external="${esc(claim)}" data-benefit-id="${esc(b.id)}" data-benefit-title="${esc(b.title)}">${icon("arrowUpRight")}前往领取</a>`
    : "";
  return `<article class="benefit-row ${isClue ? "benefit-row--clue" : ""} ${isExpired ? "benefit-row--expired" : ""}">
    <div class="benefit-row__top">
      <div class="benefit-row__labels">${statusBadge(b)}${levelBadge(b.verification_level, b.verification_level_label)}<span class="chip">${esc(b.resource_type_label || b.resource_type || "福利")}</span>${b.free_type_label ? `<span class="chip chip--dim">${esc(b.free_type_label)}</span>` : ""}${b.is_ending_soon && !isExpired ? `<span class="chip chip--amber">即将截止</span>` : ""}</div>
      <span class="benefit-row__platform">${platformDot(b.platform_provider_type)}${esc(b.platform_name || b.provider_name || "")}</span>
    </div>
    <h3 class="benefit-row__title"><a href="/benefits/${esc(b.id)}" data-link>${esc(b.title)}</a></h3>
    <p class="benefit-row__quota"><strong>${esc(quotaShort(b))}</strong><span>${esc(b.summary || "")}</span></p>
    <dl class="benefit-row__facts">
      <div><dt>获取条件</dt><dd>${esc(requirements.join(" · ") || "暂无硬性条件")}</dd></div>
      <div><dt>有效期</dt><dd>${deadline}</dd></div>
      <div><dt>适用模型</dt><dd>${esc(models)}</dd></div>
      <div><dt>最后核验</dt><dd>${esc(formatDate(b.verified_at || b.updated_at))}</dd></div>
    </dl>
    ${details.length ? `<details class="benefit-row__more"><summary>${icon("chevronDown")}<span>详细限制与核验说明</span></summary><dl class="benefit-row__details">${details.join("")}</dl></details>` : ""}
    <div class="benefit-row__foot">
      <div class="benefit-row__sources">${sources.slice(0, 4).map((s) => `<a class="btn-link" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${icon("external")}${esc(s.label)}</a>`).join("") || `<span class="small muted">暂无官方链接</span>`}</div>
      <div class="benefit-row__actions">${compareButton(b.id, b.title)}${favoriteButton(b.id, b.title)}${checklistButton(b.id)}<a class="btn btn--ghost btn--sm" href="/benefits/${esc(b.id)}" data-link>看攻略 ${icon("arrowRight")}</a>${claimBtn}</div>
    </div>
  </article>`;
}

export async function modelDetailView(id) {
  const m = await api.get(`/api/models/${encodeURIComponent(id)}`);
  const active = m.active_benefits || [], pending = m.pending_benefits || [], expired = m.expired_benefits || [];
  const demand = m.demand || {};
  const profile = (m.profiles || [])[0];
  const score = Math.max(0, Math.min(100, Number(demand.score) || 0));
  const profileHtml = profile ? `<section class="model-dossier glass liquid-card">
    <div class="model-dossier__head">
      <div>
        <span class="eyebrow">MODEL DOSSIER${profile.version_label ? ` · ${esc(profile.version_label)}` : ""}</span>
        <h2>技术档案</h2>
        <p class="muted">${esc(profile.positioning || "暂无定位说明")}</p>
      </div>
      <div class="row wrap gap-8">
        <a class="btn btn--primary btn--sm" href="/profiles/${profile.id}" data-link>${icon("book")}查看完整档案</a>
        <a class="btn btn--ghost btn--sm" href="/model-compare?ids=${profile.id}" data-link>${icon("compare")}加入对比</a>
      </div>
    </div>
    <div class="detail-grid model-dossier__grid model-dossier__grid--key">
      <div><dt>代表模型版本</dt><dd>${esc(profile.version_label || "官方未披露")}</dd></div>
      <div><dt>上下文长度</dt><dd>${esc(profile.context_window || "官方未披露")}</dd></div>
      <div><dt>支持模态</dt><dd>${esc(profile.modalities || "官方未披露")}</dd></div>
      <div><dt>API 开放情况</dt><dd>${esc(profile.open_source_status || "官方未披露")}</dd></div>
    </div>
    <details class="tech-details">
      <summary>${icon("chevronDown")}<span>展开技术详情</span><span class="tech-details__hint">参数规模 · 架构 · 部署 · 训练数据 · 评估</span></summary>
      <div class="tech-details__body">
        <div class="detail-grid model-dossier__grid">
          <div><dt>模型架构</dt><dd>${esc(profile.architecture || "官方未披露")}</dd></div>
          <div><dt>总参数 / 激活参数</dt><dd>${esc(profile.total_params || "官方未披露")} / ${esc(profile.active_params || "官方未披露")}</dd></div>
          <div><dt>部署要求</dt><dd>${esc(profile.deployment_requirement || "官方未披露")}</dd></div>
          <div><dt>推理控制</dt><dd>${esc(profile.reasoning_control || "官方未披露")}</dd></div>
          <div><dt>许可 / 开放状态</dt><dd>${esc(profile.license || "官方未披露")} · ${esc(profile.open_source_status || "官方未披露")}</dd></div>
        </div>
        <div class="model-dossier__assessment">
          <div><h3>训练数据与透明度</h3><p>${esc(profile.training?.data_summary || "官方未披露")}</p><p class="small muted">披露程度：${esc(profile.training?.disclosure || "官方未披露")}</p></div>
          <div><h3>显著优点</h3>${(profile.assessments?.strengths || []).slice(0, 3).map((x) => `<p class="small">· ${esc(x)}</p>`).join("") || `<p class="small muted">官方未披露</p>`}</div>
          <div><h3>显著缺点 / 谨慎场景</h3>${(profile.assessments?.weaknesses || []).slice(0, 2).map((x) => `<p class="small">· ${esc(x)}</p>`).join("")}${(profile.assessments?.avoid_scenarios || []).slice(0, 2).map((x) => `<p class="small">· ${esc(x)}</p>`).join("") || `<p class="small muted">官方未披露</p>`}</div>
        </div>
      </div>
    </details>
    <div class="model-dossier__sources"><strong>来源与核验（${profile.sources?.length || 0}）</strong>${(profile.sources || []).slice(0, 3).map((s) => `<a href="${esc(safeUrl(s.url) || "#")}" target="_blank" rel="noopener noreferrer">${icon("external")}${esc(s.title)}</a>`).join("") || `<span class="muted small">暂无来源</span>`}<span class="small muted">核验：${esc(formatDate(profile.verified_at))}</span></div>
  </section>` : `<section class="model-dossier model-dossier--empty glass"><span class="eyebrow">TECHNICAL DOSSIER</span><h2>这个模型还没有已发布的技术档案</h2><p class="muted">可以先查看免费福利；已发布档案可在<a class="btn-link" href="/profiles" data-link>模型档案</a>中查看。</p></section>`;

  const overviewHtml = profile ? `<div class="glass panel overview-panel">
    <div class="overview-panel__head">
      <span class="eyebrow">MODEL OVERVIEW</span>
      <h2>${esc(profile.positioning || "先看定位，再看福利。")}</h2>
      ${profile.bottom_line ? `<p class="overview-panel__lead"><strong>一句话结论</strong><span>${esc(profile.bottom_line)}</span></p>` : ""}
    </div>
    <div class="overview-grid">
      <div class="overview-block">
        <h3>适合</h3>
        <ul>${((profile.assessments?.use_cases || profile.assessments?.strengths) || []).slice(0, 4).map((x) => `<li>${esc(x)}</li>`).join("") || `<li class="muted">官方未披露</li>`}</ul>
      </div>
      <div class="overview-block">
        <h3>谨慎</h3>
        <ul>${(profile.assessments?.avoid_scenarios || []).slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join("") || `<li class="muted">官方未披露</li>`}</ul>
      </div>
    </div>
    <div class="overview-panel__actions">
      <button class="btn btn--primary btn--sm" type="button" data-detail-tab-link="benefits">${icon("basket")}看免费福利（${active.length}）</button>
      <button class="btn btn--ghost btn--sm" type="button" data-detail-tab-link="tech">${icon("book")}看技术档案</button>
      <a class="btn btn--quiet btn--sm" href="/profiles/${profile.id}" data-link>完整档案 ${icon("arrowRight")}</a>
      <a class="btn btn--quiet btn--sm" href="/model-compare?ids=${profile.id}" data-link>加入对比 ${icon("arrowRight")}</a>
    </div>
  </div>` : `<div class="glass panel overview-panel overview-panel--empty">
    <span class="eyebrow">MODEL OVERVIEW</span>
    <h2>这个模型还没有已发布的档案</h2>
    <p class="muted">可以先看免费福利；已发布的模型档案可以在<a class="btn-link" href="/profiles" data-link>模型档案</a>里查看。</p>
    <div class="overview-panel__actions">
      <button class="btn btn--primary btn--sm" type="button" data-detail-tab-link="benefits">${icon("basket")}看免费福利（${active.length}）</button>
    </div>
  </div>`;

  const notesHtml = `<details class="detail-notes">
    <summary><span class="detail-notes__title">更多数据与更新记录</span><span class="detail-notes__hint">站内关注度 · GitHub 热度 · 平台透明度 · 最近变化</span>${icon("chevronDown")}</summary>
    <div class="detail-notes__body">
      <div class="detail-notes__grid">
        <div class="note-card">
          <h3>站内关注度</h3>
          <div class="note-score">${esc(demand.score ?? 0)}<span> / 100</span></div>
          <div class="meter" role="img" aria-label="站内关注度 ${esc(demand.score ?? 0)} 分"><i style="width:${score}%"></i></div>
          <p class="small muted">${esc(demand.formula || "只反映本站供给与用户线索数量，不代表模型能力或真实市场需求。")}</p>
        </div>
        ${m.github ? `<div class="note-card">
          <h3>GitHub 开源热度 <span class="chip chip--dim">参考</span></h3>
          <div class="note-score">${esc(fmtNumber(m.github.stars))}<span> Star</span></div>
          <p class="small muted"><a class="btn-link" href="${esc(m.github.url)}" target="_blank" rel="noopener noreferrer">${esc(m.github.repo)} ${icon("external")}</a></p>
          <p class="small muted">${esc(m.github.note || "官方代表仓库 Star 快照")} · ${esc(m.github.snapshot || "")}。只作开源社区热度参考，不代表模型能力、评测排名或福利数量。</p>
        </div>` : ""}
        <div class="note-card">
          <h3>平台与透明度</h3>
          ${(m.platforms || []).slice(0, 6).map((p) => `<div class="platform-row"><div><h4>${platformDot(p.provider_type)} ${esc(p.name)}</h4><p>${esc(p.provider_type_label || "")}${p.transparency_note ? ` · ${esc(p.transparency_note)}` : ""}</p></div><div class="platform-counts"><span class="chip chip--mint">${p.active_count} 有效</span>${p.pending_count ? `<span class="chip">${p.pending_count} 线索</span>` : ""}</div></div>`).join("") || `<p class="small muted">暂无平台数据。</p>`}
        </div>
      </div>
      ${(m.activities || []).length ? `<div class="note-card"><h3>相关活动</h3>${m.activities.slice(0, 3).map((a) => `<p class="small mb-8"><a class="btn-link" href="/activities" data-link>${esc(a.title)}</a><br><span class="muted">${esc(a.state_label || "")}${a.ends_at ? ` · ${escapeCountdown(a.ends_at)}` : ""}</span></p>`).join("")}</div>` : ""}
      ${(m.change_logs || []).length ? `<div class="note-card"><h3>最近变化</h3><div class="change-list">${m.change_logs.slice(0, 5).map(changeItem).join("")}</div></div>` : ""}
      <p class="kofi-note">${icon("info")} 站内关注度不等于模型能力、安全性或市场排名。福利数量只统计已核实条目。数据更新：${esc(formatDate(m.updated_at))}。</p>
    </div>
  </details>`;

  const benefitsHtml = `<div class="benefits-head">
      <div><span class="eyebrow">已确认可放进篮子</span><h2>免费福利 <span class="count-pill">${active.length}</span></h2><p>管理员已确认有效；仍请以官方页面实时规则为准。</p></div>
      <a class="btn btn--ghost btn--sm" href="/benefits?model_id=${encodeURIComponent(m.id)}" data-link>${icon("basket")} 只看这个模型的福利</a>
    </div>
    <div class="glass benefit-list">${active.map(modelBenefitRow).join("") || emptyState({ title: "暂无已核实福利", text: "这个模型目前没有通过人工核验的有效福利。不要为凑数把线索当成有效。" })}</div>
    ${pending.length ? `<details class="benefit-group"><summary>${icon("chevronDown")}<span>待核验线索（${pending.length}）</span><span class="benefit-group__hint">线索不是有效福利，仅用于发现入口</span></summary><div class="benefit-group__body"><p class="small muted">${esc(m.pending_note || "")}</p><div class="glass benefit-list">${pending.map(modelBenefitRow).join("")}</div></div></details>` : ""}
    ${expired.length ? `<details class="benefit-group"><summary>${icon("chevronDown")}<span>已失效记录（${expired.length}）</span><span class="benefit-group__hint">保留原因与历史，仅用于避坑，不计入有效数量</span></summary><div class="benefit-group__body"><div class="glass benefit-list">${expired.map(modelBenefitRow).join("")}</div></div></details>` : ""}`;

  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "模型库", href: "/models" }, { label: m.name }])}
    <header class="detail-hero glass" data-char-model="${esc(m.id)}">
      <div class="detail-hero__main">
        <div class="chips mb-12"><span class="chip chip--sky">${esc(m.provider_name || "国产模型")}</span></div>
        <h1>${esc(m.name)}</h1>
        <div class="detail-hero__sub">${esc(m.name_en || "")} ${m.official_url ? `· <a class="btn-link" href="${esc(safeUrl(m.official_url) || "#")}" target="_blank" rel="noopener noreferrer">官方入口 ${icon("arrowUpRight")}</a>` : ""}</div>
        <p class="mt-16" style="max-width:720px;color:var(--text-soft);line-height:1.8">${esc(m.description || "")}</p>
      </div>
      <div class="detail-hero__actions"><button class="btn btn--primary" type="button" data-detail-tab-link="benefits">${icon("basket")} 查看免费福利</button></div>
      ${characterPortraitFor(m.id) ? `<button type="button" class="detail-hero__mascot" data-char-talk aria-label="和${esc(CHARACTERS[m.id]?.name || m.name)}互动，听听TA的台词"><span class="detail-hero__mascot-glow" aria-hidden="true"></span><span class="detail-hero__mascot-fade${PORTRAIT_NO_LEFT_FADE.has(m.id) ? " detail-hero__mascot-fade--open-left" : ""}" aria-hidden="true"><img src="${characterPortraitFor(m.id)}" alt="" loading="lazy" decoding="async"></span></button>
      <div class="detail-hero__bubble" data-char-bubble role="status" aria-live="polite"><span data-char-bubble-text></span></div>` : ""}
    </header>
    <div class="detail-tabs" role="tablist" aria-label="模型信息">
      <button class="detail-tabs__tab is-active" type="button" role="tab" id="detail-tab-overview" data-detail-tab="overview" aria-controls="detail-panel-overview" aria-selected="true" tabindex="0">概览</button>
      <button class="detail-tabs__tab" type="button" role="tab" id="detail-tab-benefits" data-detail-tab="benefits" aria-controls="detail-panel-benefits" aria-selected="false" tabindex="-1">免费福利<span class="detail-tabs__count">${active.length}</span></button>
      <button class="detail-tabs__tab" type="button" role="tab" id="detail-tab-tech" data-detail-tab="tech" aria-controls="detail-panel-tech" aria-selected="false" tabindex="-1">技术档案</button>
    </div>
    <section class="detail-tab-panel" id="detail-panel-overview" data-detail-panel="overview" role="tabpanel" aria-labelledby="detail-tab-overview">
      ${overviewHtml}
      ${notesHtml}
    </section>
    <section class="detail-tab-panel" id="detail-panel-benefits" data-detail-panel="benefits" role="tabpanel" aria-labelledby="detail-tab-benefits" hidden>
      ${benefitsHtml}
    </section>
    <section class="detail-tab-panel" id="detail-panel-tech" data-detail-panel="tech" role="tabpanel" aria-labelledby="detail-tab-tech" hidden>
      ${profileHtml}
    </section>
  </div>`;
}

/* ------------------------------------------------------------------------- benefits */
export async function benefitsView() {
  const raw = parseQuery();
  const pathname = location.pathname.replace(/\/+$/, "") || "/";
  const lockedType = pathname === "/free-api" ? "free_api" : (pathname === "/free-trials" ? "free_trial" : "");
  const basePath = lockedType === "free_api" ? "/free-api" : (lockedType === "free_trial" ? "/free-trials" : "/benefits");
  const copy = lockedType === "free_api"
    ? { eyebrow: "Free API Benefits", title: "让 API 额度，<br>先跑起来。", desc: "只看国产大模型平台的 API 免费额度、Tokens 与注册赠送。逐条标注证据等级、有效期、实名/绑卡条件与领取步骤；能不能接、值不值得接，先看条件。" }
    : lockedType === "free_trial"
      ? { eyebrow: "Free Trials", title: "不接 API，<br>也能先试。", desc: "只看网页、App 或在线体验的免费入口。适合先验证效果再决定是否接入 API；同样标注条件、有效期与证据等级，不把线索当有效福利。" }
      : { eyebrow: "Free Benefits", title: "把能领的，<br>一条条看清楚。", desc: "有效福利、待核验线索、已失效记录分开显示。默认只看管理员确认有效的条目；线索和失效内容不会混进“有效”的数量。" };
  const params = {
    status: raw.status || "active", q: raw.q || "", resource_type: lockedType || raw.resource_type || "",
    free_type: raw.free_type || "", verification_level: raw.verification_level || "",
    model_id: raw.model_id || "", platform_id: raw.platform_id || "", provider_id: raw.provider_id || "",
    provider_type: raw.provider_type || "", no_payment: raw.no_payment || "", no_real_name: raw.no_real_name || "",
    sort: raw.sort || "recommend", page: raw.page || 1, limit: 18,
  };
  const apiParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === "" || value === undefined || value === null) return;
    if ((key === "no_payment" || key === "no_real_name") && !value) return;
    apiParams.set(key, String(value));
  });
  const data = await api.get("/api/benefits?" + apiParams.toString());
  const f = data.filters || {};
  const activeChips = [
    params.q ? `关键词“${params.q}”` : "", params.model_id ? `模型：${f.models?.find((x) => x.id === params.model_id)?.name || params.model_id}` : "",
    params.platform_id ? `平台：${f.platforms?.find((x) => x.id === params.platform_id)?.name || params.platform_id}` : "",
    params.resource_type ? label("resource_types", params.resource_type) : "", params.free_type ? label("free_types", params.free_type) : "",
    params.verification_level ? `${params.verification_level} 级` : "", params.no_payment ? "无需绑卡" : "", params.no_real_name ? "无需实名" : "",
  ].filter(Boolean);
  const resourceSelect = lockedType ? "" : `<select class="select" name="resource_type" aria-label="资源类型">${optionsFrom(f.resource_types, params.resource_type, "全部资源类型")}</select>`;
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: lockedType === "free_api" ? "免费 API" : (lockedType === "free_trial" ? "免费体验" : "免费福利") }])}
    <header class="page-head"><span class="eyebrow">${copy.eyebrow}</span><h1>${copy.title}</h1><p>${copy.desc}</p></header>
    ${lockedType ? `<div class="lane-links mb-18"><a class="lane-pill" href="/free-api" data-link>${icon("spark")} 免费 API</a><a class="lane-pill" href="/free-trials" data-link>${icon("eye")} 免费体验</a><a class="lane-pill" href="/benefits" data-link>${icon("basket")} 全部福利</a><a class="lane-pill" href="/guides" data-link>${icon("book")} 攻略中心</a><a class="lane-pill" href="/radar" data-link>${icon("clock")} 额度雷达</a></div>` : ""}
    <form class="toolbar glass" id="benefitFilters" data-filter-form>
      <div class="toolbar-row">
        ${searchBox("benefitSearch", params.q, "搜索福利标题、平台、模型或额度…")}
        <div class="segmented" role="group" aria-label="状态">
          ${[["active", "有效福利"], ["pending", "待核验线索"], ["expired", "已失效"], ["all", "全部"]].map(([v, t]) => `<button type="button" data-set-param="status" data-value="${v}" class="${params.status === v ? "is-active" : ""}">${t}</button>`).join("")}
        </div>
        <button class="btn btn--primary" type="submit">筛选</button>
        <a class="btn btn--quiet" href="${basePath}${params.status !== "active" ? `?status=${params.status}` : ""}" data-link>重置</a>
      </div>
      <div class="toolbar-row">
        <select class="select" name="model_id" aria-label="模型">${option("", "全部模型", params.model_id)}${(f.models || []).map((m) => option(m.id, m.name, params.model_id)).join("")}</select>
        ${resourceSelect}
        <select class="select" name="free_type" aria-label="免费类型">${optionsFrom(f.free_types, params.free_type, "全部免费类型")}</select>
        <select class="select" name="verification_level" aria-label="证据等级">${option("", "全部证据等级", params.verification_level)}${option("A", "A 级 · 官方页面", params.verification_level)}${option("B", "B 级 · 官方线索", params.verification_level)}${option("C", "C 级 · 待核验", params.verification_level)}</select>
        <select class="select" name="platform_id" aria-label="平台">${option("", "全部平台", params.platform_id)}${(f.platforms || []).map((p) => option(p.id, p.name, params.platform_id)).join("")}</select>
        <select class="select" name="sort" aria-label="排序">${option("recommend", "推荐排序", params.sort)}${option("quality", "信息质量分", params.sort)}${option("newest", "最近更新", params.sort)}${option("quota", "额度数值", params.sort)}</select>
      </div>
      <div class="toolbar-row">
        <label class="toggle"><input type="checkbox" name="no_payment" value="1" ${params.no_payment ? "checked" : ""}> 无需绑卡</label>
        <label class="toggle"><input type="checkbox" name="no_real_name" value="1" ${params.no_real_name ? "checked" : ""}> 无需实名</label>
        <span class="small muted">${params.status === "pending" ? "待核验线索：尚未确认为有效福利，请谨慎评估。" : params.status === "expired" ? "已失效记录：保留避坑，请勿按旧攻略操作。" : "有效福利：管理员确认过来源、额度与状态，仍需以官方实时页面为准。"}</span>
      </div>
      <div class="result-meta">找到 <strong>${data.total}</strong> 条${lockedType ? ` · 本车道固定只看 ${esc(label("resource_types", lockedType))}，避免把别的入口混进来` : ""}${activeChips.length ? ` · 当前条件：${activeChips.map((c) => `<span class="chip">${esc(c)}</span>`).join("")}` : ""}</div>
    </form>
    <div class="grid grid--3">${data.items.map(benefitCard).join("") || emptyState({ title: "这个筛选项下暂时没有内容", text: "试试清空筛选，或切到“待核验线索 / 全部”查看保留记录。", action: `<a class="btn btn--ghost btn--sm" href="${basePath}" data-link>重置当前车道</a>` })}</div>
    ${pager(basePath, params, data)}
  </div>`;
}

export async function benefitDetailView(id) {
  const b = await api.get(`/api/benefits/${encodeURIComponent(id)}`);
  const guide = b.guide || {};
  const steps = (guide.steps?.length ? guide.steps : (b.acquisition_steps || [])).filter(Boolean);
  const records = b.verification_records || [];
  const models = b.models || [];
  const requirements = b.requirements || [];
  const expired = b.status === "expired", clue = b.status === "pending";
  const claim = safeUrl(b.claim_url || b.register_url || "");
  const official = safeUrl(b.platform_official_url || "");
  const docs = safeUrl(b.source_url || b.official_docs_url || "");
  const copyText = `${b.title}｜${b.platform_name}｜${quotaShort(b)}｜证据等级 ${b.verification_level}｜状态：${b.status_label}\n${location.origin}/benefits/${b.id}`;
  const apiStarter = b.resource_type === "free_api" && b.status === "active"
    ? `# 仅作接入模板：请用官方文档中的实际 API 地址、模型名与 Key 替换占位符
curl "\${API_BASE}/chat/completions" \\
  -H "Authorization: Bearer \${API_KEY}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "\${MODEL_NAME}",
    "messages": [{"role": "user", "content": "你好，帮我测试一下免费额度"}]
  }'

# 不要把 API Key 写进前端代码、截图或公开仓库。`
    : "";
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "免费福利", href: "/benefits" }, { label: b.title }])}
    ${clue ? `<div class="alert alert--warn mb-18">${icon("alert")} <strong>这是一条待核验线索，不是有效福利。</strong> 它只用于发现可能的入口，管理员尚未确认其额度、有效期或链接有效性；请不要按已确认信息使用。</div>` : ""}
    ${expired ? `<div class="alert alert--danger mb-18">${icon("alert")} <strong>这条福利已被标记为失效。</strong> 保留页面是为了方便核对历史变化与避坑，请勿继续按旧攻略操作。</div>` : ""}
    <header class="detail-hero glass">
      <div class="detail-hero__main">
        <div class="chips mb-12">${statusBadge(b)}${levelBadge(b.verification_level, b.verification_level_label)}<span class="chip">${esc(label("resource_types", b.resource_type))}</span><span class="chip chip--dim">${esc(label("free_types", b.free_type))}</span>${b.is_ending_soon ? `<span class="chip chip--amber">${icon("clock")} 临近截止</span>` : ""}</div>
        <h1>${esc(b.title)}</h1>
        <div class="detail-hero__sub">${platformDot(b.platform_provider_type)} <span>${esc(b.platform_name)}</span><span>·</span><span>${esc(b.platform_provider_type_label || label("provider_types", b.platform_provider_type))}</span><span>·</span><span>最近更新 ${esc(formatDate(b.verified_at || b.updated_at))}</span>${models.length ? `<span>·</span>${models.map((m) => `<a class="btn-link" href="/models/${esc(m.id)}" data-link>${esc(m.name)}</a>`).join(" / ")}` : ""}</div>
      </div>
      <div class="detail-hero__actions">
        ${compareButton(b.id, b.title)}${favoriteButton(b.id, b.title)}${checklistButton(b.id)}
        <button class="btn btn--ghost btn--sm" type="button" data-copy="${esc(btoa(encodeURIComponent(copyText)))}">${icon("copy")} 复制摘要</button>
      </div>
    </header>
    <div class="detail-layout">
      <div class="detail-main">
        <section class="glass panel">
          <div class="quota-block ${b.quota_amount || (b.quota_text || "").length <= 26 ? "" : "quota-block--muted"}">
            <div class="quota-block__label">免费额度 · 以官方页面为准</div>
            <div class="quota-block__value">${esc(quotaShort(b))}</div>
            <div class="quota-block__sub">${esc(b.quota_text || b.summary || "官方未公开明确数值，请以页面规则为准。")}${b.quota_period ? ` · 有效期：${esc(b.quota_period)}` : ""}</div>
          </div>
          <div class="info-grid">
            <div class="info-cell"><span>资源类型</span><strong>${esc(label("resource_types", b.resource_type))}</strong></div>
            <div class="info-cell"><span>免费类型</span><strong>${esc(label("free_types", b.free_type))}</strong></div>
            <div class="info-cell"><span>额度有效期</span><strong>${fmt(b.quota_period)}</strong></div>
            <div class="info-cell"><span>额度范围</span><strong>${fmt(b.quota_scope)}</strong></div>
            <div class="info-cell"><span>活动截止</span><strong>${b.activity_end_at ? `${esc(formatDate(b.activity_end_at, true))}${expired ? "（已结束）" : ` · ${esc(countdownText(b.activity_end_at))}`}` : "未注明"}</strong></div>
            <div class="info-cell"><span>使用限制</span><strong>${fmt(b.usage_limit)}</strong></div>
            <div class="info-cell"><span>难度</span><strong>${esc({ easy: "低 · 几分钟可完成", medium: "中 · 需要注册或实名", hard: "高 · 条件较多" }[b.difficulty] || "中")}</strong></div>
            <div class="info-cell"><span>信息质量分</span><strong>${esc(b.quality_score ?? 0)} / 100（仅表示信息完整度）</strong></div>
          </div>
        </section>
        <section class="glass panel">
          <h2>领取前先看条件</h2>
          <div class="req-grid">${requirements.map((req) => `<div class="req ${req.value === true ? "is-required" : (req.value === null || req.value === undefined ? "is-unknown" : "")}"><span>${esc(req.label)}</span><strong>${req.value === true ? "需要" : req.value === false ? "不需要" : "未注明"}</strong></div>`).join("") || `<p class="small muted">暂无明确条件记录，请以官方页面为准。</p>`}</div>
          ${b.real_name_note || b.notes ? `<div class="alert alert--info mt-16">${icon("info")} ${esc(b.real_name_note || b.notes)}</div>` : ""}
          ${b.requires_payment_binding ? `<div class="alert alert--warn mt-16">${icon("alert")} 该福利要求绑定支付方式。部分平台会要求绑卡或开通支付，即使不扣款也可能产生身份验证；请先确认是否接受。</div>` : ""}
        </section>
        <section class="glass panel">
          <h2>领取步骤</h2>
          ${steps.length ? `<ol class="steps">${steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>` : `<p class="small muted">官方未提供分步说明。建议从下方官方入口进入，并先阅读活动规则。</p>`}
          <div class="alert alert--warn mt-18">${icon("shield")} 所有注册、实名、绑卡与领取都在平台官方页面完成。赛博鸡蛋篮子不代注册、不代领、不保存你的账号或 API Key；遇到要求向陌生账号转账、共享验证码或提交 API Key 的“福利”，请立即停止并提交线索提醒我们。</div>
        </section>
        ${apiStarter ? `<section class="glass panel api-starter">
          <div class="section-head"><div><span class="eyebrow">API Quick Start</span><h2>API 一键上手</h2><p>把模板复制到你的终端或后端代码中，再按官方文档替换 API 地址、模型名和 Key。这里只是一份通用示例，不代表特定平台的兼容端点。</p></div><button class="btn btn--ghost btn--sm" type="button" data-copy="${esc(btoa(encodeURIComponent(apiStarter)))}">${icon("copy")} 复制模板</button></div>
          <pre class="code-block" tabindex="0" aria-label="API 请求示例模板">${esc(apiStarter)}</pre>
          <div class="alert alert--info mt-16">${icon("info")} 模型名、接口地址与免费额度限制以 ${esc(b.platform_name)} 官方文档为准。请把 Key 放在服务端环境变量中，不要直接写进浏览器代码。</div>
        </section>` : ""}
        ${(b.change_logs || []).length ? `<section class="glass panel"><h2>变化记录</h2><div class="change-list">${b.change_logs.map(changeItem).join("")}</div></section>` : ""}
        ${(b.related_benefits || []).length ? `<section class="glass panel"><h2>同模型的其他福利</h2><div class="grid grid--2">${b.related_benefits.slice(0, 4).map(benefitCard).join("")}</div></section>` : ""}
      </div>
      <aside class="detail-side">
        <div class="glass side-card">
          <h3>领取入口</h3>
          ${claim && !expired ? `<button class="btn btn--primary btn--lg w-100" type="button" data-external="${esc(claim)}" data-benefit-id="${esc(b.id)}" data-magnetic>${icon("external")} 去官方页面领取</button>` : `<button class="btn btn--ghost w-100" disabled>${expired ? "已失效，入口停用" : "暂未提供有效领取链接"}</button>`}
          <p class="small muted mt-12">${claim ? `将前往：${esc(new URL(claim).host)}` : "暂无可用链接。请先核对官方渠道。"} 离开本站前会再次提示，不会自动跳转。</p>
          <div class="source-links mt-12">${official ? `<a class="source-link" href="${esc(official)}" target="_blank" rel="noopener noreferrer">${icon("external")} 平台官网线索</a>` : ""}${docs ? `<a class="source-link" href="${esc(docs)}" target="_blank" rel="noopener noreferrer">${icon("book")} 来源 / 文档</a>` : ""}</div>
        </div>
        <div class="glass side-card">
          <h3>证据与核验</h3>
          <div class="evidence-list">
            <div class="evidence-row"><span class="label">证据等级</span><span class="value">${esc(b.verification_level_label || levelLabel(b.verification_level))}</span></div>
            <div class="evidence-row"><span class="label">核验状态</span><span class="value">${esc(b.verification_status_label || "")}</span></div>
            <div class="evidence-row"><span class="label">最近核实</span><span class="value">${esc(formatDate(b.verified_at))}</span></div>
            <div class="evidence-row"><span class="label">来源类型</span><span class="value">${esc({ seed: "官方页面/文档整理", official_page: "官方页面", official_docs: "官方文档", user_submission: "用户提交后人工核验", import: "来源导入（待核验）", community: "社区线索（待核验）" }[b.source_kind] || b.source_kind || "未注明")}</span></div>
            <div class="evidence-row"><span class="label">证据说明</span><span class="value">${fmt(b.evidence_note)}</span></div>
            <div class="evidence-row"><span class="label">风险提示</span><span class="value">${fmt(b.risk_note)}</span></div>
          </div>
          ${records.length ? `<div class="mt-16"><div class="field-label mb-8">核验时间线</div>${records.slice(0, 4).map((r) => `<p class="small muted mb-8">${esc(formatDate(r.verified_at || r.created_at))} · ${esc(r.level)} 级 · ${esc(r.status)}${r.note ? ` · ${esc(r.note)}` : ""}</p>`).join("")}</div>` : ""}
        </div>
        <div class="glass side-card"><h3>平台信息</h3><p class="small" style="color:var(--text-soft);line-height:1.7">${esc(b.platform_name)} · ${esc(b.platform_provider_type_label || "")}${b.platform_category ? ` · ${esc(b.platform_category)}` : ""}</p>${b.platform_transparency_note ? `<p class="kofi-note mt-8">${esc(b.platform_transparency_note)}</p>` : ""}</div>
        <div class="glass side-card"><p class="kofi-note">${icon("info")} 页面只呈现本站记录的核实状态，不构成领取成功或额度到账的保证。额度、规则与地区限制可能随时变化。</p></div>
      </aside>
    </div>
    <div class="mobile-action-bar" id="mobileActionBar">${claim && !expired ? `<button class="btn btn--primary" type="button" data-external="${esc(claim)}" data-benefit-id="${esc(b.id)}">${icon("external")} 去官方领取</button>` : ""}${favoriteButton(b.id, b.title)}${checklistButton(b.id)}</div>
  </div>`;
}

function escapeCountdown(end) { return esc(countdownText(end)); }

/* ------------------------------------------------------------------------- activities */
export async function activitiesView() {
  const raw = parseQuery();
  const when = ["all", "today", "week", "upcoming", "ending", "ended"].includes(raw.when) ? raw.when : "all";
  const basePath = location.pathname === "/calendar" ? "/calendar" : "/activities";
  const [activityPayload, changePayload] = await Promise.all([
    api.get("/api/activities?state=all"),
    api.get("/api/changes?limit=40"),
  ]);
  let activities = activityPayload.items || [];
  if (when === "today") activities = activities.filter((activity) => activity.state === "active");
  if (when === "week") activities = activities.filter((activity) => {
    const days = daysLeft(activity.ends_at);
    return activity.state === "active" && days !== null && days >= 0 && days <= 7;
  });
  if (when === "upcoming") activities = activities.filter((activity) => activity.state === "upcoming");
  if (when === "ending") activities = activities.filter((activity) => activity.ending_soon);
  if (when === "ended") activities = activities.filter((activity) => activity.state === "ended");
  const changes = changePayload.items || [];
  const whenLabel = { all: "全部活动", today: "今日可领取", week: "本周结束", upcoming: "即将开始", ending: "临近截止", ended: "已结束" }[when];
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "活动日历" }])}
    <header class="page-head"><span class="eyebrow">Benefit Calendar</span><h1>活动会结束，<br>记录不会消失。</h1><p>查看正在进行、即将开始和已经结束的福利活动。临近截止 7 天内的活动会单独提示；已结束活动不计入有效福利。</p></header>
    <div class="toolbar glass"><div class="toolbar-row">
      <div class="segmented" role="group" aria-label="活动时间筛选">${[["all", "全部"], ["today", "今日可领取"], ["week", "本周"], ["upcoming", "即将开始"], ["ending", "即将截止"], ["ended", "已结束"]].map(([value, text]) => `<a class="btn btn--quiet btn--sm ${when === value ? "is-active" : ""}" href="${basePath}${value === "all" ? "" : `?when=${value}`}" data-link>${text}</a>`).join("")}</div>
      <span class="small muted">${when === "all" ? "全部活动按时间展示" : `当前筛选：${whenLabel}`} · 共 ${activities.length} 条</span>
    </div></div>
    <div class="detail-layout">
      <div class="detail-main">
        <div class="activity-list">${activities.map(activityCard).join("") || emptyState({ title: "这个时间筛选下没有活动", text: "换个时间范围看看，或查看全部活动。", action: `<a class="btn btn--ghost btn--sm" href="${basePath}" data-link>查看全部活动</a>` })}</div>
      </div>
      <aside class="detail-side">
        <div class="glass side-card"><h3>活动提醒</h3><p class="small muted">活动时间来自官方页面或公开活动规则，进入活动页前请再次确认截止时间。活动结束后，我们会保留记录并将其移出有效福利。</p></div>
        <div class="glass side-card"><h3>更新现场</h3><div class="change-list">${(changes || []).slice(0, 7).map(changeItem).join("") || `<p class="small muted">暂无变化记录。</p>`}</div></div>
      </aside>
    </div>
  </div>`;
}

export async function changesView() {
  const raw = parseQuery();
  const changeType = raw.type || "all";
  const payload = await api.get(`/api/changes?limit=80${changeType !== "all" ? `&change_type=${encodeURIComponent(changeType)}` : ""}`);
  const data = payload.items || [];
  const types = state.labels?.change_types || { quota_changed: "额度变化", expired: "已失效", reactivated: "重新有效", requirements_changed: "条件变化", url_changed: "入口变化", other: "其他" };
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "更新现场" }])}
    <header class="page-head"><span class="eyebrow">Change Log</span><h1>变化本身，<br>也是证据。</h1><p>额度调整、失效、重新有效、领取条件与入口变化都记录在这里。旧值和新值一起展示，避免“静默改规则”。</p></header>
    <div class="toolbar glass"><div class="toolbar-row"><select class="select" id="changeTypeFilter" aria-label="变化类型">${option("all", "全部变化类型", changeType)}${Object.entries(types).map(([k, v]) => option(k, v, changeType)).join("")}</select><span class="small muted">共 ${data.length} 条变化记录 · 最近更新优先</span></div></div>
    <div class="glass panel"><div class="change-list">${data.map(changeItem).join("") || emptyState({ title: "暂时没有变化记录", text: "当福利额度、条件或状态变化时会记录在这里。" })}</div></div>
  </div>`;
}

/* ------------------------------------------------------------------------- guides / how-to */
export async function guidesView() {
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "玩法介绍" }])}
    <header class="page-head"><span class="eyebrow">How It Works</span><h1>先把玩法看明白，<br>再决定领不领。</h1><p>这不是“免费大全”，而是一张带条件的国产大模型福利地图。我们用证据等级、硬条件、状态和变化记录，帮你判断一个福利值不值得花时间。</p></header>
    <div class="home-split mb-28">
      <div class="manifesto glass"><div><span class="eyebrow">一句话原则</span><h3>先看篮子，<br>再领鸡蛋。</h3><p>先确认来源和证据等级，再核对额度、时效、实名/绑卡、邀请等条件，最后才考虑去官方入口领取。</p></div><a class="btn btn--primary" href="/benefits" data-link>${icon("basket")} 去看有效福利 ${icon("arrowRight")}</a></div>
      <div class="glass panel"><h2>四步领取法</h2><div class="method-grid" style="grid-template-columns:repeat(2,1fr)">${(state.config?.how_to||[]).map((s, i) => `<div class="method-card"><div class="method-card__num">0${i + 1}</div><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div>`).join("")}</div></div>
    </div>
    <section class="section"><div class="section-head"><div><span class="eyebrow">证据等级</span><h2>为什么同是“免费”，可信度不一样？</h2><p>等级描述来源与核验程度，不代表额度高低，也不代表平台推荐。</p></div></div>
      <div class="grid grid--3">
        <div class="card glass"><span class="badge badge--a">A 级已核验</span><h3 class="mt-16">官方页面或官方文档</h3><p class="small muted">已在平台官方活动页、价格页或官方文档中看到明确说明，并由管理员记录核实日期与证据。规则仍可能变化。</p></div>
        <div class="card glass"><span class="badge badge--b">B 级部分核验</span><h3 class="mt-16">官方入口线索 / 部分可核</h3><p class="small muted">官方入口可访问或部分条件可核，但额度、地区或具体规则尚需官方页面最终确认。领取前请自行复核。</p></div>
        <div class="card glass"><span class="badge badge--c">C 级待核验</span><h3 class="mt-16">社区线索 / 未核验</h3><p class="small muted">来自社区、历史资料或待核验导入，不构成有效福利。只用于发现入口；未通过核验前不会出现在有效列表和默认计数中。</p></div>
      </div>
    </section>
    <section class="section"><div class="section-head"><div><span class="eyebrow">状态与字段</span><h2>每张福利卡，都要能解释自己</h2></div></div>
      <div class="glass panel"><div class="info-grid">
        <div class="info-cell"><span>状态</span><strong>有效福利 / 待核验线索 / 已失效</strong></div>
        <div class="info-cell"><span>额度</span><strong>数值 + 单位 + 有效期 + 使用限制</strong></div>
        <div class="info-cell"><span>条件</span><strong>是否需注册、实名、绑卡、邀请、领取任务</strong></div>
        <div class="info-cell"><span>证据</span><strong>来源链接、核验记录、最近核实日期</strong></div>
        <div class="info-cell"><span>风险</span><strong>第三方平台透明度、地区限制、历史失效原因</strong></div>
        <div class="info-cell"><span>更新</span><strong>更新时间、更新内容、旧值与新值</strong></div>
      </div>
      <div class="alert alert--warn mt-18">${icon("alert")} 免费额度、模型名称和地区可用性都可能随时调整，本站不保证领取成功、额度到账或持续可用。</div></div>
    </section>
    <section class="section"><div class="section-head"><div><span class="eyebrow">先做这些，再点领取</span><h2>领取清单与安全边界</h2></div></div>
      <div class="grid grid--2">
        <div class="glass panel"><h3>领取前核对</h3><ol class="steps"><li>官方域名是否正确，页面是否要求跳转到不相关站点。</li><li>额度、有效期、适用模型与地区限制。</li><li>是否要求实名、绑卡、邀请或完成任务；能否接受。</li><li>是否需要提供验证码、密码、API Key 或向他人转账。</li><li>领取后核对是否到账，并记录到期日；失效及时标记。</li></ol></div>
        <div class="glass panel"><h3>本站不会做的事</h3><ol class="steps"><li>不代注册、不代领、不代充、不中转 API、不出售额度。</li><li>不保存你的平台账号、密码、验证码或 API Key。</li><li>不要求你向任何人转账或提供支付密码。</li><li>不把待核验线索或已失效条目标记为有效福利。</li></ol><div class="alert alert--danger mt-18">${icon("shield")} 如果遇到要求先付费、共享验证码或提交 API Key 的“内部渠道”，请停止操作并提交线索。</div></div>
      </div>
    </section>
    <section class="section"><div class="section-head"><div><span class="eyebrow">FAQ</span><h2>常见问题</h2></div></div>
      <div class="glass panel">
        ${[
          ["“有效福利”是不是一定还能领？", "不是。有效表示截至最近核实，管理员确认该条目的领取入口、额度说明和状态仍成立；平台可能随时调整规则，最终以官方页面为准。"],
          ["为什么有些模型福利很多，有些几乎没有？", "我们把“已确认”与“线索”分开统计。没有充分证据的入口不会被列为有效福利，所以看起来“少”是正常现象。"],
          ["“站内关注度”是模型排行榜吗？", "不是。它只按本站收录的已核实福利、待核验线索、活动、用户提交与资源类型加权，A 级福利权重更高，不代表模型能力、安全性或真实市场需求。"],
          ["清单、收藏和额度记录保存在哪里？", "都保存在当前浏览器的 localStorage，不会上传服务器，也没有账号同步。换浏览器或清除站点数据后需要重新建立。"],
          ["为什么领取链接要先经过提示页？", "让你确认正在离开本站、前往哪个域名。本站不会自动跳转，也不会代填任何信息。"],
          ["发现福利失效、额度变了或来源有问题怎么办？", "在对应福利详情页提交线索或更正，或直接通过“提交线索”告诉我们。管理员核验后会更新状态并保留变化记录。"],
        ].map(([q, a], i) => `<details class="faq-item" ${i === 0 ? "open" : ""}><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}
      </div>
    </section>
  </div>`;
}

/* ------------------------------------------------------------------------- guide center */
export async function guideCenterView() {
  const raw = parseQuery();
  const payload = await api.get("/api/benefits?status=active&limit=100&sort=recommend");
  const benefits = payload.items || [];
  const modelMap = new Map();
  benefits.forEach((b) => {
    const models = b.models?.length ? b.models : [{ id: "cross", name: "跨模型 / 通用" }];
    models.forEach((model) => {
      const key = model.id || "cross";
      if (!modelMap.has(key)) modelMap.set(key, { id: key, name: model.name || "跨模型 / 通用", items: [] });
      modelMap.get(key).items.push(b);
    });
  });
  const groups = [...modelMap.values()].sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name, "zh"));
  const current = raw.model || "all";
  const visibleGroups = current === "all" ? groups : groups.filter((group) => group.id === current);
  const stepCount = benefits.reduce((sum, b) => sum + (b.acquisition_steps?.length || 0), 0);
  const guideCard = (b) => {
    const steps = (b.acquisition_steps || []).filter(Boolean);
    return `<article class="glass guide-card">
      <div class="guide-card__top"><div class="chips">${(b.models || []).slice(0, 3).map((m) => `<span class="chip chip--dim">${esc(m.name)}</span>`).join("")}<span class="chip">${esc(b.resource_type_label || label("resource_types", b.resource_type))}</span></div>${levelBadge(b.verification_level, b.verification_level_label)}</div>
      <h3><a href="/benefits/${esc(b.id)}" data-link>${esc(b.title)}</a></h3>
      <p class="small muted">${esc(b.quota_scope || b.summary || "额度说明以官方页面为准。")}</p>
      ${steps.length ? `<ol class="steps guide-steps">${steps.slice(0, 4).map((s) => `<li>${esc(s)}</li>`).join("")}</ol>${steps.length > 4 ? `<p class="small faint mt-12">还有 ${steps.length - 4} 步，见完整攻略。</p>` : ""}` : `<p class="small muted guide-steps-empty">官方暂未给出分步说明，请到详情页核对官方入口与规则。</p>`}
      <div class="guide-card__foot"><span class="small muted">${esc(b.platform_name)} · ${esc(quotaShort(b))}</span><a class="btn btn--ghost btn--sm" href="/benefits/${esc(b.id)}" data-link>看完整攻略 ${icon("arrowRight")}</a></div>
    </article>`;
  };
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "攻略中心" }])}
    <header class="page-head"><span class="eyebrow">Claim Guides</span><h1>先看攻略，<br>再动手指。</h1><p>按国产模型分类整理的领取攻略中心。每条只取自管理员确认有效的福利，展示额度说明、证据等级和领取步骤；步骤来自官方页面或官方文档整理，规则变化仍以平台实时页面为准。</p></header>
    <div class="lane-links mb-18"><a class="lane-pill ${current === "all" ? "is-active" : ""}" href="/guides" data-link>全部模型 <span>${benefits.length}</span></a>${groups.map((group) => `<a class="lane-pill ${current === group.id ? "is-active" : ""}" href="/guides?model=${encodeURIComponent(group.id)}" data-link>${esc(group.name)} <span>${group.items.length}</span></a>`).join("")}</div>
    <div class="guide-summary glass"><div><span class="eyebrow">当前攻略库</span><h2>${groups.length} 个模型 · ${benefits.length} 条有效福利 · ${stepCount} 个步骤</h2><p>只展示已确认有效的领取攻略；待核验线索与失效记录不会被混入指南。遇到“内部渠道”“索取验证码”或“代充代领”，请停止操作。</p></div><div class="row gap-8 wrap"><a class="btn btn--primary" href="/free-api" data-link>${icon("spark")} 只看免费 API</a><a class="btn btn--ghost" href="/free-trials" data-link>${icon("eye")} 免费体验</a><a class="btn btn--quiet" href="/how-to-play" data-link>玩法介绍 ${icon("arrowRight")}</a></div></div>
    ${visibleGroups.map((group) => `<section class="guide-group">
      <div class="section-head"><div><span class="eyebrow">Model Guide</span><h2>${esc(group.name)}</h2><p>${group.items.length} 条已核验福利的领取攻略。点进详情可查看完整步骤、证据时间线与官方入口。</p></div><a class="btn btn--quiet btn--sm" href="/models/${esc(group.id)}" data-link>看该模型篮子 ${icon("arrowRight")}</a></div>
      <div class="grid grid--2">${group.items.map(guideCard).join("")}</div>
    </section>`).join("") || emptyState({ title: "这个模型还没有有效攻略", text: "可以换一个模型，或者回到福利库查看全部已核验条目。", action: `<a class="btn btn--ghost btn--sm" href="/guides" data-link>查看全部攻略</a>` })}
  </div>`;
}

/* ------------------------------------------------------------------------- quota radar */
export async function radarView() {
  const raw = parseQuery();
  const view = ["all", "expiring", "new", "changes", "activities"].includes(raw.view) ? raw.view : "all";
  const [benefitPayload, activityPayload, changePayload] = await Promise.all([
    api.get("/api/benefits?status=all&limit=100&sort=newest"),
    api.get("/api/activities?state=all"),
    api.get("/api/changes?limit=40"),
  ]);
  const benefits = benefitPayload.items || [];
  const activities = activityPayload.items || [];
  const changes = changePayload.items || [];
  const active = benefits.filter((b) => b.status === "active");
  const pending = benefits.filter((b) => b.status === "pending");
  const deadline = (b) => b.activity_end_at || b.expiration_date || "";
  const expiring = active
    .map((b) => ({ ...b, _days: daysLeft(deadline(b)) }))
    .filter((b) => b.is_ending_soon || (b._days !== null && b._days >= 0 && b._days <= 14))
    .sort((a, b) => (a._days ?? 999) - (b._days ?? 999));
  const newest = [...benefits].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)).slice(0, 8);
  const liveActivities = activities.filter((a) => a.state === "active" || a.state === "upcoming");
  const show = (key) => view === "all" || view === key;
  const benefitLine = (b) => {
    const days = b._days ?? daysLeft(deadline(b));
    const countdown = b.status === "expired" ? "已失效" : (b.activity_end_at || b.expiration_date) ? (days !== null && days < 0 ? "已过期" : `${days ?? "?"} 天后到期`) : "以官方为准";
    return `<div class="radar-item"><div class="radar-item__main"><span class="small muted">${esc(b.platform_name)}</span><h4><a class="btn-link" href="/benefits/${esc(b.id)}" data-link>${esc(b.title)}</a></h4><div class="chips mt-8">${statusBadge(b)}${levelBadge(b.verification_level, b.verification_level_label)}<span class="chip chip--dim">${esc(quotaShort(b))}</span></div></div><div class="radar-item__side"><strong>${esc(countdown)}</strong><a class="link-more" href="/benefits/${esc(b.id)}" data-link>查看 ${icon("arrowRight")}</a></div></div>`;
  };
  const emptyLine = (text) => `<p class="small muted radar-empty">${esc(text)}</p>`;
  const panel = (title, desc, body) => `<section class="glass panel radar-panel"><div class="section-head"><div><h2>${title}</h2><p>${desc}</p></div></div>${body}</section>`;
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "额度雷达" }])}
    <header class="page-head"><span class="eyebrow">Quota Radar</span><h1>额度会变，<br>雷达先响。</h1><p>把临期、失效、新上线、额度变化和正在进行活动的条目集中展示。所有判断都来自本站记录的状态与日期，不预测平台未来规则，也不代替官方页面。</p></header>
    <div class="grid grid--4 radar-stats">
      <div class="card glass radar-stat"><span class="eyebrow">有效福利</span><strong>${active.length}</strong><p>已核验且当前有效</p></div>
      <div class="card glass radar-stat radar-stat--amber"><span class="eyebrow">14 天内到期</span><strong>${expiring.length}</strong><p>含活动截止 / 额度到期</p></div>
      <div class="card glass radar-stat"><span class="eyebrow">待核验线索</span><strong>${pending.length}</strong><p>尚未进入有效福利</p></div>
      <div class="card glass radar-stat"><span class="eyebrow">最近变化</span><strong>${changes.length}</strong><p>额度、条件或状态变化</p></div>
    </div>
    <div class="lane-links mb-18">
      ${[["all", "全部雷达"], ["expiring", "临期与截止"], ["new", "新上线"], ["changes", "额度变化"], ["activities", "活动雷达"]].map(([value, text]) => `<a class="lane-pill ${view === value ? "is-active" : ""}" href="/radar${value === "all" ? "" : `?view=${value}`}" data-link>${text}</a>`).join("")}
      <a class="lane-pill" href="/calendar" data-link>${icon("clock")} 活动日历</a>
    </div>
    <div class="radar-grid">
      ${show("expiring") ? panel("临期与截止", "按到期日从近到远排列。这里只展示当前有效的福利；已失效条目单独保留在福利库。", expiring.length ? `<div class="radar-list">${expiring.map(benefitLine).join("")}</div>` : emptyLine("当前没有 14 天内到期的有效福利。到期时间未注明的条目不计入这里。")) : ""}
      ${show("new") ? panel("新上线", "按站内记录时间展示最近收录的条目；包含待核验线索，请结合状态徽标判断。", newest.length ? `<div class="radar-list">${newest.map(benefitLine).join("")}</div>` : emptyLine("还没有收录记录。")) : ""}
      ${show("changes") ? `<section class="glass panel radar-panel radar-panel--wide"><div class="section-head"><div><h2>额度变化</h2><p>额度调整、失效、重新有效、条件或入口变化都保留旧值与新值，避免“静默改规则”。</p></div><a class="btn btn--quiet btn--sm" href="/changes" data-link>全部变化 ${icon("arrowRight")}</a></div>${changes.length ? `<div class="change-list">${changes.slice(0, 8).map(changeItem).join("")}</div>` : emptyLine("暂时没有变化记录。")}</section>` : ""}
      ${show("activities") ? `<section class="glass panel radar-panel radar-panel--wide"><div class="section-head"><div><h2>活动雷达</h2><p>正在进行的活动可以直接查看；临近截止与已结束活动按状态区分。</p></div><a class="btn btn--quiet btn--sm" href="/calendar" data-link>活动日历 ${icon("arrowRight")}</a></div><div class="activity-list">${liveActivities.length ? liveActivities.map(activityCard).join("") : emptyLine("当前没有进行中或即将开始的活动。")}</div></section>` : ""}
    </div>
  </div>`;
}

/* ------------------------------------------------------------------------- quota wallet */
export async function walletView() {
  const quotas = store.quotas().slice().sort((a, b) => String(a.expires_at || "9999-12-31").localeCompare(String(b.expires_at || "9999-12-31")));
  const todayStr = formatDate(new Date());
  const expired = quotas.filter((q) => q.expires_at && q.expires_at < todayStr);
  const soon = quotas.filter((q) => {
    const days = daysLeft(q.expires_at);
    return days !== null && days >= 0 && days <= 7;
  });
  const record = (q) => {
    const days = daysLeft(q.expires_at);
    const isExpired = q.expires_at && q.expires_at < todayStr;
    const isSoon = days !== null && days >= 0 && days <= 7;
    return `<div class="wallet-record"><div class="wallet-record__main"><h3>${esc(q.model)}</h3><div class="wallet-record__meta">${esc(q.amount)} · 到期：${esc(formatDate(q.expires_at))}</div></div><div class="row gap-8"><span class="badge ${isExpired ? "badge--expired" : isSoon ? "badge--pending" : "badge--active"}">${isExpired ? "已过期" : (q.expires_at ? (isSoon ? `${days} 天内到期` : "记录中") : "未填到期日")}</span><button class="icon-action" type="button" data-remove-quota="${esc(q.id)}" aria-label="删除额度记录">${icon("trash")}</button></div></div>`;
  };
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "额度钱包" }])}
    <header class="page-head"><span class="eyebrow">Quota Wallet</span><h1>每一笔额度，<br>都别忘了到期日。</h1><p>把已经领取到的免费额度记在本地钱包里，查看临近到期与已过期记录，再用参考单价估算价值。所有记录只保存在当前浏览器 localStorage，不会上传或跨设备同步。</p></header>
    <div class="grid grid--4 radar-stats">
      <div class="card glass radar-stat"><span class="eyebrow">记录总数</span><strong>${quotas.length}</strong><p>本机保存的额度记录</p></div>
      <div class="card glass radar-stat radar-stat--amber"><span class="eyebrow">7 天内到期</span><strong>${soon.length}</strong><p>请尽快使用或续期核对</p></div>
      <div class="card glass radar-stat radar-stat--rose"><span class="eyebrow">已过期</span><strong>${expired.length}</strong><p>保留记录用于复盘</p></div>
      <div class="card glass radar-stat"><span class="eyebrow">本地优先</span><strong>Local</strong><p>无账号、无云端同步</p></div>
    </div>
    <div class="checklist-layout">
      <div class="detail-main">
        <section class="glass panel">
          <div class="section-head"><div><span class="eyebrow">到期提醒</span><h2>我的额度钱包</h2><p>${quotas.length ? `共 ${quotas.length} 条记录 · 按到期日排序；已过期和 7 天内到期会单独标出。` : "还没有额度记录。领取到免费额度后，在这里记一笔，过期前心里有数。"}</p></div><span class="local-note">${icon("lock")} 仅本机保存</span></div>
          ${quotas.length ? `<div class="wallet-list">${quotas.map(record).join("")}</div>` : emptyState({ title: "钱包里还没有额度", text: "先在右侧记一笔；也可以到“我的蛋篮”查看已领取的清单。", action: `<a class="btn btn--primary" href="/benefits" data-link>去看有效福利 ${icon("arrowRight")}</a>` })}
        </section>
        <section class="glass panel">
          <div class="section-head"><div><span class="eyebrow">Value Calculator</span><h2>额度价值估算</h2><p>输入额度和一个你认可的参考单价，估算这份免费额度的参考价值。单价由你自己填写，不代表平台官方定价、转售价格或实际可兑现价值。</p></div></div>
          <form id="valueCalcForm" class="value-form">
            <div class="field"><label for="calcTokens">免费额度（Tokens）</label><input class="input" id="calcTokens" name="tokens" type="number" min="0" step="1" inputmode="numeric" placeholder="例如 1000000" required></div>
            <div class="field"><label for="calcPrice">参考单价（元 / 百万 Tokens）</label><input class="input" id="calcPrice" name="price" type="number" min="0" step="0.01" inputmode="decimal" placeholder="例如 2.00" required></div>
            <button class="btn btn--ghost" type="submit">${icon("spark")} 估算参考价值</button>
          </form>
          <div id="valueCalcOut" class="calc-out" role="status">输入额度和参考单价后，这里会显示估算过程与结果。</div>
        </section>
      </div>
      <aside>
        <div class="glass panel">
          <div class="section-head"><div><span class="eyebrow">记一笔</span><h2>添加额度记录</h2></div></div>
          <form id="walletQuotaForm" class="quota-form">
            <div class="field"><label for="walletDate">到期日</label><input class="input" id="walletDate" name="expires_at" type="date"></div>
            <div class="field"><label for="walletModel">模型 / 平台</label><input class="input" id="walletModel" name="model" placeholder="如 DeepSeek" maxlength="40" required></div>
            <div class="field"><label for="walletAmount">额度</label><input class="input" id="walletAmount" name="amount" placeholder="如 100 万 Tokens" maxlength="40" required></div>
            <button class="btn btn--mint" type="submit" style="grid-column:1/-1">${icon("plus")} 记一笔额度</button>
          </form>
          <p class="kofi-note mt-12">提醒是页面内的到期提示，不会发送短信、邮件或系统推送。请在到期前自行到官方控制台核对。</p>
        </div>
        <div class="glass panel mt-16"><h3>备份与迁移</h3><p class="small muted mb-12">导出 JSON 备份包含收藏、对比、领取清单和额度记录，不包含任何账号密码或 API Key。备份导出、导入和清空统一在“我的蛋篮”页面完成。</p><a class="btn btn--ghost btn--sm" href="/checklist" data-link>${icon("download")} 去我的蛋篮备份</a></div>
        <div class="glass panel mt-16"><p class="kofi-note">${icon("shield")} 钱包只做本地记录，不提供额度交易、代充、API 中转或账号代管。遇到要求提供密码、验证码或 API Key 的“额度迁移”，请停止操作。</p></div>
      </aside>
    </div>
  </div>`;
}

/* ------------------------------------------------------------------------- compare */
export async function compareView() {
  const ids = store.compare();
  const payload = await api.get("/api/benefits?status=all&limit=100&sort=recommend");
  const all = payload.items || [];
  const byId = new Map(all.map((b) => [b.id, b]));
  const selected = ids.map((id) => byId.get(id)).filter(Boolean);
  const candidates = all.filter((b) => !ids.includes(b.id));
  const row = (name, render) => `<tr><th scope="row">${esc(name)}</th>${selected.map((b) => `<td>${render(b)}</td>`).join("")}</tr>`;
  const table = selected.length ? `<div class="table-scroll"><table class="compare-table">
    <thead><tr><th scope="col">对比维度</th>${selected.map((b) => `<th scope="col"><a href="/benefits/${esc(b.id)}" data-link>${esc(b.title)}</a><div class="mt-8">${compareButton(b.id, b.title, true)}<span class="small muted">移出</span></div></th>`).join("")}</tr></thead>
    <tbody>
      ${row("平台", (b) => `<strong>${esc(b.platform_name)}</strong><div class="small muted">${esc(b.platform_provider_type_label || label("provider_types", b.platform_provider_type))}</div>`)}
      ${row("涉及模型", (b) => (b.models || []).length ? (b.models || []).map((m) => `<span class="chip chip--dim">${esc(m.name)}</span>`).join(" ") : "未注明")}
      ${row("资源 / 免费类型", (b) => `${esc(b.resource_type_label || label("resource_types", b.resource_type))}<div class="small muted">${esc(b.free_type_label || label("free_types", b.free_type))}</div>`)}
      ${row("免费额度", (b) => `<strong class="text-yolk">${esc(quotaShort(b))}</strong><div class="small muted">${esc(b.quota_text || "")}</div>`)}
      ${row("有效期 / 截止", (b) => `${esc(fmt(b.quota_period))}${b.activity_end_at ? `<div class="small muted">${esc(formatDate(b.activity_end_at))} ${b.status !== "expired" ? `· ${esc(countdownText(b.activity_end_at))}` : "· 已结束"}</div>` : ""}`)}
      ${row("证据等级", (b) => `${levelBadge(b.verification_level, b.verification_level_label)}<div class="small muted mt-8">最近核实 ${esc(formatDate(b.verified_at || b.updated_at))}</div>`)}
      ${row("硬条件", (b) => requirementSummary(b).map((req) => `<span class="chip ${["需实名", "需绑卡", "需邀请", "需领取任务"].includes(req) ? "chip--amber" : "chip--dim"}">${esc(req)}</span>`).join(" "))}
      ${row("领取难度", (b) => esc({ easy: "低 · 几分钟可完成", medium: "中 · 需要注册或实名", hard: "高 · 条件较多" }[b.difficulty] || "未注明"))}
      ${row("风险与透明度", (b) => esc(b.risk_note || b.platform_transparency_note || "未注明"))}
      ${row("状态", (b) => statusBadge(b))}
      ${row("下一步", (b) => `<a class="btn btn--ghost btn--sm" href="/benefits/${esc(b.id)}" data-link>看完整攻略 ${icon("arrowRight")}</a>`)}
    </tbody>
  </table></div>` : "";
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "福利对比" }])}
    <header class="page-head"><span class="eyebrow">Compare Eggs</span><h1>把几枚鸡蛋，<br>放在一张表里。</h1><p>最多同时对比 4 条福利：跨模型、跨平台看额度、有效期、证据等级、实名/绑卡门槛与风险说明。对比只帮助你把条件排在一起，不替代官方页面和你的实际需求判断。</p></header>
    ${selected.length ? `<div class="row gap-8 wrap mb-18"><span class="chip chip--yolk">已选 ${selected.length} / 4</span><button class="btn btn--quiet btn--sm" type="button" id="clearCompare">${icon("trash")} 清空对比</button>${ids.length > selected.length ? `<span class="small muted">有 ${ids.length - selected.length} 条已选记录已不存在，已忽略。</span>` : ""}</div>${table}` : emptyState({ title: "还没有放入对比的福利", text: "从下方候选列表点“加入对比”，或在福利卡 / 详情页点对比图标。最多同时对比 4 条。", action: `<a class="btn btn--ghost btn--sm" href="/benefits" data-link>去福利库挑选</a>` })}
    <section class="section">
      <div class="section-head"><div><span class="eyebrow">Add to compare</span><h2>候选福利</h2><p>点右侧图标或“加入对比”即可加入；待核验线索会保留状态徽标，便于识别它不是有效福利。</p></div><a class="btn btn--quiet btn--sm" href="/benefits?status=all" data-link>查看全部福利 ${icon("arrowRight")}</a></div>
      <div class="compare-picker glass"><div class="compare-picker__grid">${candidates.slice(0, 30).map((b) => `<div class="compare-pick"><div class="compare-pick__main"><div class="chips mb-8">${statusBadge(b)}${levelBadge(b.verification_level, b.verification_level_label)}</div><a class="btn-link" href="/benefits/${esc(b.id)}" data-link><strong>${esc(b.title)}</strong></a><div class="small muted mt-8">${esc(b.platform_name)} · ${esc(quotaShort(b))}</div></div>${compareButton(b.id, b.title, true)}</div>`).join("") || `<p class="small muted">所有收录条目都已在对比列表中。</p>`}</div>${candidates.length > 30 ? `<p class="small muted mt-12">仅显示前 30 条，更多福利可到福利库挑选。</p>` : ""}</div>
    </section>
  </div>`;
}

/* ------------------------------------------------------------------------- checklist */
export async function checklistView() {
  const items = store.checklist();
  const quotas = store.quotas();
  const favorites = store.favorites();
  const claimed = items.filter((i) => i.status === "claimed").length;
  const requestedGroups = ["free_api", "free_trial", "cloud_credit", "open_source_tool"];
  const grouped = new Map();
  items.forEach((item) => {
    const key = item.category || "other";
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(item);
  });
  const groupKeys = [...requestedGroups.filter((key) => grouped.has(key)), ...[...grouped.keys()].filter((key) => !requestedGroups.includes(key))];
  const renderItem = (item) => {
    const done = item.steps.filter((s) => s.done).length;
    const url = safeUrl(item.claim_url);
    return `<article class="check-item" data-check-id="${esc(item.benefit_id)}">
      <div class="check-item__head"><div><h3><a class="btn-link" href="/benefits/${esc(item.benefit_id)}" data-link>${esc(item.title)}</a></h3><div class="check-item__meta">${esc(item.platform_name)} · ${esc(formatDate(item.created_at))} 加入${item.status === "claimed" ? " · 已标记领取" : ""} · <span class="chip chip--dim">${esc(label("resource_types", item.category || "other"))}</span></div></div><div class="chips"><span class="badge badge--${item.status === "claimed" ? "active" : "pending"}">${item.status === "claimed" ? "已标记领取" : "待领取"}</span></div></div>
      ${item.steps?.length ? `<ul class="check-steps">${item.steps.map((step, i) => `<li class="${step.done ? "is-done" : ""}"><input type="checkbox" data-check-step="${esc(item.benefit_id)}" data-step-index="${i}" ${step.done ? "checked" : ""}><span>${esc(step.text)}</span></li>`).join("")}</ul>` : `<p class="small muted">这条记录没有步骤，请回到详情页查看领取说明。</p>`}
      <div class="check-note"><label class="field-label" for="note-${esc(item.benefit_id)}">备注</label><input class="input input--sm" id="note-${esc(item.benefit_id)}" data-check-note="${esc(item.benefit_id)}" value="${esc(item.note || "")}" maxlength="200" placeholder="例如：需要学生认证 / 下月到期"></div>
      <div class="check-item__foot"><span class="small muted">已完成 ${done} / ${item.steps?.length || 0} 步</span><div class="row gap-6 wrap">${url ? `<button class="btn btn--ghost btn--sm" type="button" data-external="${esc(url)}" data-check-title="${esc(item.title)}">${icon("external")} 去领取</button>` : ""}<button class="btn btn--mint btn--sm" type="button" data-mark-claimed="${esc(item.benefit_id)}" ${item.status === "claimed" ? "disabled" : ""}>${icon("check")} ${item.status === "claimed" ? "已领取" : "标记已领取"}</button><button class="btn btn--quiet btn--sm" type="button" data-remove-check="${esc(item.benefit_id)}" aria-label="移出清单">${icon("trash")}</button></div></div>
    </article>`;
  };
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "我的领取清单" }])}
    <header class="page-head"><span class="eyebrow">Local Checklist</span><h1>你的篮子，<br>只放在这台设备上。</h1><p>领取清单、收藏和额度记录保存在当前浏览器（localStorage），没有账号、没有云端同步。清空站点数据前，请先导出备份。</p></header>
    <div class="checklist-layout">
      <div>
        <div class="glass panel">
          <div class="section-head"><div><span class="eyebrow">领取进度</span><h2>我的领取清单</h2><p>${items.length ? `共 ${items.length} 条 · ${claimed} 条已领取 · 每一步都可以自己勾选。` : "还没有条目。到有效福利详情页点“加入清单”。"}</p></div><span class="local-note">${icon("lock")} 仅本机保存</span></div>
          ${items.length ? groupKeys.map((key) => `<section class="check-group">
            <div class="check-group__head"><span class="chip">${esc(key === "other" ? "未分类" : label("resource_types", key))}</span><span class="small muted">${grouped.get(key).length} 条 · 按资源类型归类</span></div>
            ${grouped.get(key).map(renderItem).join("")}
          </section>`).join("") : emptyState({ title: "领取清单还是空的", text: "去有效福利里挑一条，在卡片或详情页点“加入清单”。清单只保存在本机。", action: `<a class="btn btn--primary" href="/benefits" data-link>浏览有效福利 ${icon("arrowRight")}</a>` })}
        </div>
        ${favorites.length ? `<section class="glass panel mt-22"><div class="section-head"><div><span class="eyebrow">收藏</span><h2>稍后再看（${favorites.length}）</h2></div></div><div class="row gap-8 wrap">${favorites.map((id) => `<a class="btn btn--ghost btn--sm" href="/benefits/${esc(id)}" data-link>${esc(id)}</a>`).join("")}</div></section>` : ""}
      </div>
      <aside>
        <div class="glass panel">
          <div class="section-head"><div><span class="eyebrow">额度备忘</span><h2>已领取额度记录</h2></div></div>
          <form id="quotaForm" class="quota-form">
            <div class="field"><label for="quotaDate">到期日</label><input class="input" id="quotaDate" name="expires_at" type="date"></div>
            <div class="field"><label for="quotaModel">模型 / 平台</label><input class="input" id="quotaModel" name="model" placeholder="如 DeepSeek" maxlength="40"></div>
            <div class="field"><label for="quotaAmount">额度</label><input class="input" id="quotaAmount" name="amount" placeholder="如 100 万 Tokens" maxlength="40"></div>
            <button class="btn btn--mint" type="submit" style="grid-column:1/-1">${icon("plus")} 记一笔额度</button>
          </form>
          <div class="quota-record-list">${quotas.map((record) => `<div class="quota-record"><div class="flex-between gap-8"><div><h4>${esc(record.model)}</h4><p>到期：${esc(formatDate(record.expires_at))}${record.expires_at && record.expires_at < new Date().toISOString().slice(0, 10) ? " · 已过期" : ""}</p></div><button class="icon-action" type="button" data-remove-quota="${esc(record.id)}" aria-label="删除额度记录">${icon("trash")}</button></div><strong>${esc(record.amount)}</strong></div>`).join("") || `<p class="small muted mt-16">还没有额度记录。领取到额度后记一笔，过期前心里有数。</p>`}</div>
        </div>
        <div class="glass panel mt-16">
          <h3>备份与迁移</h3><p class="small muted mb-12">导出的是一个 JSON 文件，包含收藏、领取清单和额度记录，不包含任何账号密码。</p>
          <div class="row gap-8 wrap">
            <button class="btn btn--ghost btn--sm" type="button" id="exportChecklist">${icon("download")} 导出备份</button>
            <button class="btn btn--ghost btn--sm" type="button" id="importChecklistBtn">${icon("upload")} 导入备份</button>
            <input type="file" id="importChecklistFile" accept="application/json,.json" hidden>
            <button class="btn btn--quiet btn--sm" type="button" id="clearChecklist">${icon("trash")} 清空本机数据</button>
          </div>
          <p class="kofi-note mt-12">清空只影响当前浏览器中的清单，不会影响站点数据。操作前建议先导出备份。</p>
        </div>
        <div class="glass panel mt-16"><h3>额度提醒与算账</h3><p class="small muted">领取到的额度可以到独立页面统一计算到期提醒与参考价值。</p><a class="btn btn--ghost btn--sm mt-12" href="/wallet" data-link>${icon("clock")} 打开额度钱包 ${icon("arrowRight")}</a></div>
      </aside>
    </div>
  </div>`;
}

/* ------------------------------------------------------------------------- submit */
export async function submitView() {
  const raw = parseQuery();
  const prefill = { platform_name: "", claim_url: "", model_name: "", description: "", evidence_url: "" };
  if (raw.benefit_id) {
    try {
      const b = await api.get(`/api/benefits/${encodeURIComponent(raw.benefit_id)}`);
      prefill.platform_name = b.platform_name || ""; prefill.claim_url = b.claim_url || "";
      prefill.model_name = (b.models || []).map((m) => m.name).join("、"); prefill.description = b.summary || "";
      prefill.evidence_url = b.source_url || b.official_docs_url || "";
    } catch { /* keep empty prefill */ }
  }
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "提交线索" }])}
    <header class="page-head"><span class="eyebrow">Community Clue</span><h1>看到新福利，<br>或者发现规则变了？</h1><p>提交会先进入待核验队列，由管理员人工确认来源与额度后才可能成为有效福利。请尽量给出官方来源；只有一句“某群说免费”的线索通过率会很低。</p></header>
    <div class="detail-layout">
      <div class="detail-main">
        <form class="form-card glass" id="submissionForm" novalidate>
          <div class="form-grid">
            <div class="field"><label for="subPlatform">平台名称 *</label><input class="input" id="subPlatform" name="platform_name" value="${esc(prefill.platform_name)}" maxlength="80" placeholder="例如：智谱 BigModel" required><div class="field-error">请填写平台名称</div></div>
            <div class="field"><label for="subModel">涉及模型 *</label><input class="input" id="subModel" name="model_name" value="${esc(prefill.model_name)}" maxlength="80" placeholder="例如：GLM-4.7-Flash" required><div class="field-error">请填写模型名称</div></div>
            <div class="field"><label for="subUrl">领取入口链接 *</label><input class="input" id="subUrl" name="claim_url" value="${esc(prefill.claim_url)}" maxlength="500" placeholder="https://…" inputmode="url" required><div class="field-error">请填写一个合法的 http(s) 链接</div></div>
            <div class="field"><label for="subEvidence">官方来源或证据链接 *</label><input class="input" id="subEvidence" name="evidence_url" value="${esc(prefill.evidence_url)}" maxlength="500" placeholder="https://…" inputmode="url" required><div class="field-error">请填写一个合法的 http(s) 证据链接</div></div>
            <div class="field full"><label for="subDesc">说明 *</label><textarea class="textarea" id="subDesc" name="description" maxlength="800" placeholder="额度、有效期、是否需要实名/绑卡/邀请、你在哪里看到的…" required>${esc(prefill.description)}</textarea><div class="field-hint">最多 800 字。请勿填写账号、密码、验证码或 API Key。</div><div class="field-error">请补充至少 4 个字的说明</div></div>
            <div class="field full"><label for="subSteps">领取步骤（可选，每行一步）</label><textarea class="textarea" id="subSteps" name="steps" maxlength="1500" placeholder="注册并登录官方平台&#10;进入活动页或模型体验页&#10;按页面提示查看免费额度"></textarea></div>
            <div class="field full"><label for="subNote">提交人备注（可选）</label><input class="input" id="subNote" name="submitter_note" maxlength="400" placeholder="例如：活动页近期有更新，建议核对截图"></div>
            <div class="field-full" style="position:absolute;left:-9999px" aria-hidden="true"><label for="subSite">网站</label><input id="subSite" name="website" tabindex="-1" autocomplete="off"></div>
          </div>
          <div class="alert alert--info mt-16">${icon("info")} 提交即表示你确认信息不是付费推广或恶意链接。管理员会在后台人工核验，证据越完整越容易通过。我们有每分钟最多 5 条的提交限制，重复链接会被拦截并返回已有提交编号。</div>
          <div class="form-actions"><button class="btn btn--primary btn--lg" type="submit" id="submitBtn">${icon("arrowRight")} 提交待核验线索</button><span class="small muted">提交后你会收到线索编号，可稍后查看处理状态。</span></div>
          <div id="submissionResult" aria-live="polite"></div>
        </form>
      </div>
      <aside class="detail-side">
        <div class="glass side-card"><h3>提交前检查</h3><ul class="steps"><li>链接能否直接打开，是否为官方或明确标注的第三方平台。</li><li>额度与有效期是否写清楚，避免只写“很多”。</li><li>是否需要实名、绑卡、邀请或完成任务。</li><li>有没有旧的活动页已经失效，或需要特定地区/新用户。</li></ul></div>
        <div class="glass side-card"><h3>线索去哪了？</h3><p class="small muted">提交 → 管理员查看 → 要求补充证据或直接核实 → 确认有效后以 A/B 级进入福利库；无法核实或已失效则标记为待核验/失效并保留说明。</p></div>
      </aside>
    </div>
  </div>`;
}

/* ------------------------------------------------------------------------- about */
export async function aboutView() {
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "关于本站" }])}
    <header class="page-head"><span class="eyebrow">About</span><h1>一枚留在篮子里的蛋。</h1><p>赛博鸡蛋篮子（Cyber Egg Basket）站名里的“蛋”，来自我们想给国产大模型日新月异的福利列表做减法的念头：鸡蛋很多，但不是每一枚都值得你伸手。</p></header>
    <div class="detail-layout">
      <div class="detail-main">
        <section class="glass panel"><h2>我们整理什么</h2><p style="color:var(--text-soft);line-height:1.9">本站把国产大模型平台公开的免费 API、Tokens、代金券、网页/App 免费体验与限时活动整理成可筛选的福利条目，并记录来源链接、证据等级、额度有效期、硬条件、核验记录和最近变化。所有福利均指向平台官方入口或明确标注的第三方平台，不提供 API 中转、代充、代注册或额度转售。</p></section>
        <section class="glass panel"><h2>我们如何判断</h2><p style="color:var(--text-soft);line-height:1.9">一条福利要进入有效列表，需要至少一位管理员确认其来源、额度/免费方式与当前状态。证据等级描述的是来源与核验程度，不是额度价值。待核验线索和失效条目会保留在页面里用于发现入口和避坑，但不会计入有效福利数量。</p><div class="alert alert--warn mt-18">${icon("alert")} 模型能力、安全性、合规性不在本站评价范围。福利规则可能随时变化，请以官方页面为准。</div></section>
        <section class="glass panel"><h2>边界与隐私</h2><p style="color:var(--text-soft);line-height:1.9">本站无账号系统，不要求注册登录；领取清单、收藏与额度记录只保存在你的浏览器本地。我们不会向你索取密码、验证码或 API Key，也不会代你完成任何领取流程。</p><div class="source-links mt-16"><a class="source-link" href="/how-to-play" data-link>${icon("book")} 玩法介绍</a><a class="source-link" href="/privacy" data-link>${icon("lock")} 隐私与免责声明</a></div></section>
      </div>
      <aside class="detail-side">
        <div class="glass side-card"><h3>本站做了什么</h3><div class="info-grid" style="grid-template-columns:1fr"><div class="info-cell"><span>数据更新</span><strong>${esc(formatDate(state.config?.site?.baseline_date || new Date()))}</strong></div><div class="info-cell"><span>有效福利</span><strong>${esc(state.config?.counts?.benefits_active ?? "—")} 条</strong></div><div class="info-cell"><span>核验方式</span><strong>人工逐条确认 + 证据链接</strong></div></div></div>
        <div class="glass side-card"><h3>信息质量分</h3><p class="small muted">信息质量分只衡量信息完整度（来源、额度、时效、步骤、API 证据、平台透明度），不代表模型能力、安全性、平台推荐或领取成功率。</p></div>
      </aside>
    </div>
  </div>`;
}

export async function privacyView() {
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "隐私与免责声明" }])}
    <header class="page-head"><span class="eyebrow">Privacy & Disclaimer</span><h1>你的数据，<br>留在你的浏览器里。</h1><p>本站没有用户账号，不收集手机号、密码、验证码或 API Key。我们只保留你主动提交的线索内容和必要的时间记录。</p></header>
    <div class="glass panel">
      <h2>本地保存</h2><p class="muted mb-18">收藏、领取清单与额度记录保存在你当前浏览器的 localStorage。它们不会上传到本站服务器，也不会跨设备同步；清除浏览器站点数据或点击“清空本机数据”会删除它们。</p>
      <h2>我们收到什么</h2><p class="muted mb-18">当你主动提交线索时，表单中的平台、模型、领取链接、证据链接、说明、步骤、可选备注和必要的防护记录（IP 限流）会发送到服务器用于人工核验和反滥用。请不要在表单里填写账号密码、验证码或 API Key。</p>
      <h2>免责声明</h2><p class="muted mb-18">本站是第三方信息整理与核验状态展示工具，不提供 API 中转、代充、代注册或额度转售，与各模型厂商及平台不存在代理或保证关系。所有福利规则、额度、资格和可用性均以平台官方页面为准，本站不保证领取成功或持续可用。</p>
      <h2>外部链接</h2><p class="muted">领取、注册与文档按钮均可能离开本站并前往第三方网站。离开前会明确提示目标域名；请自行核对地址栏并阅读目标网站的隐私条款。</p>
    </div>
  </div>`;
}

export async function notFoundView() {
  return `<div class="container" style="padding:60px 0 80px">${emptyState({ title: "这一格篮子还没编好", text: "页面可能已移动、链接有误，或者这是尚未收录的内容。", action: `<a class="btn btn--primary" href="/" data-link>${icon("basket")} 回首页</a>` })}</div>`;
}

/* ------------------------------------------------------------------------- binders */
/* 角色台词互动：点击模型详情页的角色半身像，从该角色两句原文台词中随机播放一句。
   气泡只在当前模型 hero 内部出现，由 placeBubble 实测几何定位到人物左侧空白区
   （按钮下方、文字介绍右侧），不遮挡文字与角色；3.8 秒后自动收起。
   另附桌面端轻量互动：鼠标在 hero 内移动时角色轻微注视（±3px），悬停微放大由 CSS 负责。 */
export function bindCharacterTalk(root = document) {
  initCharacterInteractions(root);
}

export function bindGenericCopy(root = document) {
  root.querySelectorAll("[data-copy]").forEach((btn) => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = "1";
    btn.addEventListener("click", async () => {
      let text = "";
      try { text = decodeURIComponent(atob(btn.dataset.copy)); } catch { return; }
      try {
        await navigator.clipboard.writeText(text);
        toast("摘要与链接已复制");
      } catch {
        const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); toast("摘要与链接已复制"); } catch { toast("复制失败，请手动复制。", "error"); }
        ta.remove();
      }
    });
  });
}

export function bindWalletView(root = document) {
  const form = root.querySelector("#walletQuotaForm");
  if (form) form.addEventListener("submit", (event) => {
    event.preventDefault();
    const fd = new FormData(form);
    const model = String(fd.get("model") || "").trim();
    const amount = String(fd.get("amount") || "").trim();
    const expires = String(fd.get("expires_at") || "");
    if (!model || !amount) { toast("请填写模型/平台和额度。", "error"); return; }
    store.addQuota({ model, amount, expires_at: expires });
    toast("额度记录已保存到本机。");
    navigate(location.pathname);
  });
  root.querySelectorAll("[data-remove-quota]").forEach((btn) => {
    btn.addEventListener("click", () => {
      store.removeQuota(btn.dataset.removeQuota);
      toast("已删除额度记录。");
      navigate(location.pathname);
    });
  });
  const calcForm = root.querySelector("#valueCalcForm");
  const calcOut = root.querySelector("#valueCalcOut");
  if (calcForm && calcOut) calcForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const fd = new FormData(calcForm);
    const tokens = Number(fd.get("tokens"));
    const price = Number(fd.get("price"));
    if (!Number.isFinite(tokens) || tokens < 0 || !Number.isFinite(price) || price < 0) {
      calcOut.textContent = "请输入有效的非负额度与参考单价。";
      return;
    }
    const value = (tokens / 1000000) * price;
    calcOut.innerHTML = `<strong>约 ¥${value.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong><span>计算：${fmtNumber(tokens)} Tokens ÷ 1,000,000 × ¥${price} / 百万 Tokens。仅为按你输入的单价估算，不代表官方定价或可转售价值。</span>`;
  });
}

export function bindCompareView(root = document) {
  const clearBtn = root.querySelector("#clearCompare");
  if (!clearBtn) return;
  clearBtn.addEventListener("click", () => {
    confirmModal({
      title: "清空对比列表？",
      body: "<p>已选中的福利会从对比列表移除，不会影响收藏、领取清单和额度钱包。此操作只保存在当前浏览器。</p>",
      confirmText: "确认清空",
      danger: true,
      onConfirm: () => { store.clearCompare(); toast("已清空对比列表。"); navigate(location.pathname); },
    });
  });
}

export function bindChecklistView(root = document) {
  root.querySelectorAll("[data-check-step]").forEach((box) => {
    box.addEventListener("change", () => {
      store.toggleStep(box.dataset.checkStep, Number(box.dataset.stepIndex));
      navigate(location.pathname + location.search);
    });
  });
  root.querySelectorAll("[data-check-note]").forEach((input) => {
    input.addEventListener("change", () => {
      store.updateChecklistNote(input.dataset.checkNote, input.value);
      toast("备注已保存到本机。");
    });
  });
  root.querySelectorAll("[data-remove-check]").forEach((btn) => {
    btn.addEventListener("click", () => { store.removeFromChecklist(btn.dataset.removeCheck); navigate(location.pathname); });
  });
  root.querySelectorAll("[data-mark-claimed]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.markClaimed;
      const done = store.checklist().find((x) => x.benefit_id === id)?.steps || [];
      done.forEach((s) => { s.done = true; });
      store.saveChecklist(store.checklist());
      store.setChecklistStatus(id, "claimed");
      toast("已标记领取，请记录到期日。");
      navigate(location.pathname);
    });
  });
  root.querySelectorAll("[data-remove-quota]").forEach((btn) => {
    btn.addEventListener("click", () => { store.removeQuota(btn.dataset.removeQuota); navigate(location.pathname); });
  });
  root.querySelectorAll("[data-check-title]").forEach((btn) => {
    btn.addEventListener("click", (event) => { event.preventDefault(); externalModal(btn.dataset.external, btn.dataset.checkTitle); });
  });
  const quotaForm = root.querySelector("#quotaForm");
  if (quotaForm) quotaForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const fd = new FormData(quotaForm);
    const model = String(fd.get("model") || "").trim(), amount = String(fd.get("amount") || "").trim(), expires = String(fd.get("expires_at") || "");
    if (!model || !amount) { toast("请填写模型/平台和额度。", "error"); return; }
    store.addQuota({ model, amount, expires_at: expires });
    toast("额度记录已保存到本机。");
    navigate(location.pathname);
  });
  const exportBtn = root.querySelector("#exportChecklist");
  if (exportBtn) exportBtn.addEventListener("click", () => {
    const blob = new Blob([store.exportAll()], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `cyber-egg-basket-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    URL.revokeObjectURL(a.href); toast("备份已导出");
  });
  const importBtn = root.querySelector("#importChecklistBtn"), fileInput = root.querySelector("#importChecklistFile");
  if (importBtn && fileInput) {
    importBtn.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0]; if (!file) return;
      try { store.importAll(JSON.parse(await file.text())); toast("已导入本机清单数据。"); navigate(location.pathname); }
      catch (error) { toast(error.message || "导入失败，请确认是本站导出的 JSON。", "error"); }
    });
  }
  const clearBtn = root.querySelector("#clearChecklist");
  if (clearBtn) clearBtn.addEventListener("click", () => {
    confirmModal({ title: "清空本机清单数据？", body: "<p>收藏、领取清单和额度记录都会被删除，且无法恢复。此操作只影响当前浏览器，不会删除站点上的任何福利条目。</p>", confirmText: "确认清空", danger: true,
      onConfirm: () => { store.clearAll(); toast("本机清单已清空。"); navigate(location.pathname); } });
  });
}

export function bindSubmissionView(root = document, { onSubmitted } = {}) {
  const form = root.querySelector("#submissionForm");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fd = new FormData(form);
    const payload = {
      platform_name: String(fd.get("platform_name") || "").trim(), model_name: String(fd.get("model_name") || "").trim(),
      claim_url: String(fd.get("claim_url") || "").trim(), evidence_url: String(fd.get("evidence_url") || "").trim(),
      description: String(fd.get("description") || "").trim(), steps: String(fd.get("steps") || "").trim(),
      submitter_note: String(fd.get("submitter_note") || "").trim(), website: String(fd.get("website") || ""),
    };
    let ok = true;
    [["subPlatform", payload.platform_name.length >= 1], ["subModel", payload.model_name.length >= 1], ["subUrl", /^https?:\/\//i.test(payload.claim_url)], ["subEvidence", /^https?:\/\//i.test(payload.evidence_url)], ["subDesc", payload.description.length >= 4]].forEach(([id, valid]) => {
      const field = form.querySelector(`#${id}`)?.closest(".field"); field?.classList.toggle("has-error", !valid); if (!valid) ok = false;
    });
    if (!ok) { toast("请先补全标红的必填项。", "error"); return; }
    const button = form.querySelector("#submitBtn"); button.disabled = true; button.textContent = "提交中…";
    const box = form.querySelector("#submissionResult");
    try {
      const res = await api.post("/api/submissions", payload);
      box.innerHTML = `<div class="success-panel"><div class="success-panel__egg">${eggSvg()}</div><h3>线索已收到，编号 ${esc(res.id)}</h3><p>它会先进入待核验队列，管理员核实来源与额度后才可能成为有效福利。请保存编号，之后可通过下方状态查询。</p><div class="row gap-8 wrap" style="justify-content:center"><a class="btn btn--ghost btn--sm" href="/benefits?status=pending" data-link>看看待核验线索</a><a class="btn btn--primary btn--sm" href="/submit/status?id=${esc(res.id)}" data-link>查看处理状态</a></div></div>`;
      form.reset(); form.querySelector("#submissionResult").scrollIntoView({ behavior: "smooth", block: "center" });
      onSubmitted?.(res);
    } catch (error) {
      box.innerHTML = `<div class="alert alert--warn mt-16" role="alert">${icon("alert")} ${esc(error.message || "提交失败，请稍后重试。")}</div>`;
    } finally { button.disabled = false; button.innerHTML = `${icon("arrowRight")} 再次提交线索`; }
  });
}

export async function submissionStatusView() {
  const raw = parseQuery();
  const id = (raw.id || "").trim();
  let result = null, error = "";
  if (id) { try { result = await api.get(`/api/submissions/${encodeURIComponent(id)}`); } catch (err) { error = err.message || "没有找到这条线索。"; } }
  return `<div class="container">
    ${crumbs([{ label: "首页", href: "/" }, { label: "线索状态查询" }])}
    <header class="page-head"><span class="eyebrow">Clue Status</span><h1>我提交的线索，<br>走到哪一步了？</h1><p>输入提交时获得的线索编号。只有被管理员确认并写入福利库后，线索才会以有效福利出现；被驳回的线索不会出现在有效列表。</p></header>
    <div class="glass panel" style="max-width:680px">
      <form id="statusForm" class="row gap-8 wrap"><div class="search-field" style="flex:1 1 260px">${icon("search")}<input id="statusId" value="${esc(id)}" placeholder="如 sub-xxxxxxxxxx" aria-label="线索编号"></div><button class="btn btn--primary" type="submit">查询状态</button></form>
      ${error ? `<div class="alert alert--danger mt-16">${icon("alert")} ${esc(error)}</div>` : ""}
      ${result ? `<div class="mt-22"><div class="result-meta"><strong>${esc(result.id)}</strong> · ${esc(result.title || [result.platform_name, result.model_name].filter(Boolean).join(" · ") || "福利线索")}</div><div class="info-grid"><div class="info-cell"><span>状态</span><strong>${esc(result.status_label || { pending: "待处理", approved: "已通过并生成待核验福利", rejected: "已驳回" }[result.status] || result.status)}</strong></div><div class="info-cell"><span>提交时间</span><strong>${esc(formatDate(result.created_at, true))}</strong></div><div class="info-cell"><span>平台</span><strong>${esc(result.platform_name || "未注明")}</strong></div><div class="info-cell"><span>管理员说明</span><strong>${esc(result.admin_note || result.review_note || "暂无补充说明")}</strong></div></div>${(result.benefit_id || result.created_benefit_id) ? `<div class="alert alert--info mt-16">${icon("info")} 这条线索已通过初审并生成待核验条目。 <a class="btn-link" href="/benefits/${esc(result.benefit_id || result.created_benefit_id)}" data-link>查看福利页面（以核验状态为准）</a></div>` : ""}</div>` : ""}
      ${!id ? `<p class="small muted mt-16">还没有编号？<a class="btn-link" href="/submit" data-link>去提交一条线索</a>。</p>` : ""}
    </div>
  </div>`;
}

export function bindStatusView(root = document) {
  const form = root.querySelector("#statusForm");
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const id = form.querySelector("#statusId").value.trim();
    if (!id) { toast("请输入线索编号。", "error"); return; }
    navigate(`/submit/status?id=${encodeURIComponent(id)}`);
  });
}

export function bindFilterForm(form, path) {
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const params = {};
    new FormData(form).forEach((value, key) => { if (String(value).trim()) params[key] = String(value).trim(); });
    // keep current status segment if it is driven by data-set-param buttons
    const status = parseQuery().status; if (status && !params.status) params.status = status;
    navigate(queryUrl(path, params));
  });
  form.querySelectorAll("[data-set-param]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const params = {}; new FormData(form).forEach((value, key) => { if (String(value).trim()) params[key] = String(value).trim(); });
      params[btn.dataset.setParam] = btn.dataset.value;
      navigate(queryUrl(path, params));
    });
  });
  form.querySelectorAll("select").forEach((select) => select.addEventListener("change", () => form.requestSubmit()));
  form.querySelectorAll('input[type="checkbox"]').forEach((box) => box.addEventListener("change", () => form.requestSubmit()));
}

export function bindDetailTabs(root = document) {
  const tabs = [...root.querySelectorAll("[data-detail-tab]")];
  const panels = [...root.querySelectorAll("[data-detail-panel]")];
  if (!tabs.length || !panels.length) return;
  const names = tabs.map((tab) => tab.dataset.detailTab);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const activate = (name, { focus = false, updateHash = false } = {}) => {
    if (!names.includes(name)) return;
    tabs.forEach((tab) => {
      const on = tab.dataset.detailTab === name;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus();
    });
    panels.forEach((panel) => { panel.hidden = panel.dataset.detailPanel !== name; });
    if (updateHash) history.replaceState(null, "", name === "overview" ? location.pathname + location.search : `#${name}`);
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => activate(tab.dataset.detailTab, { updateHash: true }));
    tab.addEventListener("keydown", (event) => {
      let next = -1;
      if (event.key === "ArrowRight") next = (i + 1) % tabs.length;
      else if (event.key === "ArrowLeft") next = (i - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      if (next < 0) return;
      event.preventDefault();
      activate(tabs[next].dataset.detailTab, { focus: true, updateHash: true });
    });
  });
  root.querySelectorAll("[data-detail-tab-link]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activate(btn.dataset.detailTabLink, { updateHash: true });
      root.querySelector(".detail-tabs")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    });
  });
  const fromHash = location.hash.replace(/^#/, "");
  if (names.includes(fromHash)) activate(fromHash);
}

export function bindAllViewActions() {
  bindStandardActions();
  bindChecklistActions();
  bindGenericCopy();
}

export { bindExternalLinks };
