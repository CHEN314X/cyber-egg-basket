/* Liquid Glass interaction layer: palettes, light engine, header nav, spotlight/tilt, beam, particles, reveal. */
const STORAGE_KEY = "egg_theme";
const LIGHT_KEY = "egg_light";
const MOTION_KEY = "egg_motion";
const APPEARANCE_KEY = "egg_appearance";
const APPEARANCE_MODES = [
  { id: "light", label: "浅色", note: "浅色模式", icon: "sun" },
  { id: "dark", label: "深色", note: "深色模式", icon: "moon" },
  { id: "system", label: "系统", note: "跟随系统外观", icon: "auto" },
];
const APPEARANCE_IDS = new Set(APPEARANCE_MODES.map((item) => item.id));
const APPEARANCE_ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
  moon: '<path d="M20.4 14.1A8.6 8.6 0 0 1 9.9 3.6 8.6 8.6 0 1 0 20.4 14.1Z"/>',
  auto: '<rect x="3" y="4" width="18" height="12" rx="2.5"/><path d="M8 20h8M12 16v4"/><path d="M3 10a4 4 0 0 1 4-4h5v6H3Z" fill="currentColor" stroke="none" opacity=".45"/>',
};
const THEME_FAMILY = { silver: "light", ice: "light", obsidian: "dark", ink: "dark" };
const THEME_FALLBACK = { light: "silver", dark: "obsidian" };
const THEMES = [
  { id: "silver", label: "晨雾珠光", note: "浅色 · 海盐薄荷", swatch: "linear-gradient(135deg,#f7fdfc,#bfe2e1 58%,#dce9ff)" },
  { id: "obsidian", label: "深空星云", note: "深色 · 石墨极光", swatch: "linear-gradient(135deg,#2d4152,#0a1119 56%,#18433f)" },
  { id: "ink", label: "深海极光", note: "深色 · 墨蓝潮汐", swatch: "linear-gradient(135deg,#254b70,#071324 56%,#0e3e52)" },
  { id: "ice", label: "冰川晴空", note: "浅色 · 冰晶清透", swatch: "linear-gradient(135deg,#eff8ff,#c3e0ff 56%,#b8eee6)" },
];
const THEME_IDS = new Set(THEMES.map((item) => item.id));
const LIGHTS = [
  { id: "auto", label: "随主题" },
  { id: "champagne", label: "香槟暖光" },
  { id: "cryo", label: "冰川冷光" },
  { id: "aurora", label: "极光柔光" },
  { id: "nebula", label: "星云微光" },
];
const LIGHT_IDS = new Set(LIGHTS.map((item) => item.id));
const CARD_SELECTOR = [
  ".card", ".glass", ".entry-card", ".method-card", ".activity-card", ".check-item", ".how-step",
  ".admin-card", ".admin-item", ".profile-card", ".profile-hero", ".section-card",
  ".leaderboard-meta", ".leaderboard-history", ".compare-picker-panel", ".radar-stat",
  ".benefit-card", ".source-card", ".leaderboard-card", ".profile-admin-card",
].join(",");
const TILT_SELECTOR = [
  ".model-card", ".benefit-card", ".entry-card", ".method-card", ".profile-card",
  ".section-card", ".leaderboard-card", ".radar-stat", ".guide-card",
].join(",");
const MODULE_CONFIG = [
  { sel: ".hero-visual", angle: 2.6, shift: 4, z: 8, shadow: false, kind: "hero" },
  { sel: ".toolbar, .profile-toolbar, .compare-scene-bar", angle: 1.5, shift: 2.5, z: 2, shadow: true, kind: "toolbar" },
  { sel: ".stat-strip", angle: 1.5, shift: 3, z: 3, shadow: true, kind: "stats" },
  {
    sel: ".model-dossier, .detail-hero, .profile-hero, .manifesto, .compare-picker-panel, .leaderboard-meta, .leaderboard-history, .panel:not(.error-panel)",
    angle: 1.3, shift: 2.5, z: 2, shadow: true, kind: "panel",
  },
];
const MODULE_BLOCK_SELECTOR = [
  "a", "button", "input", "select", "textarea", "label", "[role='button']", "[contenteditable='true']",
  ".segmented", ".chip", ".compare-option", ".compare-pick", ".table-scroll", ".liquid-card", ".model-card",
  ".benefit-card", ".entry-card", ".check-item", ".source-card",
].join(",");
const REVEAL_SELECTOR = ".section-head, .page-head, .profile-toolbar, .model-compare-layout, .leaderboard-head, .hero-copy";

