/* Shared visual components (plain functions returning HTML). */
import { escapeHtml, fmtNumber, quotaShort, requirementSummary, store, countdownText, formatDate, safeUrl, qs, qsa, navigate } from "./api.js";
import { characterAvatarFor, characterPortraitFor } from "./characters/config.js";

const ICON_PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  arrowUpRight: '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  bookmark: '<path d="M6 4h12v17l-6-4-6 4z"/>',
  bookmarkOn: '<path d="M6 4h12v17l-6-4-6 4z" fill="currentColor"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  copy: '<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  shield: '<path d="M12 3 4.5 6v5.3c0 4.5 3.1 8.4 7.5 9.7 4.4-1.3 7.5-5.2 7.5-9.7V6z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>',
  download: '<path d="M12 4v11"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/>',
  upload: '<path d="M12 16V5"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.7-3.5L5 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.7 3.5L19 16"/><path d="M20 20v-4h-4"/>',
  alert: '<path d="M12 4 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
  edit: '<path d="m4 20 4.5-1 10-10-3.5-3.5-10 10z"/><path d="m13 7 3.5 3.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v17H6a2 2 0 0 0-2 2z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
  egg: '<path d="M12 3c4 0 7 5.4 7 10.2C19 17.6 16 21 12 21s-7-3.4-7-7.8C5 8.4 8 3 12 3z"/>',
  basket: '<path d="M3 9h18l-2.2 10.2a2 2 0 0 1-2 1.6H7.2a2 2 0 0 1-2-1.6z"/><path d="m8 9 2-5M16 9l-2-5M8 13v4M12 13v4M16 13v4"/>',
  compare: '<rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/><path d="M10 9h4M10 15h4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H4v2a4 4 0 0 0 4 4M16 6h4v2a4 4 0 0 1-4 4"/><path d="M12 13v4M8 21h8M10 17h4"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.8 2-1.8 0-.8-.5-1.3-.5-2.1 0-1.1.9-1.8 2.1-1.8H18a3 3 0 0 0 3-3.1C20.7 7.2 16.9 3 12 3z"/><circle cx="7.8" cy="11" r="1"/><circle cx="10.5" cy="7.3" r="1"/><circle cx="15.2" cy="7.6" r="1"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19"/>',
  moon: '<path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5z"/>',
  up: '<path d="m5 15 7-7 7 7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  minus: '<path d="M5 12h14"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  quote: '<path d="M9 7H5v5h4v-1c0 2-1 3-3 4M19 7h-4v5h4v-1c0 2-1 3-3 4"/>',
  mascot: '<path d="M12 3l2.5 5.2 5.5.8-4 3.9.9 5.6L12 15.9 7.1 18.5 8 12.9 4 9l5.5-.8z"/>',
};

export function icon(name, className = "") {
  const path = ICON_PATHS[name] || ICON_PATHS.info;
  return `<span class="icon ${className}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${path}</svg></span>`;
}

export function brandMark() {
  return `<svg class="brand-mark" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="17" fill="#0e1821" stroke="rgba(183,207,226,.16)"/><path d="M8 39c8 10 40 10 48 0l-5 14H13z" fill="#253442"/><path d="M17 40c0-12 7-21 15-21s15 9 15 21c0 5-6 9-15 9s-15-4-15-9z" fill="#ffd166"/><path d="M25 26c3-4 8-5 12-3" fill="none" stroke="#fff3c8" stroke-linecap="round" stroke-width="2.5" opacity=".8"/><path d="M13 40h38" stroke="#7f93a6" stroke-linecap="round" stroke-width="2" opacity=".7"/></svg>`;
}

