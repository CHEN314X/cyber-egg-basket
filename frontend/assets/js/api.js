/* API + local-first stores + tiny helpers. No dependencies. */

export class ApiError extends Error {
  constructor(message, status = 0, detail = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

async function request(path, { method = "GET", body, admin = false, timeout = 15000, raw = false } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (admin) {
    const token = localStorage.getItem("egg_admin_token") || "";
    if (token) headers["X-Admin-Token"] = token;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let response;
  try {
    response = await fetch(path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timer);
    if (error.name === "AbortError") throw new ApiError("请求超时，请稍后重试。", 0);
    throw new ApiError("网络连接失败，请确认服务正在运行。", 0);
  }
  clearTimeout(timer);
  if (raw) return response;
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) {
    const detail = data?.detail;
    let message = "";
    if (typeof detail === "string") message = detail;
    else if (Array.isArray(detail)) message = detail.map((item) => item.msg || "参数错误").join("；");
    else if (detail?.message) message = detail.message;
    else if (typeof data === "string" && data) message = data.slice(0, 160);
    message = message || `请求失败（${response.status}）`;
    if (response.status === 401) message = "管理员令牌无效或已过期。";
    throw new ApiError(message, response.status, detail);
  }
  return data;
}

export const api = {
  get: (path, opts) => request(path, opts),
  post: (path, body, opts = {}) => request(path, { ...opts, method: "POST", body }),
  put: (path, body, opts = {}) => request(path, { ...opts, method: "PUT", body }),
  del: (path, opts = {}) => request(path, { ...opts, method: "DELETE" }),
  adminGet: (path, opts = {}) => request(path, { ...opts, admin: true }),
  adminPost: (path, body, opts = {}) => request(path, { ...opts, admin: true, method: "POST", body }),
  adminPut: (path, body, opts = {}) => request(path, { ...opts, admin: true, method: "PUT", body }),
};

/* --------------------------------------------------------------- local stores */
const KEYS = {
  favorites: "egg_basket_favorites_v1",
  checklist: "egg_basket_checklist_v1",
  quotas: "egg_basket_quotas_v1",
  checklistFilter: "egg_basket_checklist_filter_v1",
  compare: "egg_basket_compare_v1",
  profileCompare: "egg_basket_profile_compare_v1",
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch { return fallback; }
}
function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export const store = {
  favorites() { const value = readJson(KEYS.favorites, []); return Array.isArray(value) ? value : []; },
  isFavorite(id) { return this.favorites().includes(id); },
  toggleFavorite(id) {
    const list = this.favorites();
    const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    writeJson(KEYS.favorites, next);
    return next.includes(id);
  },
  compare() { const value = readJson(KEYS.compare, []); return Array.isArray(value) ? value.filter((x) => typeof x === "string") : []; },
  isCompare(id) { return this.compare().includes(id); },
  toggleCompare(id) {
    const list = this.compare();
    if (list.includes(id)) {
      writeJson(KEYS.compare, list.filter((x) => x !== id));
      return "removed";
    }
    if (list.length >= 4) return "full";
    writeJson(KEYS.compare, [...list, id]);
    return "added";
  },
  clearCompare() { writeJson(KEYS.compare, []); },
  profileCompare() {
    const value = readJson(KEYS.profileCompare, []);
    if (!Array.isArray(value)) return [];
    return [...new Set(value.map((x) => Number(x)).filter((x) => Number.isInteger(x) && x > 0))].slice(0, 6);
  },
  saveProfileCompare(ids) {
    const clean = [...new Set(ids.map((x) => Number(x)).filter((x) => Number.isInteger(x) && x > 0))].slice(0, 6);
    writeJson(KEYS.profileCompare, clean);
    return clean;
  },
  toggleProfileCompare(id) {
    const value = Number(id);
    const list = this.profileCompare();
    if (list.includes(value)) {
      this.saveProfileCompare(list.filter((x) => x !== value));
      return "removed";
    }
    if (list.length >= 6) return "full";
    this.saveProfileCompare([...list, value]);
    return "added";
  },
  clearProfileCompare() { writeJson(KEYS.profileCompare, []); },
  checklist() { const value = readJson(KEYS.checklist, []); return Array.isArray(value) ? value : []; },
  saveChecklist(list) { return writeJson(KEYS.checklist, list); },
  hasChecklist(id) { return this.checklist().some((x) => x.benefit_id === id); },
  addToChecklist(benefit) {
    const list = this.checklist();
    if (list.some((x) => x.benefit_id === benefit.id)) return false;
    const steps = (benefit.guide?.steps || benefit.acquisition_steps || []).map((text) => ({ text, done: false }));
    list.unshift({
      benefit_id: benefit.id,
      title: benefit.title,
      platform_name: benefit.platform_name,
      claim_url: benefit.claim_url,
      status: "todo",
      category: benefit.resource_type || "other",
      note: "",
      steps,
      created_at: new Date().toISOString(),
    });
    this.saveChecklist(list);
    return true;
  },
  removeFromChecklist(id) { this.saveChecklist(this.checklist().filter((x) => x.benefit_id !== id)); },
  toggleStep(benefitId, stepIndex) {
    const list = this.checklist();
    const item = list.find((x) => x.benefit_id === benefitId);
    if (!item || !item.steps?.[stepIndex]) return;
    item.steps[stepIndex].done = !item.steps[stepIndex].done;
    this.saveChecklist(list);
  },
  updateChecklistNote(benefitId, note) {
    const list = this.checklist();
    const item = list.find((x) => x.benefit_id === benefitId);
    if (!item) return;
    item.note = String(note || "").slice(0, 200);
    this.saveChecklist(list);
  },
  setChecklistStatus(benefitId, status) {
    const list = this.checklist();
    const item = list.find((x) => x.benefit_id === benefitId);
    if (!item) return;
    item.status = status;
    if (status === "claimed") item.claimed_at = new Date().toISOString();
    this.saveChecklist(list);
  },
  quotas() { const value = readJson(KEYS.quotas, []); return Array.isArray(value) ? value : []; },
  saveQuotas(list) { return writeJson(KEYS.quotas, list); },
  addQuota(record) { const list = this.quotas(); list.unshift({ ...record, id: "q-" + Date.now() + "-" + Math.random().toString(16).slice(2, 6) }); this.saveQuotas(list); },
  removeQuota(id) { this.saveQuotas(this.quotas().filter((x) => x.id !== id)); },
  exportAll() {
    return JSON.stringify({ exported_at: new Date().toISOString(), favorites: this.favorites(), compare: this.compare(), profile_compare: this.profileCompare(), checklist: this.checklist(), quotas: this.quotas() }, null, 2);
  },
  importAll(data) {
    if (!data || typeof data !== "object") throw new Error("文件内容不是有效的清单 JSON");
    if (Array.isArray(data.favorites)) writeJson(KEYS.favorites, [...new Set(data.favorites.filter((x) => typeof x === "string"))]);
    if (Array.isArray(data.compare)) writeJson(KEYS.compare, [...new Set(data.compare.filter((x) => typeof x === "string"))].slice(0, 4));
    if (Array.isArray(data.profile_compare)) writeJson(KEYS.profileCompare, [...new Set(data.profile_compare.map((x) => Number(x)).filter((x) => Number.isInteger(x) && x > 0))].slice(0, 6));
    if (Array.isArray(data.checklist)) writeJson(KEYS.checklist, data.checklist.filter((x) => x && typeof x === "object" && x.benefit_id));
    if (Array.isArray(data.quotas)) writeJson(KEYS.quotas, data.quotas.filter((x) => x && typeof x === "object"));
  },
  clearAll() {
    [KEYS.favorites, KEYS.compare, KEYS.profileCompare, KEYS.checklist, KEYS.quotas].forEach((k) => localStorage.removeItem(k));
  },
};

/* --------------------------------------------------------------- formatting */
export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
export function qs(selector, root = document) { return root.querySelector(selector); }
export function qsa(selector, root = document) { return Array.from(root.querySelectorAll(selector)); }
export function parseQuery(search = location.search) {
  return Object.fromEntries(new URLSearchParams(search).entries());
}
export function formatDate(value, withTime = false) {
  if (!value) return "未注明";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (n) => String(n).padStart(2, "0");
  const base = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return withTime ? `${base} ${pad(date.getHours())}:${pad(date.getMinutes())}` : base;
}
export function formatMonthDay(value) {
  if (!value) return { day: "—", month: "未定" };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { day: "—", month: "未定" };
  return { day: String(date.getDate()).padStart(2, "0"), month: `${date.getMonth() + 1} 月` };
}
export function relativeTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const sec = Math.round((Date.now() - date.getTime()) / 1000);
  if (sec < 60) return "刚刚";
  if (sec < 3600) return `${Math.floor(sec / 60)} 分钟前`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} 小时前`;
  if (sec < 86400 * 30) return `${Math.floor(sec / 86400)} 天前`;
  return formatDate(value);
}
export function countdownText(endValue) {
  if (!endValue) return "";
  const end = new Date(endValue).getTime();
  if (Number.isNaN(end)) return "";
  const diff = end - Date.now();
  if (diff <= 0) return "已结束";
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  if (days > 0) return `还剩 ${days} 天 ${hours} 小时`;
  const mins = Math.floor((diff % 3600000) / 60000);
  return `还剩 ${hours} 小时 ${mins} 分`;
}
export function fmtNumber(n) {
  if (n === null || n === undefined || n === "") return "—";
  const value = Number(n);
  if (!Number.isFinite(value)) return escapeHtml(n);
  return value.toLocaleString("zh-CN");
}
export function quotaShort(benefit) {
  if (benefit.quota_amount) {
    const unit = benefit.quota_unit || "";
    const n = Number(benefit.quota_amount);
    let amount = fmtNumber(n);
    if (n >= 1e8) amount = `${(n / 1e8).toFixed(n % 1e8 === 0 ? 0 : 1)} 亿`;
    else if (n >= 1e4) amount = `${(n / 1e4).toFixed(n % 1e4 === 0 ? 0 : 1)} 万`;
    if (unit === "tokens") return `${amount} Tokens`;
    if (unit === "CNY") return `${amount} 元代金券`;
    return `${amount} ${unit}`;
  }
  if (benefit.quota_text) return benefit.quota_text.length > 34 ? benefit.quota_text.slice(0, 34) + "…" : benefit.quota_text;
  return "额度待官方页面确认";
}
export function requirementSummary(benefit) {
  const req = [];
  if (benefit.requires_real_name) req.push("需实名");
  if (benefit.requires_payment_binding) req.push("需绑卡");
  if (benefit.requires_invitation) req.push("需邀请");
  if (benefit.requires_tasks) req.push("需领取任务");
  if (!req.length) req.push(benefit.requires_registration ? "仅需注册" : "暂无硬性条件");
  return req;
}
export function safeUrl(url) {
  try {
    const parsed = new URL(url, location.origin);
    return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : "";
  } catch { return ""; }
}
export function navigate(path, { replace = false } = {}) {
  if (replace) history.replaceState({}, "", path);
  else history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}
export function debounce(fn, wait = 260) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); };
}
export function maskContent(text, max = 120) {
  const s = String(text || "");
  return s.length > max ? s.slice(0, max) + "…" : s;
}