const prefersReducedMotion = () => Boolean(
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  || document.documentElement.dataset.motion === "off",
);
const reducedMotion = () => prefersReducedMotion();
const lowPowerDevice = () => {
  const conn = navigator.connection || {};
  if (conn.saveData) return true;
  if (conn.effectiveType && /(^|-)2g$/.test(conn.effectiveType)) return true;
  return (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
};
let initialized = false;
let popover = null;
let revealObserver = null;
let cardObserver = null;
let decorationQueued = false;
let particles = null;
let activeCard = null;
let activeModule = null;
let pointerBound = false;
let pillReady = false;
let pillTravelTimer = 0;
let themeShiftTimer = 0;

function storedTheme() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return THEME_IDS.has(value) ? value : null;
  } catch {
    return null;
  }
}

function storedLight() {
  try {
    const value = localStorage.getItem(LIGHT_KEY);
    return LIGHT_IDS.has(value) ? value : null;
  } catch {
    return null;
  }
}

function currentTheme() {
  const id = document.documentElement.dataset.theme;
  return THEME_IDS.has(id) ? id : "silver";
}

function currentLight() {
  const id = document.documentElement.dataset.light;
  return LIGHT_IDS.has(id) ? id : "auto";
}

function appearanceIcon(name) {
  return `<svg class="appearance-option__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${APPEARANCE_ICONS[name] || APPEARANCE_ICONS.sun}</svg>`;
}

function currentAppearance() {
  const mode = document.documentElement.dataset.appearance;
  if (APPEARANCE_IDS.has(mode)) return mode;
  return THEME_FAMILY[currentTheme()] || "light";
}

function appearanceLabel(mode = currentAppearance()) {
  if (mode === "system") return "跟随系统";
  return mode === "dark" ? "深色" : "浅色";
}

function themeStorageKey(family) {
  return `egg_theme_${family}`;
}

function lastThemeFor(family) {
  try {
    const saved = localStorage.getItem(themeStorageKey(family));
    if (THEME_IDS.has(saved) && THEME_FAMILY[saved] === family) return saved;
  } catch { /* private mode */ }
  return THEME_FALLBACK[family] || "silver";
}

function systemPrefersDark() {
  return Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches);
}

function resolveSystemTheme() {
  const family = systemPrefersDark() ? "dark" : "light";
  return lastThemeFor(family);
}


function buildPopover() {
  popover = document.createElement("div");
  popover.id = "themePopover";
  popover.className = "theme-popover";
  popover.hidden = true;
  popover.setAttribute("role", "dialog");
  popover.setAttribute("aria-label", "界面配色与环境光");
  popover.innerHTML = `<p class="theme-popover__title">外观模式 · APPEARANCE</p>
    <div class="appearance-options" role="radiogroup" aria-label="外观模式">
      ${APPEARANCE_MODES.map((item) => `<button class="appearance-option ${item.id === currentAppearance() ? "is-active" : ""}" type="button" role="radio" aria-checked="${item.id === currentAppearance()}" data-appearance-option="${item.id}" title="${item.note}">${appearanceIcon(item.icon)}<span>${item.label}</span></button>`).join("")}
    </div>
    <p class="theme-popover__title theme-popover__title--sub">玻璃配色 · LIQUID GLASS</p>
    ${THEMES.map((item) => `
    <button class="theme-option" type="button" role="menuitemradio" aria-checked="false" data-theme-option="${item.id}">
      <span class="theme-option__swatch" style="background:${item.swatch}"></span>
      <span class="theme-option__name">${item.label}</span>
      <span class="theme-option__note">${item.note}</span>
      <span class="theme-option__check" aria-hidden="true">✓</span>
    </button>`).join("")}
    <p class="theme-popover__title theme-popover__title--sub">环境光 · LIGHT ENGINE</p>
    <div class="light-options" role="radiogroup" aria-label="环境光">
      ${LIGHTS.map((item) => `<button class="light-chip ${item.id === currentLight() ? "is-active" : ""}" type="button" role="radio" aria-checked="${item.id === currentLight()}" data-light-option="${item.id}">${item.label}</button>`).join("")}
    </div>
    <label class="motion-toggle"><input type="checkbox" id="motionToggle" ${document.documentElement.dataset.motion === "off" ? "checked" : ""}><span>减少动效</span><small>关闭倾斜、光泽与粒子</small></label>`;
  document.body.appendChild(popover);
  popover.addEventListener("click", (event) => {
    const appearance = event.target.closest("[data-appearance-option]");
    if (appearance) {
      applyAppearance(appearance.dataset.appearanceOption);
      return;
    }
    const option = event.target.closest("[data-theme-option]");
    if (option) {
      applyTheme(option.dataset.themeOption);
      return;
    }
    const light = event.target.closest("[data-light-option]");
    if (light) applyLight(light.dataset.lightOption);
  });
  popover.querySelector("#motionToggle")?.addEventListener("change", (event) => {
    applyMotion(event.target.checked ? "off" : "on");
  });
  return popover;
}