export function eggSvg(className = "") {
  return `<svg class="${className}" viewBox="0 0 48 60" aria-hidden="true"><defs><linearGradient id="eggG" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffe8a6"/><stop offset="1" stop-color="#f2b949"/></linearGradient></defs><path d="M24 2C35 2 44 20 44 35c0 13-9 23-20 23S4 48 4 35C4 20 13 2 24 2z" fill="url(#eggG)"/><path d="M15 18c4-7 12-9 18-6" fill="none" stroke="#fff5d7" stroke-linecap="round" stroke-width="3" opacity=".75"/></svg>`;
}

export function levelBadge(level, label = "") {
  const short = { A: "A 级已核验", B: "B 级部分核验", C: "C 级待核验" }[level] || level || "未分级";
  return `<span class="badge badge--${String(level || "c").toLowerCase()}" title="${escapeHtml(label)}">${short}</span>`;
}

export function levelLabel(level) {
  return { A: "A 级 · 官方页面或官方文档", B: "B 级 · 官方入口线索 / 部分核验", C: "C 级 · 社区线索 / 待核验" }[level] || "";
}

export function statusBadge(row) {
  const status = row.status || "pending";
  const text = { active: "有效福利", pending: "待核验线索", expired: "已失效" }[status] || status;
  return `<span class="badge badge--${status}">${text}</span>`;
}

export function platformDot(type) {
  const cls = type === "vendor_official" ? "official" : (type === "third_party" ? "third" : "");
  return `<i class="${cls}"></i>`;
}

export function requirementPills(benefit, limit = 4) {
  return requirementSummary(benefit).slice(0, limit).map((req) => {
    const warn = ["需实名", "需绑卡", "需邀请", "需领取任务"].includes(req);
    return `<span class="chip ${warn ? "chip--amber" : "chip--dim"}">${escapeHtml(req)}</span>`;
  }).join("");
}

export function favoriteButton(id, label = "收藏") {
  const on = store.isFavorite(id);
  return `<button class="icon-action ${on ? "is-on" : ""}" type="button" data-favorite="${escapeHtml(id)}" aria-label="${on ? "取消收藏" : "收藏"} ${escapeHtml(label)}" aria-pressed="${on}">${icon(on ? "bookmarkOn" : "bookmark")}</button>`;
}

export function checklistButton(id) {
  const on = store.hasChecklist(id);
  return `<button class="icon-action ${on ? "is-on" : ""}" type="button" data-add-checklist="${escapeHtml(id)}" aria-label="${on ? "已加入清单" : "加入清单"}" title="${on ? "已加入清单" : "加入清单"}">${icon(on ? "check" : "plus")}</button>`;
}

export function compareButton(id, label = "加入对比", refresh = false) {
  const on = store.isCompare(id);
  return `<button class="icon-action ${on ? "is-on" : ""}" type="button" data-compare="${escapeHtml(id)}" ${refresh ? 'data-compare-refresh="1"' : ""} aria-pressed="${on}" aria-label="${on ? "移出对比" : "加入对比"} ${escapeHtml(label)}" title="${on ? "移出对比" : "加入对比"}">${icon(on ? "check" : "compare")}</button>`;
}

const MODEL_ICONS = {
  deepseek: "/static/assets/icons/deepseek.png",
  qwen: "/static/assets/icons/qwen.png",
  kimi: "/static/assets/icons/kimi.png",
  glm: "/static/assets/icons/glm.png",
  doubao: "/static/assets/icons/doubao.png",
  minimax: "/static/assets/icons/minimax.png",
  hunyuan: "/static/assets/icons/hunyuan.png",
  ernie: "/static/assets/icons/ernie.png",
  mimo: "/static/assets/icons/mimo.png",
  stepfun: "/static/assets/icons/stepfun.png",
  spark: "/static/assets/icons/spark.png",
};

function modelSigil(model) {
  const src = MODEL_ICONS[model.id];
  if (!src) {
    const fallback = model.name.replace(/[A-Za-z0-9\s\/·-]/g, "").slice(0, 1) || model.name.slice(0, 1);
    return `<div class="model-sigil">${escapeHtml(fallback)}</div>`;
  }
  return `<div class="model-sigil model-sigil--icon" aria-hidden="true"><img src="${src}" alt="" loading="lazy" decoding="async"></div>`;
}

