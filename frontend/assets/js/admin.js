/* Admin console: review queue, import preview/commit, submissions, logs. */
import { api, escapeHtml, formatDate, qs, qsa } from "./api.js";
import { initLiquidUI } from "./liquid.js";

initLiquidUI();

const TOKEN_KEY = "egg_admin_token";
const state = {
  overview: null,
  pending: [],
  submissions: [],
  batches: [],
  previewPayload: null,
  previewResult: null,
  loading: false,
  profiles: [],
  profileModels: [],
  profileFilter: "all",
  leaderboard: null,
  lbSource: "aa",
};

const $ = (selector) => qs(selector);
const $$ = (selector) => qsa(selector);

function toast(message, kind = "ok") {
  const root = $("#adminNotice");
  const el = document.createElement("div");
  el.className = `toast ${kind === "error" ? "toast--error" : ""}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function setMessage(el, text, isError = false) {
  el.hidden = !text;
  el.textContent = text || "";
  el.classList.toggle("is-error", isError);
}

function safeLink(url, label = "") {
  const value = String(url || "");
  if (!/^https?:\/\//i.test(value)) return "";
  return `<a href="${escapeHtml(value)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label || value)}</a>`;
}

function chip(text, cls = "") {
  return `<span class="chip ${cls}">${escapeHtml(text)}</span>`;
}

function showLogin(message = "") {
  $("#adminDashboard").hidden = true;
  $("#adminLogin").hidden = false;
  const error = $("#adminLoginError");
  error.hidden = !message;
  error.textContent = message;
  $("#adminTokenInput").focus();
}

function showDashboard() {
  $("#adminLogin").hidden = true;
  $("#adminDashboard").hidden = false;
}

function renderStats() {
  const s = state.overview?.stats || {};
  const cells = [
    ["有效福利", s.benefits_active ?? 0, false],
    ["待核验福利", state.overview?.pending_benefits ?? 0, true],
    ["待处理提交", state.overview?.pending_submissions ?? 0, true],
    ["A 级核验福利", s.verified_a ?? 0, false],
    ["已失效", s.benefits_expired ?? 0, false],
  ];
  $("#adminStats").innerHTML = cells.map(([label, value, warn]) => `
    <div class="admin-stat ${warn && value ? "is-warn" : ""}"><strong>${escapeHtml(String(value))}</strong><span>${escapeHtml(label)}</span></div>`).join("");
}

function benefitCard(item) {
  const source = item.source_url || item.official_docs_url || "";
  const meta = [
    chip(item.platform_name || "未知平台", "chip--dim"),
    item.verification_level ? chip(`${item.verification_level} 级`, item.verification_level === "C" ? "chip--amber" : "") : "",
    item.resource_type_label ? chip(item.resource_type_label) : "",
    item.source_kind === "import" ? chip("外部线索导入", "chip--sky") : "",
  ].filter(Boolean).join("");
  return `<article class="admin-card" data-benefit-card="${escapeHtml(item.id)}">
    <div class="admin-card__head">
      <div><h3>${escapeHtml(item.title)}</h3><div class="admin-card__meta">${meta}</div></div>
      <span class="chip chip--amber">待核验</span>
    </div>
    <div class="admin-card__body">
      <div>${escapeHtml(item.quota_text || item.summary || "暂无额度说明")}</div>
      <div class="admin-card__meta">
        ${item.quota_period ? `<span>有效期：${escapeHtml(item.quota_period)}</span>` : ""}
        ${source ? `<span>来源：${safeLink(source)}</span>` : `<span class="text-rose">缺少来源链接</span>`}
        ${item.claim_url ? `<span>领取：${safeLink(item.claim_url)}</span>` : ""}
        <span>创建：${escapeHtml(formatDate(item.created_at))}</span>
      </div>
    </div>
    <div class="admin-card__form">
      <label class="field"><span class="field-label">证据等级</span>
        <select class="select admin-level" data-id="${escapeHtml(item.id)}">
          <option value="A" ${item.verification_level === "A" ? "selected" : ""}>A 级 · 官方已核实</option>
          <option value="B" ${item.verification_level === "B" ? "selected" : ""}>B 级 · 部分核实</option>
        </select>
      </label>
      <label class="field"><span class="field-label">官方证据链接</span>
        <input type="url" class="admin-evidence" data-id="${escapeHtml(item.id)}" value="${escapeHtml(source)}" placeholder="https://…">
      </label>
      <label class="field"><span class="field-label">核验备注</span>
        <input type="text" class="admin-note" data-id="${escapeHtml(item.id)}" placeholder="来源、额度、时效、限制条件…">
      </label>
      <div class="admin-actions">
        <button class="btn btn--primary btn--sm" type="button" data-admin-approve="${escapeHtml(item.id)}">核验通过</button>
        <button class="btn btn--ghost btn--sm" type="button" data-admin-reject="${escapeHtml(item.id)}">驳回</button>
      </div>
    </div>
  </article>`;
}