function syncThemeUI() {
  const id = currentTheme();
  const light = currentLight();
  const meta = THEMES.find((item) => item.id === id) || THEMES[0];
  const appearance = currentAppearance();
  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.setAttribute("aria-label", `切换界面外观（当前：${meta.label} · ${appearanceLabel(appearance)}）`);
    button.setAttribute("title", `界面外观 · ${meta.label} · ${appearanceLabel(appearance)}`);
  });
  if (popover) {
    popover.dataset.appearance = appearance;
    popover.querySelectorAll("[data-appearance-option]").forEach((option) => {
      const active = option.dataset.appearanceOption === appearance;
      option.classList.toggle("is-active", active);
      option.setAttribute("aria-checked", String(active));
    });
    popover.querySelectorAll("[data-theme-option]").forEach((option) => {
      const active = option.dataset.themeOption === id;
      option.classList.toggle("is-active", active);
      option.setAttribute("aria-checked", String(active));
    });
    popover.querySelectorAll("[data-light-option]").forEach((option) => {
      const active = option.dataset.lightOption === light;
      option.classList.toggle("is-active", active);
      option.setAttribute("aria-checked", String(active));
    });
    const toggle = popover.querySelector("#motionToggle");
    if (toggle) toggle.checked = document.documentElement.dataset.motion === "off";
  }
  paintMetaColor(id);
}

function paintMetaColor(id) {
  const colors = { obsidian: "#08111b", ink: "#071424", silver: "#edf5f6", ice: "#e8f2fa" };
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", colors[id] || colors.silver);
}

function beginThemeShift() {
  if (prefersReducedMotion() || !document.body) return;
  const root = document.documentElement;
  root.classList.add("lg-theme-shift");
  window.clearTimeout(themeShiftTimer);
  themeShiftTimer = window.setTimeout(() => root.classList.remove("lg-theme-shift"), 420);
}

export function applyTheme(id, { persist = true } = {}) {
  if (!THEME_IDS.has(id)) return;
  const root = document.documentElement;
  if (root.dataset.theme !== id) beginThemeShift();
  root.dataset.theme = id;
  if (persist) {
    const family = THEME_FAMILY[id];
    root.dataset.appearance = family;
    try {
      localStorage.setItem(STORAGE_KEY, id);
      localStorage.setItem(themeStorageKey(family), id);
      localStorage.removeItem(APPEARANCE_KEY);
    } catch { /* private mode */ }
  }
  syncThemeUI();
  syncParticleColor();
}

export function applyAppearance(mode, { persist = true } = {}) {
  const next = APPEARANCE_IDS.has(mode) ? mode : "system";
  const root = document.documentElement;
  if (next === "system") {
    root.dataset.appearance = "system";
    const theme = resolveSystemTheme();
    applyTheme(theme, { persist: false });
    if (persist) {
      try {
        localStorage.setItem(APPEARANCE_KEY, "system");
        localStorage.setItem(STORAGE_KEY, theme);
      } catch { /* private mode */ }
    }
  } else {
    const current = currentTheme();
    const theme = THEME_FAMILY[current] === next ? current : lastThemeFor(next);
    root.dataset.appearance = next;
    applyTheme(theme, { persist: false });
    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, theme);
        localStorage.setItem(themeStorageKey(next), theme);
        localStorage.removeItem(APPEARANCE_KEY);
      } catch { /* private mode */ }
    }
  }
  syncThemeUI();
}

export function applyLight(id, { persist = true } = {}) {
  const next = LIGHT_IDS.has(id) ? id : "auto";
  if (next === "auto") delete document.documentElement.dataset.light;
  else document.documentElement.dataset.light = next;
  if (persist) {
    try {
      if (next === "auto") localStorage.removeItem(LIGHT_KEY);
      else localStorage.setItem(LIGHT_KEY, next);
    } catch { /* private mode */ }
  }
  syncThemeUI();
}

