/* 11 个角色轻量化台词互动（图片 + 玻璃气泡 + 随机台词 + 简单触发）。
   隔离原则：每个模块控制器只绑定自己的 rootEl 与 modelId，台词只从 CHARACTERS[modelId].lines 读取；
   MiMo 雷军连续彩蛋仅在 modelId === MIMO_EGG.modelId 的点击分支内触发。
   清理原则：离开路由、模块 DOM 被移除或 pagehide 时，清空全部定时器、事件、观察器、气泡与动画类。 */

import { CHARACTERS, CHARACTER_TALK_ENABLED, MIMO_EGG } from "./config.js";

const NORMAL_DURATION = 3800;
const WELCOME_DURATION = 3400;
const HOVER_DURATION = 3200;
const CLICK_COOLDOWN_MS = 450;
const HOVER_COOLDOWN_MS = 2400;
const POP_DURATION_MS = 520;
const MAX_SIMULTANEOUS_CARD_WELCOMES = 2;

const activeModules = new Set();
let activeCardWelcomes = 0;

function randomItem(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function destroyCharacterInteractions(root = null) {
  for (const mod of [...activeModules]) {
    if (!root || root === document || mod.el === root || root.contains?.(mod.el)) {
      mod.destroy();
    }
  }
}

export function initCharacterInteractions(root = document) {
  // 兜底清理已从文档移除但定时器尚未触发的模块
  for (const mod of [...activeModules]) {
    if (!mod.el.isConnected) mod.destroy();
  }
  if (!root) return;
  const cards = [];
  const scope = root.querySelectorAll
    ? root.querySelectorAll("[data-char-model]")
    : [];
  const nodes = [];
  if (root.dataset?.charModel) nodes.push(root);
  scope.forEach((el) => nodes.push(el));

  for (const el of nodes) {
    if (el.dataset.charBound) continue;
    const modelId = el.dataset.charModel;
    const pool = CHARACTERS[modelId]?.lines;
    if (!pool?.length || !CHARACTER_TALK_ENABLED.has(modelId)) continue;
    const kind = el.classList.contains("model-card") ? "card" : "detail";
    const mod = createModule(el, modelId, kind, pool);
    if (mod) {
      el.dataset.charBound = "1";
      activeModules.add(mod);
      if (kind === "card") cards.push(mod);
    }
  }

  // 卡片所属模块的欢迎台词：卡片首次进入可视区时错峰触发，限制同屏最多 2 条避免刷屏
  if (cards.length) {
    cards.forEach((mod, index) => mod.scheduleCardWelcome(index));
  }
}

function createModule(el, modelId, kind, pool) {
  const bubble = kind === "detail"
    ? el.querySelector("[data-char-bubble]")
    : el.querySelector(":scope > [data-char-bubble]");
  const textEl = bubble?.querySelector("[data-char-bubble-text]");
  if (!bubble || !textEl) return null;

  const ac = new AbortController();
  const { signal } = ac;
  const timers = new Set();
  let lastLine = "";
  let lastClickAt = 0;
  let hoverCooldownUntil = 0;
  let hideTimer = 0;
  let welcomeTimer = 0;
  let sequenceActive = false;
  let userInteracted = false;
  let welcomed = false;
  let io = null;
  let destroyed = false;
  let welcomeCountToken = 0;

  const later = (fn, ms) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (destroyed) return;
      if (!el.isConnected) { mod.destroy(); return; }
      fn();
    }, ms);
    timers.add(id);
    return id;
  };

  const cancelLater = (id) => {
    if (!id) return;
    clearTimeout(id);
    timers.delete(id);
  };

  const clearWelcome = () => {
    cancelLater(welcomeTimer);
    welcomeTimer = 0;
  };

  const popCharacter = () => {
    el.classList.remove("is-char-pop");
    // 触发重排以重启动画；减少动态效果偏好下由 CSS 关闭动画
    void el.offsetWidth;
    el.classList.add("is-char-pop");
    later(() => el.classList.remove("is-char-pop"), POP_DURATION_MS);
  };

  const hideBubble = () => {
    cancelLater(hideTimer);
    hideTimer = 0;
    bubble.classList.remove("is-show");
    el.classList.remove("is-char-active");
    delete bubble.dataset.charSequence;
    if (mod.countsAsWelcome) {
      mod.countsAsWelcome = false;
      activeCardWelcomes = Math.max(0, activeCardWelcomes - 1);
    }
  };

  const placeBubble = () => {
    if (kind === "card") {
      const cr = el.getBoundingClientRect();
      const meta = el.querySelector(".model-card__meta");
      const mr = meta?.getBoundingClientRect();
      // 锚定在额度/标签行上方、人物右下侧空白带，向上生长，绝不压到底部福利数与按钮
      const bottomPx = mr ? Math.round(cr.bottom - mr.top + 10) : 124;
      bubble.style.top = "auto";
      bubble.style.bottom = bottomPx + "px";
      return;
    }
    // 详情页：优先落在人物左侧空白区（按钮下方、文字块右侧），空间不足回退人物头顶上方
    const hero = el;
    const hr = hero.getBoundingClientRect();
    const mascot = el.querySelector(".detail-hero__mascot");
    if (!mascot) return;
    const mr = mascot.getBoundingClientRect();
    const main = hero.querySelector(".detail-hero__main");
    const actions = hero.querySelector(".detail-hero__actions");
    const mainRect = main?.getBoundingClientRect();
    const actRect = actions?.getBoundingClientRect();
    const pad = 12;
    const leftBound = Math.max(mainRect ? mainRect.right : hr.left + 20, hr.left + 20) + pad;
    const topBound = (actRect ? actRect.bottom : hr.top + 20) + pad;
    const rightBound = mr.left - pad;
    const width = Math.floor(rightBound - leftBound);
    bubble.style.maxWidth = "none";
    if (width >= 96) {
      bubble.style.width = Math.min(260, width) + "px";
      bubble.style.right = Math.ceil(hr.right - rightBound) + "px";
      bubble.style.bottom = "auto";
      const height = bubble.offsetHeight || 46;
      const availTop = topBound;
      const availBottom = hr.bottom - pad;
      const top = Math.max(availTop, Math.min(availBottom - height, availTop + (availBottom - availTop - height) / 2));
      bubble.style.top = Math.round(top - hr.top) + "px";
    } else {
      bubble.style.width = "";
      bubble.style.maxWidth = "";
      bubble.style.right = "18px";
      bubble.style.bottom = "auto";
      bubble.style.top = "12px";
    }
  };

  const renderLine = (line, { sequence = false } = {}) => {
    textEl.textContent = line;
    placeBubble();
    bubble.classList.add("is-show");
    el.classList.add("is-char-active");
    if (sequence) bubble.dataset.charSequence = modelId;
    else delete bubble.dataset.charSequence;
  };

  const scheduleHide = (ms) => {
    cancelLater(hideTimer);
    hideTimer = later(() => { hideTimer = 0; hideBubble(); }, ms);
  };

  const showLine = (line, durationMs) => {
    renderLine(line);
    scheduleHide(durationMs);
  };

  const pickLine = () => {
    const candidates = pool.length > 1 ? pool.filter((l) => l !== lastLine) : pool;
    const line = randomItem(candidates.length ? candidates : pool);
    lastLine = line;
    return line;
  };

  const runMimoSequence = () => {
    // 严格限定：仅 MiMo 本模块可进入此分支
    if (modelId !== MIMO_EGG.modelId) return;
    sequenceActive = true;
    clearWelcome();
    cancelLater(hideTimer);
    bubble.dataset.charSequence = "mimo";
    const lines = MIMO_EGG.lines;
    const step = (index) => {
      renderLine(lines[index], { sequence: true });
      popCharacter();
      if (index < lines.length - 1) {
        later(() => step(index + 1), MIMO_EGG.stepMs);
      } else {
        later(() => {
          sequenceActive = false;
          hideBubble();
        }, MIMO_EGG.holdMs);
      }
    };
    step(0);
  };

  const onClick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    const now = Date.now();
    if (sequenceActive) return;
    if (now - lastClickAt < CLICK_COOLDOWN_MS) return;
    lastClickAt = now;
    userInteracted = true;
    clearWelcome();
    // MiMo 专属彩蛋：低概率连续台词，其余情况走本角色专属台词池
    if (modelId === MIMO_EGG.modelId && Math.random() < MIMO_EGG.probability) {
      runMimoSequence();
      return;
    }
    popCharacter();
    showLine(pickLine(), NORMAL_DURATION);
  };

  const onFigureHover = (event) => {
    if (event.pointerType === "touch") return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const now = Date.now();
    if (sequenceActive || now < hoverCooldownUntil || now - lastClickAt < 600) return;
    hoverCooldownUntil = now + HOVER_COOLDOWN_MS;
    userInteracted = true;
    clearWelcome();
    showLine(pickLine(), HOVER_DURATION);
  };

  const mod = {
    el,
    modelId,
    kind,
    countsAsWelcome: false,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      ac.abort();
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
      io?.disconnect();
      io = null;
      if (mod.countsAsWelcome) {
        mod.countsAsWelcome = false;
        activeCardWelcomes = Math.max(0, activeCardWelcomes - 1);
      }
      bubble.classList.remove("is-show");
      delete bubble.dataset.charSequence;
      el.classList.remove("is-char-active", "is-char-pop");
      delete el.dataset.charBound;
      activeModules.delete(mod);
    },
    scheduleCardWelcome(index) {
      if (kind !== "card" || welcomed) return;
      const ioFactory = window.IntersectionObserver;
      if (!ioFactory) return;
      io = new ioFactory((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || welcomed) continue;
          welcomed = true;
          io.disconnect();
          io = null;
          const baseDelay = 260 + (index % 6) * 240 + Math.random() * 300;
          const tryShow = (attempt) => {
            if (destroyed || userInteracted || document.hidden || sequenceActive) return;
            if (activeCardWelcomes >= MAX_SIMULTANEOUS_CARD_WELCOMES) {
              if (attempt < 2) welcomeTimer = later(() => tryShow(attempt + 1), 1800);
              return;
            }
            mod.countsAsWelcome = true;
            activeCardWelcomes += 1;
            showLine(pickLine(), WELCOME_DURATION);
          };
          welcomeTimer = later(() => tryShow(0), baseDelay);
        }
      }, { threshold: 0.65 });
      io.observe(el);
    },
  };

  if (kind === "detail") {
    const mascot = el.querySelector(".detail-hero__mascot");
    if (!mascot) return null;
    mascot.addEventListener("click", onClick, { signal });
    mascot.addEventListener("pointerenter", onFigureHover, { signal });
    mascot.addEventListener("blur", () => { if (!sequenceActive) hideBubble(); }, { signal });

    // 保留原有详情页轻微注视效果（桌面端且未开启减弱动态）
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (finePointer && !reduceMotion) {
      el.addEventListener("pointermove", (event) => {
        const r = mascot.getBoundingClientRect();
        const dx = Math.max(-1, Math.min(1, (event.clientX - (r.left + r.width / 2)) / 180));
        const dy = Math.max(-1, Math.min(1, (event.clientY - (r.top + r.height * 0.38)) / 180));
        mascot.style.setProperty("--char-tx", (dx * 3).toFixed(2) + "px");
        mascot.style.setProperty("--char-ty", (dy * 2).toFixed(2) + "px");
      }, { signal });
      el.addEventListener("pointerleave", () => {
        mascot.style.setProperty("--char-tx", "0px");
        mascot.style.setProperty("--char-ty", "0px");
      }, { signal });
    }

    // 进入角色所属详情模块：延迟弹出一条本角色欢迎台词（若用户已先操作则跳过）
    welcomeTimer = later(() => {
      welcomeTimer = 0;
      if (!userInteracted && !document.hidden) showLine(pickLine(), WELCOME_DURATION);
    }, 560);
  } else {
    const figure = el.querySelector(".model-card__figure");
    const avatar = el.querySelector(".model-card__avatar");
    figure?.addEventListener("click", onClick, { signal });
    figure?.addEventListener("pointerenter", onFigureHover, { signal });
    avatar?.addEventListener("click", onClick, { signal });
  }

  // 页面不可见时暂停详情页人物待机浮动（全局一次性监听）
  if (!window.__heroFloatVisibilityHook) {
    window.__heroFloatVisibilityHook = true;
    const syncHidden = () => document.body.toggleAttribute("data-page-hidden", document.hidden);
    document.addEventListener("visibilitychange", syncHidden);
    syncHidden();
  }

  return mod;
}

// 页面卸载与全局 DOM 替换兜底清理
window.addEventListener("pagehide", () => destroyCharacterInteractions(), { once: true });