function renderPending() {
  const list = $("#adminBenefitList");
  list.innerHTML = state.pending.length
    ? state.pending.map(benefitCard).join("")
    : `<div class="admin-empty">当前没有待核验福利。可以到“外部线索导入”预览并写入线索。</div>`;
}

function renderSubmissions() {
  const list = $("#adminSubmissionList");
  if (!state.submissions.length) {
    list.innerHTML = `<div class="admin-empty">当前没有待处理的用户提交。</div>`;
    return;
  }
  list.innerHTML = state.submissions.map((item) => {
    const note = item.submitter_note ? `<div class="admin-card__meta"><span>提交人备注：${escapeHtml(item.submitter_note)}</span></div>` : "";
    return `<article class="admin-card" data-submission-card="${escapeHtml(item.id)}">
      <div class="admin-card__head">
        <div><h3>${escapeHtml(`${item.platform_name} · ${item.model_name}`)}</h3>
          <div class="admin-card__meta">${chip(item.status_label || item.status, "chip--amber")}<span>${escapeHtml(formatDate(item.created_at))}</span><span>${escapeHtml(item.id)}</span></div>
        </div>
      </div>
      <div class="admin-card__body">${escapeHtml(item.description)}
        <div class="admin-card__meta">
          <span>领取：${safeLink(item.claim_url)}</span>
          <span>来源：${safeLink(item.evidence_url)}</span>
        </div>
        ${note}
      </div>
      <div class="admin-card__form">
        <label class="field" style="grid-column: span 2"><span class="field-label">审核备注</span>
          <input type="text" class="sub-note" placeholder="通过后只创建待核验福利，不会直接公开">
        </label>
        <div class="admin-actions" style="grid-column: 1 / -1">
          <button class="btn btn--primary btn--sm" type="button" data-submission-approve="${escapeHtml(item.id)}">通过并转为待核验福利</button>
          <button class="btn btn--ghost btn--sm" type="button" data-submission-reject="${escapeHtml(item.id)}">驳回</button>
        </div>
      </div>
    </article>`;
  }).join("");
}

function renderBatchesAndLogs() {
  const batches = state.batches || [];
  $("#adminBatchList").innerHTML = batches.length ? batches.map((batch) => {
    const counts = batch.counts || {};
    return `<article class="admin-card">
      <div class="admin-card__head"><div><h3>${escapeHtml(batch.source_name || "未命名来源")}</h3>
        <div class="admin-card__meta">${chip(batch.format || "auto", "chip--dim")}<span>${escapeHtml(batch.id)}</span><span>${escapeHtml(formatDate(batch.created_at))}</span></div></div>
        <div class="row gap-6">${chip(`共 ${counts.total ?? "—"} 条`, "chip--dim")}${chip(`写入 ${counts.created_pending ?? "—"} 条`, "chip--mint")}${chip(`跳过 ${counts.skipped ?? "—"} 条`, "chip--amber")}</div>
      </div>
    </article>`;
  }).join("") : `<div class="admin-empty">还没有导入批次。</div>`;
  const logs = state.overview?.recent_logs || [];
  $("#adminLogList").innerHTML = logs.length ? logs.map((log) => {
    let detail = "";
    try { detail = JSON.stringify(JSON.parse(log.detail || "{}")); } catch { detail = log.detail || ""; }
    return `<article class="admin-card">
      <div class="admin-card__head"><div><h3>${escapeHtml(log.action)}</h3>
        <div class="admin-card__meta"><span>${escapeHtml(log.target_type)} / ${escapeHtml(log.target_id)}</span><span>${escapeHtml(formatDate(log.created_at))}</span></div></div>
      </div>
      <div class="admin-card__body"><code class="small">${escapeHtml(detail.slice(0, 360))}</code></div>
    </article>`;
  }).join("") : `<div class="admin-empty">还没有审计日志。</div>`;
}

function previewItem(item) {
  const decisionMap = {
    review: ["可写入待核验", "chip--amber"],
    reject: ["不会写入", "chip--rose"],
    duplicate: ["重复 · 跳过", "chip--dim"],
  };
  const [label, cls] = decisionMap[item.decision] || [item.decision, "chip--dim"];
  const norm = item.normalized || {};
  const issues = (item.issues || []).map((x) => `<li>${escapeHtml(x)}</li>`).join("");
  const warnings = (item.warnings || []).map((x) => `<li>${escapeHtml(x)}</li>`).join("");
  return `<article class="preview-item is-${escapeHtml(item.decision)}">
    <div class="preview-item__top"><strong>#${item.index} · ${escapeHtml(norm.title || "（缺少名称）")}</strong><div class="row gap-6">${chip(label, cls)}${chip(item.resource_type || "未分类", "chip--dim")}${chip(item.free_type || "未分类", "chip--dim")}</div></div>
    <p>${escapeHtml(item.resolved_platform_name || norm.platform_name || "未识别平台")}${item.resolved_model_id ? ` · ${escapeHtml(item.resolved_model_id)}` : " · 未匹配模型"}${item.quota_amount ? ` · 额度：${escapeHtml(String(item.quota_amount))} ${escapeHtml(item.quota_unit || "")}` : ""}</p>
    ${norm.claim_url ? `<p>领取：${safeLink(norm.claim_url)}</p>` : ""}
    ${issues ? `<ul class="split-issues">${issues}</ul>` : ""}
    ${warnings ? `<ul class="preview-warnings">${warnings}</ul>` : ""}
  </article>`;
}