export function applyMotion(mode = "on", { persist = true } = {}) {
  const off = mode === "off";
  if (off) document.documentElement.dataset.motion = "off";
  else delete document.documentElement.dataset.motion;
  if (persist) {
    try {
      if (off) localStorage.setItem(MOTION_KEY, "off");
      else localStorage.removeItem(MOTION_KEY);
    } catch { /* private mode */ }
  }
  if (off) {
    if (activeCard) { resetCard(activeCard); activeCard = null; }
    document.querySelectorAll(".tilt-module.is-tilting").forEach((el) => resetModule(el));
    activeModule = null;
    stopParticles();
  } else {
    setupTiltModules(document);
    setupPointerEffects();
    setupMagnetic();
    if (particles?.start) particles.start(); else initParticles();
  }
  syncThemeUI();
}


function openPopover(button) {
  if (!popover) buildPopover();
  popover.hidden = false;
  setExpanded(true);
  positionPopover(button);
  popover.querySelector("[data-theme-option].is-active")?.focus({ preventScroll: true });
}

function positionPopover(button) {
  if (!popover || popover.hidden) return;
  const rect = button.getBoundingClientRect();
  const headerRect = document.querySelector(".site-header")?.getBoundingClientRect();
  const headerBottom = headerRect ? headerRect.bottom : 80;
  const top = Math.max(headerBottom + 10, Math.min(window.innerHeight - 440, rect.bottom + 10));
  popover.style.right = "";
  popover.style.left = "";
  if (window.innerWidth <= 520) {
    popover.style.left = "12px";
    popover.style.right = "12px";
    popover.style.width = "auto";
    popover.style.top = `${top}px`;
    popover.style.maxHeight = `${window.innerHeight - top - 12}px`;
    return;
  }
  popover.style.width = "306px";
  popover.style.top = `${top}px`;
  popover.style.right = `${Math.max(12, window.innerWidth - rect.right)}px`;
}

function closePopover() {
  if (!popover || popover.hidden) return;
  popover.hidden = true;
  setExpanded(false);
}

function setExpanded(value) {
  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.setAttribute("aria-expanded", String(value));
    if (value) positionPopover(button);
  });
}

function setupThemeEvents() {
  if (!popover) buildPopover();
  document.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-theme-toggle]");
    if (toggle) {
      event.preventDefault();
      event.stopPropagation();
      if (popover.hidden) openPopover(toggle); else closePopover();
      return;
    }
    if (!popover.hidden && !event.target.closest("#themePopover")) closePopover();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !popover.hidden) {
      const button = document.querySelector("[data-theme-toggle]");
      closePopover();
      button?.focus({ preventScroll: true });
    }
  });
  window.addEventListener("resize", () => {
    const button = document.querySelector("[data-theme-toggle]");
    if (button) positionPopover(button);
  }, { passive: true });
  const scheme = window.matchMedia?.("(prefers-color-scheme: dark)");
  if (scheme) {
    const onSystemSchemeChange = () => {
      if (document.documentElement.dataset.appearance !== "system") return;
      const theme = resolveSystemTheme();
      applyTheme(theme, { persist: false });
      try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* private mode */ }
    };
    if (scheme.addEventListener) scheme.addEventListener("change", onSystemSchemeChange);
    else if (scheme.addListener) scheme.addListener(onSystemSchemeChange);
  }
}

/* ------------------------------------------------------------ dock pill helper */
function syncPillFor(nav, { animate = true } = {}) {
  if (!nav) return;
  let pill = nav.querySelector(".nav-pill");
  if (!pill) {
    pill = document.createElement("span");
    pill.className = "nav-pill";
    pill.setAttribute("aria-hidden", "true");
    nav.prepend(pill);
  }
  const active = nav.querySelector(".nav-link.is-active");
  if (!active) { pill.classList.remove("is-ready"); return; }
  const navRect = nav.getBoundingClientRect();
  const linkRect = active.getBoundingClientRect();
  if (!linkRect.width || !navRect.width) { pill.classList.remove("is-ready"); return; }
  const x = linkRect.left - navRect.left - nav.clientLeft;
  const w = linkRect.width;
  if (!animate || !pillReady) {
    pill.style.transition = "none";
    pill.style.transform = `translate3d(${x}px,0,0)`;
    pill.style.width = `${w}px`;
    pill.style.opacity = "1";
    pillReady = true;
    requestAnimationFrame(() => {
      pill.classList.add("is-ready");
      pill.style.removeProperty("transition");
    });
    return;
  }
  pill.classList.add("is-ready");
  const moved = Math.abs(pill.getBoundingClientRect().left - (navRect.left + x)) > 4;
  pill.style.transform = `translate3d(${x}px,0,0)`;
  pill.style.width = `${w}px`;
  if (moved) {
    pill.classList.remove("is-traveling");
    void pill.offsetWidth;
    pill.classList.add("is-traveling");
    window.clearTimeout(pillTravelTimer);
    pillTravelTimer = window.setTimeout(() => pill.classList.remove("is-traveling"), 620);
  }
}