export function modelCard(model) {
  const provider = model.provider_name || "";
  const latin = model.name_en && model.name_en !== provider ? model.name_en : "";
  const avatar = characterAvatarFor(model.id);
  const nameAvatar = avatar ? `<span class="model-card__avatar" aria-hidden="true"><img src="${avatar}" alt="" loading="lazy" decoding="async"></span>` : "";
  const portrait = characterPortraitFor(model.id);
  const figure = portrait ? `<span class="model-card__figure" aria-hidden="true"><span class="model-card__figure-fade"><img src="${portrait}" alt="" loading="lazy" decoding="async"></span></span>` : "";
  const charDataAttr = avatar ? ` data-char-model="${escapeHtml(model.id)}"` : "";
  const charBubble = avatar ? `<span class="model-card__bubble" data-char-bubble role="status" aria-live="polite"><span data-char-bubble-text></span></span>` : "";
  const benefits = Number(model.counts?.active) || 0;
  const capabilities = (model.capabilities || []).slice(0, 3);
  const stars = Number(model.github?.stars);
  const github = model.github && Number.isFinite(stars)
    ? `<span class="chip chip--dim model-card__gh" title="官方仓库 ${escapeHtml(model.github.repo)} 的 GitHub Star 快照（${escapeHtml(model.github.snapshot || "")}），仅作社区热度参考">GitHub ★ ${fmtNumber(stars)}</span>`
    : "";
  return `<a class="card glass card--lift model-card" href="/models/${escapeHtml(model.id)}" data-link${charDataAttr}>
    ${figure}
    ${charBubble}
    <div class="model-card__top">
      ${modelSigil(model)}
    </div>
    <h3>${nameAvatar}${escapeHtml(model.name)}</h3>
    <div class="model-en">${escapeHtml(provider)}${provider && latin ? " · " : ""}${escapeHtml(latin)}</div>
    <p>${escapeHtml(model.description || "")}</p>
    <div class="model-card__meta">
      <div class="chips">${capabilities.map((c) => `<span class="chip chip--dim">${escapeHtml(c)}</span>`).join("")}${github}</div>
    </div>
    <div class="model-card__foot">
      <span class="model-card__count">${benefits ? `<strong>${benefits}</strong> 项已核验福利` : "暂无已核验福利"}</span>
      <span class="model-card__cta">查看专区 ${icon("arrowRight")}</span>
    </div>
  </a>`;
}

export function benefitTags(benefit) {
  return `<div class="benefit-card__tags">
    ${statusBadge(benefit)}
    ${levelBadge(benefit.verification_level, benefit.verification_level_label)}
    <span class="chip">${escapeHtml(benefit.resource_type_label || benefit.resource_type)}</span>
    ${benefit.free_type_label ? `<span class="chip chip--dim">${escapeHtml(benefit.free_type_label)}</span>` : ""}
  </div>`;
}