function renderPreview(result) {
  $("#adminPreviewSummary").textContent = result
    ? `共 ${result.counts.total} 条 · 可写入 ${result.counts.review} · 拒绝 ${result.counts.reject} · 重复 ${result.counts.duplicate}`
    : "尚未预览";
  const list = $("#adminPreviewList");
  if (!result) {
    list.innerHTML = `<p class="muted small">在左侧粘贴内容后点击“解析并预览”。</p>`;
    return;
  }
  list.innerHTML = result.items.length ? result.items.map(previewItem).join("") : `<p class="muted small">没有解析到条目。</p>`;
  const button = $("#adminCommitBtn");
  button.disabled = !(result.counts.review > 0);
  button.textContent = result.counts.review > 0 ? `写入 ${result.counts.review} 条到待核验队列` : "没有可写入的条目";
}

/* ------------------------------------------------------------------ profiles */
function profileStatusChip(status) {
  const map = {
    draft: ["草稿", "badge--draft"],
    pending: ["待审核", "badge--pending"],
    published: ["已通过 · 已发布", "badge--published"],
    rejected: ["已驳回", "badge--rejected"],
  };
  return map[status] || [status || "未知", "badge--dim"];
}

function profileAdminCard(profile) {
  const [statusLabel, statusClass] = profileStatusChip(profile.verification_status);
  const status = profile.verification_status;
  const actions = [`<button class="btn btn--ghost btn--sm" type="button" data-profile-edit="${escapeHtml(profile.id)}">编辑</button>`];
  if (status === "draft" || status === "rejected") {
    actions.push(`<button class="btn btn--primary btn--sm" type="button" data-profile-action="submit" data-profile-id="${escapeHtml(profile.id)}">提交审核</button>`);
  }
  if (status === "rejected") {
    actions.push(`<button class="btn btn--quiet btn--sm" type="button" data-profile-action="draft" data-profile-id="${escapeHtml(profile.id)}">转为草稿</button>`);
  }
  if (status === "pending") {
    actions.push(`<button class="btn btn--primary btn--sm" type="button" data-profile-action="approve" data-profile-id="${escapeHtml(profile.id)}">批准发布</button>`);
    actions.push(`<button class="btn btn--ghost btn--sm" type="button" data-profile-action="reject" data-profile-id="${escapeHtml(profile.id)}">驳回</button>`);
  }
  if (status === "published") {
    actions.push(`<button class="btn btn--quiet btn--sm" type="button" data-profile-action="draft" data-profile-id="${escapeHtml(profile.id)}">退回草稿</button>`);
  }
  const editHint = status === "published" ? `<span>已发布档案保存后会转为待审核，重新批准前不会公开展示。</span>` : "";
  return `<article class="admin-card profile-admin-card" data-profile-card="${escapeHtml(profile.id)}">
    <div class="admin-card__head">
      <div>
        <h3>${escapeHtml(profile.model_name || profile.model_id)} · ${escapeHtml(profile.version_label || "未命名版本")}</h3>
        <div class="admin-card__meta">
          <span class="badge ${statusClass}">${escapeHtml(statusLabel)}</span>
          <span>${escapeHtml(profile.provider_name || "未知厂商")}</span>
          <span>${escapeHtml(profile.model_id)}</span>
          <span>${(profile.sources || []).length} 条来源</span>
          <span>更新：${escapeHtml(formatDate(profile.updated_at, true))}</span>
        </div>
      </div>
      <div class="row wrap gap-6">${actions.join("")}</div>
    </div>
    <div class="admin-card__body">
      <p style="margin:0 0 8px">${escapeHtml(profile.bottom_line || profile.positioning || "尚未填写结论/定位")}</p>
      <div class="admin-card__meta">
        ${profile.review_note ? `<span>审核备注：${escapeHtml(profile.review_note)}</span>` : ""}
        ${profile.verified_at ? `<span>上次发布：${escapeHtml(formatDate(profile.verified_at, true))}</span>` : ""}
        ${editHint}
      </div>
    </div>
  </article>`;
}

function renderProfilesAdmin() {
  const root = $("#adminProfileList");
  if (!root) return;
  const filter = state.profileFilter || "all";
  const items = state.profiles.filter((item) => filter === "all" || item.verification_status === filter);
  root.innerHTML = items.length
    ? items.map(profileAdminCard).join("")
    : `<div class="admin-empty">${state.profiles.length ? "当前筛选下没有技术档案。" : "还没有技术档案。点击“新建档案”开始录入。"}</div>`;
}