export function syncDockPill({ animate = true } = {}) {
  syncPillFor(document.getElementById("dockNav"), { animate });
  syncPillFor(document.getElementById("dockNavMobile"), { animate });
}

function setupDockEvents() {
  let lastY = window.scrollY;
  const syncScrolled = () => document.body.classList.toggle("is-scrolled", window.scrollY > 6);
  window.addEventListener("resize", () => syncDockPill({ animate: false }), { passive: true });
  document.addEventListener("egg:nav-change", () => requestAnimationFrame(() => syncDockPill({ animate: true })));
  document.addEventListener("egg:layout", () => requestAnimationFrame(() => syncDockPill({ animate: false })));
  window.addEventListener("load", () => syncDockPill({ animate: false }));
  window.addEventListener("scroll", syncScrolled, { passive: true });
  syncScrolled();
  window.addEventListener("scroll", () => {
    const dock = document.getElementById("dockNav");
    if (!dock || window.innerWidth <= 1180) { dock?.classList.remove("is-hidden"); return; }
    const y = window.scrollY;
    const delta = y - lastY;
    if (Math.abs(delta) < 4) return;
    dock.classList.toggle("is-hidden", delta > 0 && y > 220);
    lastY = y;
  }, { passive: true });
  document.getElementById("dockNav")?.addEventListener("focusin", (event) => {
    event.currentTarget.classList.remove("is-hidden");
  });
}

/* ------------------------------------------------------------ particles */
function particleRGB() {
  const value = getComputedStyle(document.documentElement).getPropertyValue("--particle-rgb").trim();
  return value || "168,200,240";
}

function syncParticleColor() {
  if (particles) particles.rgb = particleRGB();
}

export function stopParticles() {
  particles?.stop?.();
}