export function benefitCard(benefit) {
  const isClue = benefit.status === "pending";
  const isExpired = benefit.status === "expired";
  const deadline = benefit.activity_end_at
    ? `<span class="deadline-note">${icon("clock")} ${isExpired ? "已结束" : countdownText(benefit.activity_end_at)}</span>`
    : (benefit.is_ending_soon ? `<span class="deadline-note">${icon("clock")} 即将截止</span>` : "");
  return `<article class="glass benefit-card ${isClue ? "benefit-card--clue" : ""} ${isExpired ? "benefit-card--expired" : ""}">
    <div class="benefit-card__head">
      <span class="benefit-card__platform">${platformDot(benefit.platform_provider_type)}${escapeHtml(benefit.platform_name)}</span>
      ${levelBadge(benefit.verification_level, benefit.verification_level_label)}
    </div>
    <h3><a href="/benefits/${escapeHtml(benefit.id)}" data-link>${escapeHtml(benefit.title)}</a></h3>
    <div class="benefit-quota ${benefit.quota_amount || (benefit.quota_text || "").length <= 26 ? "" : "benefit-quota--plain"}">${escapeHtml(quotaShort(benefit))}</div>
    <p class="benefit-card__summary">${escapeHtml(benefit.quota_scope || benefit.summary || "额度说明以官方页面为准。")}</p>
    <div class="benefit-card__tags">
      ${statusBadge(benefit)}
      <span class="chip">${escapeHtml(benefit.resource_type_label || benefit.resource_type)}</span>
      ${(benefit.models || []).slice(0, 2).map((m) => `<span class="chip chip--dim">${escapeHtml(m.name)}</span>`).join("")}
    </div>
    <div class="chips mb-12">
      ${requirementPills(benefit, 3)}
      ${deadline}
    </div>
    <div class="benefit-card__spacer"></div>
    <div class="benefit-card__foot">
      <span class="small ${isExpired ? "text-rose" : "muted"}">${isExpired ? "已失效，请勿按旧攻略操作" : (isClue ? "待核验线索 · 非有效福利" : `查询 ${formatDate(benefit.verified_at || benefit.updated_at)}`)}</span>
      <div class="benefit-card__actions">
        ${compareButton(benefit.id, benefit.title)}
        ${favoriteButton(benefit.id, benefit.title)}
        ${checklistButton(benefit.id)}
        <a class="btn btn--ghost btn--sm" href="/benefits/${escapeHtml(benefit.id)}" data-link>看攻略 ${icon("arrowRight")}</a>
      </div>
    </div>
  </article>`;
}

export function activityCard(activity) {
  const date = new Date(activity.ends_at || activity.starts_at || Date.now());
  const day = Number.isNaN(date.getTime()) ? "—" : String(date.getDate()).padStart(2, "0");
  const month = Number.isNaN(date.getTime()) ? "—" : `${date.getMonth() + 1} 月`;
  return `<article class="activity-card ${activity.state === "ended" ? "activity-card--ended" : ""}">
    <div class="activity-date"><strong>${day}</strong><span>${month}</span></div>
    <div>
      <h3>${escapeHtml(activity.title)}</h3>
      <p>${escapeHtml(activity.description || "")}</p>
      <div class="chips mt-12">
        <span class="chip ${activity.state === "active" ? "chip--mint" : "chip--dim"}">${escapeHtml(activity.state_label || "")}</span>
        ${activity.platform_name ? `<span class="chip chip--dim">${escapeHtml(activity.platform_name)}</span>` : ""}
        ${activity.model_name ? `<span class="chip chip--sky">${escapeHtml(activity.model_name)}</span>` : ""}
        ${activity.ending_soon ? `<span class="chip chip--amber">临近截止</span>` : ""}
      </div>
    </div>
    <div class="activity-card__when">
      <strong>${activity.state === "ended" ? "已结束" : (activity.ends_at ? countdownText(activity.ends_at) : "以官方为准")}</strong>
      ${activity.benefit_id ? `<a class="link-more" href="/benefits/${escapeHtml(activity.benefit_id)}" data-link>看福利 ${icon("arrowRight")}</a>` : ""}
    </div>
  </article>`;
}