function sourceRowHtml(source = {}) {
  const sourceType = source.source_type || "official_page";
  const options = [
    ["official_paper", "官方论文"], ["official_blog", "官方博客"], ["official_repo", "官方仓库"],
    ["official_docs", "官方文档"], ["official_page", "官方页面"], ["benchmark", "第三方评测"],
    ["third_party", "第三方资料"],
  ].map(([value, label]) => `<option value="${value}" ${sourceType === value ? "selected" : ""}>${label}</option>`).join("");
  const dateValue = String(source.verified_at || "").slice(0, 10);
  const verified = /^\d{4}-\d{2}-\d{2}$/.test(dateValue) ? dateValue : "";
  return `<div class="source-row" data-source-row>
    <input class="source-title" type="text" maxlength="200" placeholder="来源标题 *" value="${escapeHtml(source.title || "")}">
    <input class="source-url" type="url" maxlength="500" placeholder="https://… *" value="${escapeHtml(source.url || "")}">
    <select class="source-type select">${options}</select>
    <label class="source-date"><span>核验日期</span><input class="source-verified" type="date" value="${verified}"></label>
    <input class="source-note" type="text" maxlength="300" placeholder="备注（可选）" value="${escapeHtml(source.note || "")}">
    <input class="source-published" type="hidden" value="${escapeHtml(source.published_at || "")}">
    <button class="btn btn--quiet btn--sm" type="button" data-source-remove>移除</button>
  </div>`;
}

function setField(selector, value) {
  const el = $(selector);
  if (el) el.value = value ?? "";
}

function fieldValue(selector) {
  return String($(selector)?.value ?? "").trim();
}

function lineValues(selector) {
  return fieldValue(selector).split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
}