function initParticles() {
  if (particles || reducedMotion() || lowPowerDevice()) return;
  const canvas = document.createElement("canvas");
  canvas.id = "lqParticles";
  canvas.className = "lq-particles";
  canvas.setAttribute("aria-hidden", "true");
  const ambient = document.querySelector(".ambient");
  if (ambient?.parentNode) ambient.parentNode.insertBefore(canvas, ambient.nextSibling);
  else document.body.prepend(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) { canvas.remove(); return; }

  const state = {
    canvas, ctx, w: 0, h: 0, dpr: 1, rgb: particleRGB(), points: [],
    raf: 0, last: 0, running: true, target: 20,
  };
  particles = state;

  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.w = w; state.h = h; state.dpr = dpr;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // ~40% fewer particles than the previous density, and a lower ceiling.
    state.target = Math.max(10, Math.min(26, Math.round((w * h) / 56000)));
    while (state.points.length < state.target) {
      state.points.push({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.18, vy: (Math.random() - 0.5) * 0.18,
        r: 0.7 + Math.random() * 1.4, a: 0.1 + Math.random() * 0.2,
      });
    }
    if (state.points.length > state.target) state.points.length = state.target;
  };

  const frame = (now) => {
    if (!state.running) return;
    const dt = Math.min(2.6, Math.max(0.2, (now - state.last) / 16.67));
    state.last = now;
    const { w, h } = state;
    ctx.clearRect(0, 0, w, h);
    const pts = state.points;
    for (const p of pts) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.x < -24) p.x = w + 24; if (p.x > w + 24) p.x = -24;
      if (p.y < -24) p.y = h + 24; if (p.y > h + 24) p.y = -24;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${state.rgb},${p.a})`;
      ctx.fill();
    }
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i];
      for (let j = i + 1; j < pts.length; j += 1) {
        const b = pts[j];
        const dx = a.x - b.x; const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 115 * 115) continue;
        const alpha = (1 - Math.sqrt(d2) / 115) * 0.06;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = `rgba(${state.rgb},${alpha})`;
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
    }
    state.raf = requestAnimationFrame(frame);
  };

  const start = () => {
    if (state.running || reducedMotion()) return;
    state.running = true;
    state.last = performance.now();
    state.raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    state.running = false;
    cancelAnimationFrame(state.raf);
  };
  state.stop = stop;
  state.start = start;

  resize();
  state.last = performance.now();
  state.raf = requestAnimationFrame(frame);
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop(); else start();
  });
  const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  mq?.addEventListener?.("change", (event) => {
    canvas.style.display = event.matches ? "none" : "";
    if (event.matches) stop(); else start();
  });
}

/* ------------------------------------------------------------ spotlight / tilt */
function resetCard(card) {
  if (!card) return;
  card.classList.remove("is-spot");
  card.style.setProperty("--tilt-x", "0deg");
  card.style.setProperty("--tilt-y", "0deg");
}

/* ------------------------------------------------------------ large-module perspective */
function setupTiltModules(root = document) {
  if (reducedMotion()) return;
  MODULE_CONFIG.forEach((config) => {
    root.querySelectorAll(config.sel).forEach((el) => {
      if (!(el instanceof HTMLElement) || el.dataset.tiltModule) return;
      el.dataset.tiltModule = config.kind;
      el.dataset.tiltAngle = String(config.angle);
      el.dataset.tiltShift = String(config.shift);
      el.dataset.tiltZ = String(config.z);
      if (config.shadow) el.dataset.tiltShadow = "1";
      el.classList.add("tilt-module");
      if (!el.querySelector(":scope > .module-light")) {
        const light = document.createElement("span");
        light.className = "module-light";
        light.setAttribute("aria-hidden", "true");
        el.prepend(light);
      }
    });
  });
}

function moduleScale() {
  if (window.innerWidth <= 680) return 0;
  let scale = window.innerWidth <= 1180 ? 0.6 : 1;
  if (lowPowerDevice()) scale *= 0.65;
  return scale;
}

function resetModule(el) {
  if (!el) return;
  el.classList.remove("is-tilting");
  [
    "--mx-rx", "--mx-ry", "--mx-tx", "--mx-ty", "--mx-tz",
    "--mx-px", "--mx-py", "--mx-px2", "--mx-py2", "--mx-edge",
  ].forEach((name) => el.style.setProperty(name, name.includes("-rx") || name.includes("-ry") || name === "--mx-edge" ? "0deg" : "0px"));
}

function resetModuleState() {
  if (activeModule) resetModule(activeModule);
  activeModule = null;
}

function updateModuleTilt(target, x, y) {
  const el = target instanceof Element ? target.closest("[data-tilt-module]") : null;
  const scale = moduleScale();
  if (!el || !(el instanceof HTMLElement) || !scale) { resetModuleState(); return; }
  const blocked = target.closest(MODULE_BLOCK_SELECTOR);
  if (blocked && blocked !== el && el.contains(blocked)) { resetModuleState(); return; }
  if (activeModule && activeModule !== el) resetModule(activeModule);
  activeModule = el;
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const rx = Math.min(1, Math.max(0, (x - rect.left) / rect.width));
  const ry = Math.min(1, Math.max(0, (y - rect.top) / rect.height));
  const angle = Number(el.dataset.tiltAngle || 1.4) * scale;
  const shift = Number(el.dataset.tiltShift || 2) * scale;
  const depth = Number(el.dataset.tiltZ || 2) * scale;
  const rotX = (0.5 - ry) * 2 * angle;
  const rotY = (rx - 0.5) * 2 * angle;
  el.style.setProperty("--mx-rx", `${rotX.toFixed(2)}deg`);
  el.style.setProperty("--mx-ry", `${rotY.toFixed(2)}deg`);
  el.style.setProperty("--mx-tx", `${((rx - 0.5) * 2 * shift).toFixed(2)}px`);
  el.style.setProperty("--mx-ty", `${((ry - 0.5) * 2 * shift).toFixed(2)}px`);
  el.style.setProperty("--mx-tz", `${depth.toFixed(2)}px`);
  el.style.setProperty("--mx-light-x", `${(rx * 100).toFixed(1)}%`);
  el.style.setProperty("--mx-light-y", `${(ry * 100).toFixed(1)}%`);
  el.style.setProperty("--mx-px", `${((rx - 0.5) * -4).toFixed(1)}px`);
  el.style.setProperty("--mx-py", `${((ry - 0.5) * -3).toFixed(1)}px`);
  el.style.setProperty("--mx-px2", `${((rx - 0.5) * -8).toFixed(1)}px`);
  el.style.setProperty("--mx-py2", `${((ry - 0.5) * -6).toFixed(1)}px`);
  el.style.setProperty("--mx-edge", `${(rotY * 1.6).toFixed(1)}deg`);
  el.classList.add("is-tilting");
}

function setupPointerEffects() {
  if (reducedMotion() || lowPowerDevice() || pointerBound) return;
  pointerBound = true;
  const fine = window.matchMedia?.("(hover: hover) and (pointer: fine)");
  let pending = null;
  let raf = 0;

  const flush = () => {
    raf = 0;
    if (!pending) return;
    const { x, y, target } = pending;
    pending = null;
    if (prefersReducedMotion()) {
      if (activeCard) { resetCard(activeCard); activeCard = null; }
      resetModuleState();
      return;
    }
    const px = ((x / window.innerWidth) - 0.5) * 2;
    const py = ((y / window.innerHeight) - 0.5) * 2;
    document.documentElement.style.setProperty("--parallax-x", `${(-px * 10).toFixed(1)}px`);
    document.documentElement.style.setProperty("--parallax-y", `${(-py * 8).toFixed(1)}px`);
    document.documentElement.style.setProperty("--lens-x", `${((x / window.innerWidth) * 100).toFixed(1)}%`);
    document.documentElement.style.setProperty("--lens-y", `${((y / window.innerHeight) * 100).toFixed(1)}%`);
    const card = target instanceof Element ? target.closest(".liquid-card.tilt-card") : null;
    if (!fine?.matches) return;
    if (card && !card.closest("[data-no-tilt]")) {
      resetModuleState();
      if (activeCard && activeCard !== card) resetCard(activeCard);
      activeCard = card;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const rx = Math.min(1, Math.max(0, (x - rect.left) / rect.width));
      const ry = Math.min(1, Math.max(0, (y - rect.top) / rect.height));
      card.style.setProperty("--spot-x", `${(rx * 100).toFixed(2)}%`);
      card.style.setProperty("--spot-y", `${(ry * 100).toFixed(2)}%`);
      const max = card.classList.contains("section-card") || card.classList.contains("leaderboard-card") ? 1.2 : 3.6;
      card.style.setProperty("--tilt-x", `${((0.5 - ry) * 2 * max).toFixed(2)}deg`);
      card.style.setProperty("--tilt-y", `${((rx - 0.5) * 2 * max).toFixed(2)}deg`);
      card.classList.add("is-spot");
      return;
    }
    if (card) return;
    if (activeCard) { resetCard(activeCard); activeCard = null; }
    updateModuleTilt(target, x, y);
  };

  document.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    pending = { x: event.clientX, y: event.clientY, target: event.target };
    if (!raf) raf = requestAnimationFrame(flush);
  }, { passive: true });

  const release = (event) => {
    if (activeCard && (!event.relatedTarget || !activeCard.contains(event.relatedTarget))) {
      resetCard(activeCard);
      activeCard = null;
    }
    if (activeModule && (!event.relatedTarget || !activeModule.contains(event.relatedTarget))) {
      resetModule(activeModule);
      activeModule = null;
    }
  };
  document.addEventListener("pointerout", release, true);
  document.addEventListener("pointerleave", () => {
    if (activeCard) { resetCard(activeCard); activeCard = null; }
    resetModuleState();
    document.documentElement.style.setProperty("--lens-x", "50%");
    document.documentElement.style.setProperty("--lens-y", "42%");
  }, true);
  window.addEventListener("blur", () => {
    if (activeCard) { resetCard(activeCard); activeCard = null; }
    resetModuleState();
  });
  window.addEventListener("scroll", () => {
    if (activeCard) { resetCard(activeCard); activeCard = null; }
    resetModuleState();
  }, { passive: true });
}

/* ------------------------------------------------------------ magnetic buttons */
function setupMagnetic() {
  if (reducedMotion() || lowPowerDevice()) return;
  const fine = window.matchMedia?.("(hover: hover) and (pointer: fine)");
  if (!fine?.matches) return;
  document.querySelectorAll("[data-magnetic]").forEach((el) => {
    if (!(el instanceof HTMLElement) || el.dataset.magneticBound === "1") return;
    el.dataset.magneticBound = "1";
    const move = (event) => {
      const rect = el.getBoundingClientRect();
      if (!rect.width) return;
      const dx = ((event.clientX - (rect.left + rect.width / 2)) / rect.width) * 7;
      const dy = ((event.clientY - (rect.top + rect.height / 2)) / rect.height) * 7;
      el.style.setProperty("--mag-x", `${Math.max(-3, Math.min(3, dx)).toFixed(2)}px`);
      el.style.setProperty("--mag-y", `${Math.max(-3, Math.min(3, dy)).toFixed(2)}px`);
    };
    const reset = () => {
      el.style.setProperty("--mag-x", "0px");
      el.style.setProperty("--mag-y", "0px");
    };
    el.addEventListener("pointermove", move, { passive: true });
    el.addEventListener("pointerleave", reset);
    el.addEventListener("blur", reset);
  });
}


/* ------------------------------------------------------------ reveal + card decoration */
function ensureRevealObserver() {
  if (revealObserver || reducedMotion()) return;
  revealObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("is-revealed");
      revealObserver.unobserve(entry.target);
    }
  }, { threshold: 0.06, rootMargin: "0px 0px -6% 0px" });
}

function observeReveal(el, delay = 0) {
  if (!revealObserver || reducedMotion()) return;
  if (el.classList.contains("reveal-on-scroll")) return;
  el.classList.add("reveal-on-scroll");
  el.style.setProperty("--reveal-delay", `${delay}ms`);
  revealObserver.observe(el);
}

function decorateCard(el) {
  if (!(el instanceof HTMLElement) || el.dataset.lqCard === "1") return;
  el.dataset.lqCard = "1";
  el.classList.add("liquid-card");
  if (el.matches(TILT_SELECTOR)) el.classList.add("tilt-card");
  if (!el.querySelector(":scope > .lq-spot")) {
    const spot = document.createElement("span");
    spot.className = "lq-spot";
    spot.setAttribute("aria-hidden", "true");
    el.appendChild(spot);
  }
  if (!el.querySelector(":scope > .lq-beam")) {
    const beam = document.createElement("span");
    beam.className = "lq-beam";
    beam.setAttribute("aria-hidden", "true");
    el.appendChild(beam);
  }
  if (!el.querySelector(":scope > .lq-rim")) {
    const rim = document.createElement("span");
    rim.className = "lq-rim";
    rim.setAttribute("aria-hidden", "true");
    el.appendChild(rim);
  }
}

export function decorateLiquid(root = document) {
  if (!root || typeof root.querySelectorAll !== "function") return;
  const isAdmin = Boolean(document.getElementById("adminApp"));
  root.querySelectorAll(CARD_SELECTOR).forEach((el) => {
    if (!(el instanceof HTMLElement)) return;
    if (el.classList.contains("no-liquid")) return;
    decorateCard(el);
  });
  if (!isAdmin) {
    const reveals = [];
    if (root.matches?.(REVEAL_SELECTOR)) reveals.push(root);
    root.querySelectorAll(REVEAL_SELECTOR).forEach((el) => reveals.push(el));
    const cards = root.querySelectorAll(CARD_SELECTOR);
    const gridCounts = new Map();
    cards.forEach((el) => {
      const parent = el.parentElement;
      if (!parent) return;
      const n = gridCounts.get(parent) || 0;
      gridCounts.set(parent, n + 1);
      reveals.push(el);
      const delay = Math.min(160, (n % 4) * 45);
      if (revealObserver && !el.classList.contains("reveal-on-scroll")) {
        // Delay is assigned just below, after all elements are collected.
      }
      el.dataset.lqRevealDelay = String(delay);
    });
    reveals.forEach((el) => {
      if (!(el instanceof HTMLElement)) return;
      observeReveal(el, Number(el.dataset.lqRevealDelay || 0));
    });
  }
  setupTiltModules(root);
  setupMagnetic();
}

function queueDecoration() {
  if (decorationQueued) return;
  decorationQueued = true;
  requestAnimationFrame(() => {
    decorationQueued = false;
    decorateLiquid(document);
  });
}

function setupObservers() {
  ensureRevealObserver();
  decorateLiquid(document);
  if (cardObserver) return;
  cardObserver = new MutationObserver(queueDecoration);
  cardObserver.observe(document.body, { childList: true, subtree: true });
}

/* ------------------------------------------------------------ init */
export function initLiquidUI() {
  if (initialized) return;
  initialized = true;
  // Any backdrop-filter (including SVG refraction url()) creates a containing
  // block for fixed descendants in Chromium. Keep the glass dock under <body>.
  const supportsRefraction = Boolean(
    window.CSS?.supports && window.CSS.supports("backdrop-filter", "url(#lc-refract)")
  );
  document.documentElement.classList.toggle("lq-refraction", supportsRefraction);
  document.documentElement.classList.toggle("lq-no-refraction", !supportsRefraction);
  const dock = document.getElementById("dockNav");
  if (dock && dock.parentElement !== document.body) document.body.appendChild(dock);
  applyTheme(currentTheme(), { persist: false });
  const light = storedLight();
  if (light) applyLight(light, { persist: false });
  setupThemeEvents();
  setupDockEvents();
  setupPointerEffects();
  setupMagnetic();
  initParticles();
  setupObservers();
  document.documentElement.classList.add("lq-ready");
}

export function refreshLiquidUI() {
  syncThemeUI();
  decorateLiquid(document);
  setupMagnetic();
  requestAnimationFrame(() => syncDockPill({ animate: false }));
}