export function changeItem(change) {
  return `<div class="change-item">
    <div class="change-item__date">${escapeHtml(formatDate(change.occurred_at || change.created_at))}</div>
    <div class="change-item__body">
      <h4>${escapeHtml(change.title)}</h4>
      <p>${escapeHtml(change.summary || "")}${change.source_url ? ` · <a class="btn-link" href="${escapeHtml(safeUrl(change.source_url) || "#")}" target="_blank" rel="noopener noreferrer">查看来源</a>` : ""}</p>
      ${(change.old_value || change.new_value) ? `<div class="change-diff">${change.old_value ? `<del>${escapeHtml(change.old_value)}</del>` : ""}${change.new_value ? `<ins>${escapeHtml(change.new_value)}</ins>` : ""}</div>` : ""}
    </div>
    <div>${change.benefit_id ? `<a class="btn btn--quiet btn--sm" href="/benefits/${escapeHtml(change.benefit_id)}" data-link>看条目 ${icon("arrowRight")}</a>` : ""}</div>
  </div>`;
}

export function emptyState({ title = "这里暂时还是空的", text = "换个筛选条件，或者去模型库看看。", action = "", iconName = "basket" } = {}) {
  return `<div class="empty">
    <div class="empty__egg">${eggSvg()}</div>
    <h3>${escapeHtml(title)}</h3>
    <p>${escapeHtml(text)}</p>
    ${action}
  </div>`;
}

export function loadingState(text = "正在整理篮子…") {
  return `<div class="boot-screen"><div class="boot-egg"></div><p>${escapeHtml(text)}</p></div>`;
}

export function errorState(message, retry = true) {
  return `<div class="container"><div class="error-panel" role="alert">
    <h3>内容加载失败</h3><p>${escapeHtml(message || "请稍后重试。")}</p>
    ${retry ? `<button class="btn btn--ghost btn--sm mt-12" type="button" data-retry>${icon("refresh")} 重新加载</button>` : ""}
  </div></div>`;
}

/* --------------------------------------------------------------- overlays */
let activeModal = null;
let previousFocus = null;
let modalOrigin = null;
let modalCloseTimer = null;

function prefersReducedMotion() {
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
}

export function openModal(html, { wide = false, onMount, origin = null } = {}) {
  if (modalCloseTimer) { clearTimeout(modalCloseTimer); modalCloseTimer = null; }
  closeModal();
  previousFocus = document.activeElement;
  modalOrigin = origin instanceof Element && document.contains(origin) ? origin : null;
  const root = document.getElementById("modal-root");
  root.innerHTML = `<div class="modal-backdrop" data-modal-backdrop>
    <div class="modal ${wide ? "modal--wide" : ""}" role="dialog" aria-modal="true" tabindex="-1">${html}</div>
  </div>`;
  activeModal = root.firstElementChild;
  document.body.classList.add("is-locked");
  const modal = activeModal.querySelector(".modal");
  activeModal.addEventListener("mousedown", (event) => { if (event.target === activeModal) closeModal(); });
  qsa("[data-modal-close]", activeModal).forEach((el) => el.addEventListener("click", closeModal));
  modal.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const items = Array.from(modal.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
      .filter((el) => el.getClientRects().length > 0);
    if (!items.length) { event.preventDefault(); modal.focus({ preventScroll: true }); return; }
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus({ preventScroll: true }); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus({ preventScroll: true }); }
  });
  if (!prefersReducedMotion()) {
    activeModal.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
    if (modalOrigin && modal) {
      const from = modalOrigin.getBoundingClientRect();
      const to = modal.getBoundingClientRect();
      if (from.width && to.width) {
        const tx = from.left + from.width / 2 - (to.left + to.width / 2);
        const ty = from.top + from.height / 2 - (to.top + to.height / 2);
        const sx = Math.max(0.12, Math.min(1, from.width / to.width));
        const sy = Math.max(0.12, Math.min(1, from.height / to.height));
        modal.animate(
          [
            { opacity: 0, transform: `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})` },
            { opacity: 1, transform: "translate(0, 0) scale(1)" },
          ],
          { duration: 360, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
        );
      }
    } else if (modal) {
      modal.animate(
        [{ opacity: 0, transform: "translateY(14px) scale(0.96)" }, { opacity: 1, transform: "translateY(0) scale(1)" }],
        { duration: 320, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
      );
    }
  }
  requestAnimationFrame(() => {
    if (activeModal) {
      const focusable = modal.querySelector("[autofocus], button, a[href], input, select, textarea");
      (focusable || modal).focus({ preventScroll: true });
    }
  });
  onMount?.(modal);
}

export function closeModal({ immediate = false } = {}) {
  const root = document.getElementById("modal-root");
  if (!activeModal) {
    if (root && immediate) root.innerHTML = "";
    return;
  }
  const el = activeModal;
  const modal = el.querySelector(".modal");
  const origin = modalOrigin;
  activeModal = null;
  modalOrigin = null;
  document.body.classList.remove("is-locked");
  if (previousFocus && document.contains(previousFocus)) {
    try { previousFocus.focus({ preventScroll: true }); } catch { /* noop */ }
  }
  previousFocus = null;
  const finish = () => {
    modalCloseTimer = null;
    if (!activeModal && root && root.contains(el)) root.innerHTML = "";
  };
  if (immediate || prefersReducedMotion()) { finish(); return; }
  el.style.pointerEvents = "none";
  el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: "ease-in", fill: "forwards" });
  if (modal && origin && document.contains(origin)) {
    const from = modal.getBoundingClientRect();
    const to = origin.getBoundingClientRect();
    if (from.width && to.width) {
      const tx = to.left + to.width / 2 - (from.left + from.width / 2);
      const ty = to.top + to.height / 2 - (from.top + from.height / 2);
      const sx = Math.max(0.12, Math.min(1, to.width / from.width));
      const sy = Math.max(0.12, Math.min(1, to.height / from.height));
      modal.animate(
        [
          { opacity: 1, transform: "translate(0, 0) scale(1)" },
          { opacity: 0, transform: `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})` },
        ],
        { duration: 250, easing: "cubic-bezier(0.4, 0, 0.6, 1)", fill: "forwards" },
      );
    }
  } else if (modal) {
    modal.animate(
      [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(0.94)" }],
      { duration: 200, easing: "ease-in", fill: "forwards" },
    );
  }
  modalCloseTimer = setTimeout(finish, 270);
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && activeModal) closeModal();
});

export function confirmModal({ title, body, confirmText = "确认", cancelText = "取消", danger = false, onConfirm }) {
  openModal(`<div class="modal__head"><h3>${escapeHtml(title)}</h3><button class="icon-btn" type="button" data-modal-close aria-label="关闭">${icon("close")}</button></div>
    <div class="modal__body">${body}</div>
    <div class="modal__foot"><button class="btn btn--quiet" type="button" data-modal-close>${escapeHtml(cancelText)}</button><button class="btn ${danger ? "btn--danger" : "btn--primary"}" type="button" data-confirm>${escapeHtml(confirmText)}</button></div>`);
  activeModal.querySelector("[data-confirm]").addEventListener("click", async () => {
    const button = activeModal.querySelector("[data-confirm]");
    button.disabled = true;
    try { await onConfirm?.(); closeModal(); } catch (error) { toast(error.message || "操作失败", "error"); button.disabled = false; }
  });
}

export function externalModal(url, title, note = "") {
  const href = safeUrl(url);
  if (!href) { toast("链接不合法，无法打开。", "error"); return; }
  const host = new URL(href).host;
  openModal(`<div class="modal__head"><h3>即将离开本站</h3><button class="icon-btn" type="button" data-modal-close aria-label="关闭">${icon("close")}</button></div>
    <div class="modal__body">
      <p>你将前往第三方网站的官方页面：<strong>${escapeHtml(title || host)}</strong>。</p>
      <span class="modal__url">${escapeHtml(href)}</span>
      <div class="alert alert--warn">${icon("shield")} 赛博鸡蛋篮子不代注册、不代领、不中转 API，也不会向你索取账号密码、手机号、验证码或 API Key。请核对浏览器地址栏域名，并阅读目标页面的最新规则与隐私条款。</div>
      ${note ? `<p class="small muted mt-12">${escapeHtml(note)}</p>` : ""}
    </div>
    <div class="modal__foot"><button class="btn btn--quiet" type="button" data-modal-close>先不去了</button><a class="btn btn--primary" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" data-external-confirm>${icon("external")} 继续前往 ${escapeHtml(host)}</a></div>`);
  activeModal.querySelector("[data-external-confirm]").addEventListener("click", () => closeModal());
}