function fillProfileForm(profile) {
  const current = profile || {};
  const training = current.training || {};
  const assessments = current.assessments || {};
  const modelSelect = $("#profileModelId");
  const models = [...state.profileModels];
  if (current.model_id && !models.some((item) => item.id === current.model_id)) {
    models.push({ id: current.model_id, name: current.model_name || current.model_id });
  }
  modelSelect.innerHTML = models.length
    ? models.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}（${escapeHtml(item.id)}）</option>`).join("")
    : `<option value="">暂无可选模型</option>`;
  modelSelect.value = current.model_id || models[0]?.id || "";
  setField("#profileVersion", current.version_label);
  setField("#profileArchitecture", current.architecture);
  setField("#profileModalities", current.modalities);
  setField("#profileTotalParams", current.total_params);
  setField("#profileActiveParams", current.active_params);
  setField("#profileContext", current.context_window);
  setField("#profileLicense", current.license);
  setField("#profileOpenSource", current.open_source_status);
  setField("#profileDeployment", current.deployment_requirement);
  setField("#profileReasoning", current.reasoning_control);
  setField("#profilePositioning", current.positioning);
  setField("#profileBottomLine", current.bottom_line);
  setField("#profileTrainingData", training.data_summary);
  setField("#profilePretraining", training.pretraining);
  setField("#profilePostTraining", training.post_training);
  setField("#profileOptimization", training.optimization);
  setField("#profileDisclosure", training.disclosure);
  setField("#profileStrengths", (assessments.strengths || []).join("\n"));
  setField("#profileWeaknesses", (assessments.weaknesses || []).join("\n"));
  setField("#profileUseCases", (assessments.use_cases || []).join("\n"));
  setField("#profileAvoidScenarios", (assessments.avoid_scenarios || []).join("\n"));
  setField("#profileReviewNote", current.review_note);
  const sources = current.sources && current.sources.length ? current.sources : [{}];
  $("#profileSourceRows").innerHTML = sources.map(sourceRowHtml).join("");
}

function openProfileEditor(profile) {
  const dialog = $("#adminProfileDialog");
  if (!dialog) return;
  $("#profileId").value = profile?.id ? String(profile.id) : "";
  $("#adminProfileDialogTitle").textContent = profile
    ? `编辑档案 · ${profile.model_name || profile.model_id} / ${profile.version_label}`
    : "新建技术档案";
  fillProfileForm(profile);
  setMessage($("#adminProfileMsg"), "");
  if (!dialog.open) dialog.showModal();
}

function collectProfilePayload() {
  const modelId = fieldValue("#profileModelId");
  const versionLabel = fieldValue("#profileVersion");
  if (!modelId || !versionLabel) throw new Error("模型家族和代表版本不能为空。");
  const sources = $$("[data-source-row]").map((row) => {
    const title = row.querySelector(".source-title")?.value.trim() || "";
    const url = row.querySelector(".source-url")?.value.trim() || "";
    const sourceType = row.querySelector(".source-type")?.value || "official_page";
    const note = row.querySelector(".source-note")?.value.trim() || "";
    const verified = row.querySelector(".source-verified")?.value || "";
    const published = row.querySelector(".source-published")?.value || "";
    if (!title && !url && !note) return null;
    if (!title || !url) throw new Error("每条资料来源都需要填写标题和网址。");
    if (!/^https?:\/\//i.test(url)) throw new Error("来源网址必须以 http:// 或 https:// 开头。");
    return {
      title, url, source_type: sourceType, note,
      verified_at: verified || null, published_at: published || null,
    };
  }).filter(Boolean);
  if (!sources.length) throw new Error("至少保留一条资料来源，发布前必须能够追溯。");
  return {
    model_id: modelId,
    version_label: versionLabel,
    architecture: fieldValue("#profileArchitecture"),
    modalities: fieldValue("#profileModalities"),
    total_params: fieldValue("#profileTotalParams"),
    active_params: fieldValue("#profileActiveParams"),
    context_window: fieldValue("#profileContext"),
    license: fieldValue("#profileLicense"),
    open_source_status: fieldValue("#profileOpenSource"),
    deployment_requirement: fieldValue("#profileDeployment"),
    reasoning_control: fieldValue("#profileReasoning"),
    positioning: fieldValue("#profilePositioning"),
    bottom_line: fieldValue("#profileBottomLine"),
    review_note: fieldValue("#profileReviewNote"),
    training: {
      data_summary: fieldValue("#profileTrainingData"),
      pretraining: fieldValue("#profilePretraining"),
      post_training: fieldValue("#profilePostTraining"),
      optimization: fieldValue("#profileOptimization"),
      disclosure: fieldValue("#profileDisclosure"),
    },
    assessments: {
      strengths: lineValues("#profileStrengths"),
      weaknesses: lineValues("#profileWeaknesses"),
      use_cases: lineValues("#profileUseCases"),
      avoid_scenarios: lineValues("#profileAvoidScenarios"),
    },
    sources,
  };
}

async function saveProfile(event) {
  event.preventDefault();
  const submit = $("#adminProfileForm button[type='submit']");
  const message = $("#adminProfileMsg");
  try {
    const payload = collectProfilePayload();
    const profileId = fieldValue("#profileId");
    submit.disabled = true;
    setMessage(message, "正在保存…");
    const result = profileId
      ? await api.adminPut(`/api/admin/profiles/${encodeURIComponent(profileId)}`, payload)
      : await api.adminPost("/api/admin/profiles", payload);
    toast(result.message || "档案已保存。");
    $("#adminProfileDialog").close();
    await loadAll();
  } catch (error) {
    setMessage(message, error.message || "保存失败。", true);
  } finally {
    submit.disabled = false;
  }
}

async function changeProfileStatus(id, action) {
  const labels = { submit: "提交审核", approve: "批准并发布", reject: "驳回", draft: "退回草稿" };
  if (!window.confirm(`确认${labels[action] || action}这份档案？`)) return;
  try {
    const result = await api.adminPost(`/api/admin/profiles/${encodeURIComponent(id)}/status`, { action, note: "管理台操作" });
    toast(result.message || "档案状态已更新。");
    await loadAll();
  } catch (error) { toast(error.message, "error"); }
}

/* ------------------------------------------------------------------ leaderboard */
function lbStatus(status) {
  return {
    ready: ["已同步", "badge--ok"],
    stale: ["当前快照已过期", "badge--warn"],
    pending: ["尚未同步", "badge--dim"],
    unavailable: ["未配置", "badge--dim"],
  }[status] || [status || "未知", "badge--dim"];
}

function renderLeaderboardAdmin() {
  const data = state.leaderboard;
  if (!data) return;
  const sourceId = data.source_id || state.lbSource;
  const sourceLabel = data.source_name || sourceId;
  const [statusLabel, statusClass] = lbStatus(data.status);
  const cur = data.current;
  const last = data.last_sync;
  $("#adminLbSources").innerHTML = (data.sources || []).map((source) => `
    <button type="button" role="tab" aria-selected="${source.id === sourceId}" class="source-tab ${source.id === sourceId ? "is-active" : ""}" data-lb-source="${escapeHtml(source.id)}">
      ${escapeHtml(source.name)}${source.enabled ? "" : " <small>可选 · 未配置</small>"}
    </button>`).join("");
  $("#adminLbSync").textContent = `立即同步 ${sourceLabel}`;
  $("#adminLbSummary").innerHTML = `<div class="admin-lb-summary-grid">
    <div><span>来源状态</span><strong><span class="badge ${statusClass}">${escapeHtml(statusLabel)}</span></strong></div>
    <div><span>当前快照</span><strong>${cur ? `#${escapeHtml(String(cur.snapshot_id))} · ${escapeHtml(String(cur.entry_count))} 条` : "暂无"}</strong></div>
    <div><span>本次抓取</span><strong>${cur?.fetched_at ? escapeHtml(formatDate(cur.fetched_at, true)) : "尚未同步"}</strong></div>
    <div><span>来源更新时间</span><strong>${cur?.source_updated_at ? escapeHtml(formatDate(cur.source_updated_at, true)) : escapeHtml(cur?.source_updated_note || "来源未标注")}</strong></div>
    <div><span>最近操作</span><strong>${last ? `${escapeHtml(last.action)} / ${escapeHtml(last.status)}` : "暂无记录"}</strong></div>
    <div><span>最近记录时间</span><strong>${last?.created_at ? escapeHtml(formatDate(last.created_at, true)) : "—"}</strong></div>
  </div>
  ${data.message ? `<p class="small muted mt-10">${escapeHtml(data.message)}</p>` : ""}
  ${last?.message ? `<p class="small muted mt-6">最近日志：${escapeHtml(last.message)}</p>` : ""}`;

  const history = data.history || [];
  $("#adminLbHistory").innerHTML = history.length ? history.map((item) => `<article class="admin-card admin-snapshot ${item.is_current ? "is-current" : ""}">
    <div class="admin-card__head">
      <div><h3>快照 #${escapeHtml(String(item.id))}</h3>
        <div class="admin-card__meta">
          ${item.is_current ? chip("当前快照", "chip--mint") : chip("历史快照", "chip--dim")}
          <span>${escapeHtml(formatDate(item.fetched_at, true))}</span>
          <span>${escapeHtml(String(item.entry_count))} 条</span>
          ${(item.dropped || []).length ? `<span>退出前 50：${escapeHtml(String(item.dropped.length))} 条</span>` : ""}
        </div>
      </div>
      ${item.is_current ? "" : `<button class="btn btn--ghost btn--sm" type="button" data-lb-rollback="${escapeHtml(String(item.id))}">回滚到此快照</button>`}
    </div>
    <div class="admin-card__meta"><span>${escapeHtml(item.method_version || "")}</span></div>
  </article>`).join("") : `<div class="admin-empty">还没有历史快照。点击“立即同步”抓取当前榜单。</div>`;

  const entries = cur?.entries || [];
  $("#adminLbPreview").innerHTML = entries.length ? `<table class="compare-table leaderboard-table admin-lb-table">
    <thead><tr><th>排名</th><th>模型</th><th>厂商</th><th>指标</th></tr></thead>
    <tbody>${entries.slice(0, 10).map((entry) => `<tr><td><span class="rank-pill ${entry.rank <= 3 ? "rank-pill--top" : ""}">${escapeHtml(String(entry.rank))}</span></td><td>${escapeHtml(entry.model_name)}</td><td>${escapeHtml(entry.developer || "来源未提供")}</td><td><strong>${escapeHtml(String(entry.score ?? "—"))}</strong></td></tr>`).join("")}</tbody>
  </table>` : `<p class="muted small">当前来源没有可展示的快照数据。</p>`;
}

async function loadLeaderboardAdmin(source) {
  state.lbSource = source || state.lbSource || "aa";
  state.leaderboard = await api.adminGet(`/api/admin/leaderboard?source=${encodeURIComponent(state.lbSource)}`);
  state.lbSource = state.leaderboard?.source_id || state.lbSource;
  renderLeaderboardAdmin();
}

async function syncLeaderboardAdmin() {
  const button = $("#adminLbSync");
  const message = $("#adminLbMessage");
  const html = $("#adminLbHtml")?.value || "";
  const oldText = button.textContent;
  button.disabled = true;
  button.textContent = "同步中…";
  setMessage(message, "正在抓取并校验完整前 50 条记录…");
  try {
    const result = await api.adminPost(`/api/admin/leaderboard/${encodeURIComponent(state.lbSource)}/sync`, html.trim() ? { html } : {});
    setMessage(message, result.message || (result.ok ? "同步成功。" : "同步失败。"), !result.ok);
    toast(result.message || (result.ok ? "同步成功。" : "同步失败。"), result.ok ? "ok" : "error");
    if (result.ok) $("#adminLbHtml").value = "";
    await loadAll();
  } catch (error) {
    setMessage(message, error.message || "同步失败。", true);
    toast(error.message || "同步失败。", "error");
  } finally {
    button.disabled = false;
    button.textContent = oldText;
  }
}

async function rollbackLeaderboard(snapshotId) {
  if (!window.confirm(`确认把当前快照回滚到 #${snapshotId}？`)) return;
  try {
    const result = await api.adminPost(`/api/admin/leaderboard/snapshots/${encodeURIComponent(snapshotId)}/rollback`, {});
    toast(result.message || "回滚成功。");
    await loadAll();
  } catch (error) { toast(error.message, "error"); }
}

function switchTab(name) {
  $$("[data-admin-tab]").forEach((btn) => {
    const active = btn.dataset.adminTab === name;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  $$("[data-admin-panel]").forEach((panel) => { panel.hidden = panel.dataset.adminPanel !== name; });
}

async function loadAll() {
  const [overview, pending, submissions, batches, profileQueue, leaderboard] = await Promise.all([
    api.adminGet("/api/admin/overview"),
    api.adminGet("/api/admin/benefits?status=pending&limit=100"),
    api.adminGet("/api/admin/submissions?status=pending"),
    api.adminGet("/api/admin/import/batches"),
    api.adminGet("/api/admin/profiles?status=all"),
    api.adminGet(`/api/admin/leaderboard?source=${encodeURIComponent(state.lbSource)}`),
  ]);
  state.overview = overview;
  state.pending = pending.items || [];
  state.submissions = submissions.items || [];
  state.batches = batches.items || [];
  state.profiles = profileQueue.items || [];
  state.leaderboard = leaderboard;
  state.lbSource = leaderboard?.source_id || state.lbSource;
  renderStats();
  renderPending();
  renderSubmissions();
  renderBatchesAndLogs();
  renderProfilesAdmin();
  renderLeaderboardAdmin();
}

async function ensureProfileModels() {
  if (state.profileModels.length) return;
  try {
    const catalog = await api.get("/api/models");
    state.profileModels = catalog.items || [];
  } catch {
    state.profileModels = [];
  }
}

async function boot() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) { showLogin(); return; }
  try {
    await api.adminGet("/api/admin/session");
    showDashboard();
    await ensureProfileModels();
    await loadAll();
  } catch (error) {
    if (error.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      showLogin("管理员令牌无效或已过期，请重新输入。");
    } else {
      showLogin(error.message || "管理台加载失败。");
    }
  }
}