let toastTimer = null;
export function toast(message, tone = "ok") {
  const root = document.getElementById("toast-root");
  if (!root) return;
  root.innerHTML = `<div class="toast toast--${tone === "error" ? "error" : "ok"}" role="status">${escapeHtml(message)}</div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { root.innerHTML = ""; }, 2800);
}

export function bindStandardActions(root = document) {
  qsa("[data-favorite]", root).forEach((btn) => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = "1";
    btn.addEventListener("click", (event) => {
      event.preventDefault(); event.stopPropagation();
      const id = btn.dataset.favorite;
      const on = store.toggleFavorite(id);
      btn.classList.toggle("is-on", on);
      btn.innerHTML = icon(on ? "bookmarkOn" : "bookmark");
      btn.setAttribute("aria-pressed", String(on));
      btn.classList.remove("is-pop");
      void btn.offsetWidth;
      btn.classList.add("is-pop");
      toast(on ? "已收藏到本地清单" : "已取消收藏");
    });
  });
}

export function bindCompareActions(root = document) {
  qsa("[data-compare]", root).forEach((btn) => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = "1";
    btn.addEventListener("click", (event) => {
      event.preventDefault(); event.stopPropagation();
      const result = store.toggleCompare(btn.dataset.compare);
      if (result === "full") { toast("最多同时对比 4 条，请先在对比页移除一条。", "error"); return; }
      const on = result === "added";
      btn.classList.toggle("is-on", on);
      btn.innerHTML = icon(on ? "check" : "compare");
      btn.setAttribute("aria-pressed", String(on));
      toast(on ? "已加入对比（最多 4 条）" : "已移出对比");
      if (btn.dataset.compareRefresh) navigate(location.pathname);
    });
  });
}

export function bindChecklistActions(root = document, { onChange } = {}) {
  qsa("[data-add-checklist]", root).forEach((btn) => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = "1";
    btn.addEventListener("click", async (event) => {
      event.preventDefault(); event.stopPropagation();
      const id = btn.dataset.addChecklist;
      if (store.hasChecklist(id)) {
        toast("已在清单中，可到“我的清单”管理。");
        return;
      }
      try {
        const benefit = await (await import("./api.js")).api.get(`/api/benefits/${encodeURIComponent(id)}`);
        if (benefit.status !== "active") {
          toast("待核验或已失效条目不能加入领取清单。", "error");
          return;
        }
        store.addToChecklist(benefit);
        btn.classList.add("is-on");
        btn.innerHTML = icon("check");
        toast("已加入领取清单（只保存在当前浏览器）");
        onChange?.(id);
      } catch (error) {
        toast(error.message || "加入清单失败", "error");
      }
    });
  });
}

export function bindExternalLinks(root = document, findTitle = () => "官方页面", findNote = () => "") {
  qsa("[data-external]", root).forEach((el) => {
    if (el.dataset.bound) return;
    el.dataset.bound = "1";
    el.addEventListener("click", (event) => {
      event.preventDefault();
      const url = el.dataset.external;
      const id = el.dataset.benefitId || "";
      externalModal(url, findTitle(id, el), findNote(id, el));
    });
  });
}

export function scrollTop() { window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" }); }

export function fmt(value, fallback = "未注明") { return value === null || value === undefined || value === "" ? fallback : escapeHtml(value); }

export function plainQuota(b) {
  if (!b) return "";
  return `${fmtNumber(b.quota_amount)} ${b.quota_unit || ""}`.trim();
}