async function approveBenefit(id) {
  const level = $(`.admin-level[data-id="${CSS.escape(id)}"]`)?.value || "B";
  const evidence = $(`.admin-evidence[data-id="${CSS.escape(id)}"]`)?.value.trim() || "";
  const note = $(`.admin-note[data-id="${CSS.escape(id)}"]`)?.value.trim() || "";
  if (level === "B" && !/^https?:\/\//i.test(evidence)) {
    toast("B 级核验通过需要有效证据链接。", "error");
    return;
  }
  try {
    await api.adminPost(`/api/admin/benefits/${encodeURIComponent(id)}/verify`, {
      action: "approve", level, evidence_url: evidence, note,
    });
    toast("已核验通过，条目进入有效福利。");
    await loadAll();
  } catch (error) { toast(error.message, "error"); }
}

async function rejectBenefit(id) {
  if (!window.confirm("确认驳回这条福利？它会转为失效并保留记录。")) return;
  const note = $(`.admin-note[data-id="${CSS.escape(id)}"]`)?.value.trim() || "";
  try {
    await api.adminPost(`/api/admin/benefits/${encodeURIComponent(id)}/verify`, { action: "reject", note });
    toast("已驳回并标记失效。");
    await loadAll();
  } catch (error) { toast(error.message, "error"); }
}

async function reviewSubmission(id, action) {
  if (action === "reject" && !window.confirm("确认驳回这条用户提交？")) return;
  const note = $(`[data-submission-card="${CSS.escape(id)}"] .sub-note`)?.value.trim() || "";
  try {
    const result = await api.adminPost(`/api/admin/submissions/${encodeURIComponent(id)}/review`, {
      action, note, model_id: "", platform_name: "",
    });
    toast(result.message || "已处理。");
    await loadAll();
    if (action === "approve") switchTab("review");
  } catch (error) { toast(error.message, "error"); }
}

function collectImport() {
  return {
    format: $("#importFormat").value,
    source_name: $("#importSourceName").value.trim(),
    content: $("#importContent").value,
  };
}

function bindEvents() {
  $("#adminLoginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const token = $("#adminTokenInput").value.trim();
    if (!token) return;
    localStorage.setItem(TOKEN_KEY, token);
    try {
      await api.adminGet("/api/admin/session");
      $("#adminTokenInput").value = "";
      showDashboard();
      await ensureProfileModels();
      await loadAll();
    } catch (error) {
      localStorage.removeItem(TOKEN_KEY);
      setMessage($("#adminLoginError"), "令牌校验失败，请检查 EGG_ADMIN_TOKEN 配置。", true);
    }
  });

  $("#adminLogout").addEventListener("click", () => {
    localStorage.removeItem(TOKEN_KEY);
    showLogin();
  });

  $("#adminRefresh").addEventListener("click", async () => {
    try { await loadAll(); toast("队列已刷新。"); } catch (error) { toast(error.message, "error"); }
  });

  $$("[data-admin-tab]").forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.adminTab)));

  $("#adminProfileFilter").addEventListener("change", (event) => {
    state.profileFilter = event.target.value || "all";
    renderProfilesAdmin();
  });
  $("#adminNewProfile").addEventListener("click", () => openProfileEditor(null));
  $("#adminProfileList").addEventListener("click", (event) => {
    const edit = event.target.closest("[data-profile-edit]");
    if (edit) {
      const profile = state.profiles.find((item) => String(item.id) === edit.dataset.profileEdit);
      if (profile) openProfileEditor(profile);
      return;
    }
    const action = event.target.closest("[data-profile-action]");
    if (action) changeProfileStatus(action.dataset.profileId, action.dataset.profileAction);
  });
  $("#adminProfileClose").addEventListener("click", () => $("#adminProfileDialog").close());
  $("#adminProfileCancel").addEventListener("click", () => $("#adminProfileDialog").close());
  $("#adminProfileForm").addEventListener("submit", saveProfile);
  $("#addProfileSource").addEventListener("click", () => {
    $("#profileSourceRows").insertAdjacentHTML("beforeend", sourceRowHtml());
  });
  $("#profileSourceRows").addEventListener("click", (event) => {
    const button = event.target.closest("[data-source-remove]");
    if (!button) return;
    const rows = $$("[data-source-row]");
    if (rows.length <= 1) { toast("至少保留一条资料来源。", "error"); return; }
    button.closest("[data-source-row]").remove();
  });
  $("#adminLbSources").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-lb-source]");
    if (!button) return;
    try { await loadLeaderboardAdmin(button.dataset.lbSource); } catch (error) { toast(error.message, "error"); }
  });
  $("#adminLbSync").addEventListener("click", syncLeaderboardAdmin);
  $("#adminLbHistory").addEventListener("click", (event) => {
    const button = event.target.closest("[data-lb-rollback]");
    if (button) rollbackLeaderboard(button.dataset.lbRollback);
  });
  $("#adminLbFile").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      $("#adminLbHtml").value = await file.text();
      setMessage($("#adminLbMessage"), `已读取本地文件 ${file.name}，点击“立即同步”进行离线解析。`);
    } catch (error) {
      setMessage($("#adminLbMessage"), `读取文件失败：${error.message || error}`, true);
    }
  });

  $("#adminBenefitList").addEventListener("click", (event) => {
    const approve = event.target.closest("[data-admin-approve]");
    if (approve) { approveBenefit(approve.dataset.adminApprove); return; }
    const reject = event.target.closest("[data-admin-reject]");
    if (reject) rejectBenefit(reject.dataset.adminReject);
  });
  $("#adminSubmissionList").addEventListener("click", (event) => {
    const approve = event.target.closest("[data-submission-approve]");
    if (approve) { reviewSubmission(approve.dataset.submissionApprove, "approve"); return; }
    const reject = event.target.closest("[data-submission-reject]");
    if (reject) reviewSubmission(reject.dataset.submissionReject, "reject");
  });

  $("#adminImportForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = collectImport();
    const message = $("#adminImportMessage");
    if (!payload.content.trim()) { setMessage(message, "请先粘贴要解析的内容。", true); return; }
    try {
      setMessage(message, "正在解析并核验…");
      const result = await api.adminPost("/api/admin/import/preview", payload);
      state.previewPayload = payload;
      state.previewResult = result;
      renderPreview(result);
      setMessage(message, `解析完成：共 ${result.counts.total} 条，${result.counts.review} 条可写入待核验队列。`);
    } catch (error) { setMessage(message, error.message, true); }
  });

  $("#adminSampleBtn").addEventListener("click", () => {
    $("#importFormat").value = "json";
    $("#importSourceName").value = "示例 · 社区公开线索";
    $("#importContent").value = JSON.stringify([
      {
        name: "GLM-4.7-Flash 新用户免费体验",
        model: "GLM-4.7-Flash", platform: "智谱 BigModel",
        claim_url: "https://docs.bigmodel.cn/cn/guide/start/model-overview",
        description: "新用户注册后可体验免费模型，具体额度以官方页面为准。",
        evidence_url: "https://docs.bigmodel.cn/cn/guide/start/model-overview",
        quota_text: "免费模型体验额度", updated_at: "2026-12-17",
      },
      {
        name: "ChatGPT Plus 免费体验",
        model: "GPT-4o", platform: "OpenAI",
        claim_url: "https://openai.com/chatgpt/pricing/",
        description: "海外模型，不在国产模型收录范围。",
        evidence_url: "https://openai.com/chatgpt/pricing/", updated_at: "2026-12-17",
      },
    ], null, 2);
  });

  $("#adminCommitBtn").addEventListener("click", async () => {
    const message = $("#adminImportMessage");
    if (!state.previewPayload || !state.previewResult) return;
    const count = state.previewResult.counts.review;
    if (!count) return;
    if (!window.confirm(`确认把 ${count} 条线索写入待核验队列？它们不会直接公开为有效福利。`)) return;
    try {
      setMessage(message, "正在写入待核验队列…");
      const result = await api.adminPost("/api/admin/import/commit", state.previewPayload);
      setMessage(message, result.message || "已写入待核验队列。");
      toast(`已创建 ${result.counts.created_pending} 条待核验福利。`);
      state.previewPayload = null;
      state.previewResult = null;
      renderPreview(null);
      $("#adminCommitBtn").disabled = true;
      await loadAll();
      switchTab("review");
    } catch (error) { setMessage(message, error.message, true); }
  });
}

bindEvents();
boot();
