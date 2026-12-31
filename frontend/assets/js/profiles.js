/* Technical dossiers, model comparison and independent global leaderboards. */
import {
  api, escapeHtml as esc, qs, qsa, parseQuery, formatDate, fmtNumber, safeUrl, store, navigate, debounce,
} from "./api.js";
import { icon, toast, openModal } from "./ui.js";

const UNKNOWN = "官方未披露";
const COMPARE_LIMIT = 6;
const SOURCE_TYPE_LABELS = {
  official_paper: "官方论文", official_blog: "官方博客", official_repo: "官方仓库",
  official_docs: "官方文档", official_page: "官方页面", benchmark: "第三方评测", third_party: "第三方资料",
};
const TRAINING_FIELDS = [
  ["data_summary", "训练数据概览"], ["pretraining", "预训练"], ["post_training", "后训练"],
  ["optimization", "优化方法"], ["disclosure", "披露程度"],
];
const SCENES = [
  { id: "all", label: "全部维度", keys: [] },
  { id: "coding", label: "编程", keys: ["open_source_status", "deployment_requirement", "context_window", "assessments.strengths", "assessments.weaknesses"] },
  { id: "reasoning", label: "推理", keys: ["reasoning_control", "architecture", "params", "assessments.use_cases"] },
  { id: "long_context", label: "长文本", keys: ["context_window", "architecture", "deployment_requirement", "assessments.use_cases"] },
  { id: "multimodal", label: "多模态", keys: ["modalities", "architecture", "context_window", "assessments.use_cases"] },
  { id: "local", label: "本地部署", keys: ["open_source_status", "deployment_requirement", "params", "license"] },
  { id: "chinese", label: "中文写作", keys: ["positioning", "bottom_line", "assessments.use_cases", "assessments.strengths"] },
];
let leaderboardCache = null;

const val = (value, fallback = UNKNOWN) => (value === null || value === undefined || value === "" ? fallback : String(value));
const text = (value, fallback = UNKNOWN) => esc(val(value, fallback));
const profileUrl = (item) => `/profiles/${item.id}`;
const compareUrl = (ids) => `/model-compare${ids?.length ? `?ids=${ids.join(",")}` : ""}`;

function listItems(items, empty = "官方未披露") {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (!list.length) return `<p class="muted small">${empty}</p>`;
  return `<ul class="bullet-list">${list.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`;
}

function profileCompareButton(item, large = false) {
  const active = store.profileCompare().includes(Number(item.id));
  return `<button class="btn ${active ? "btn--mint" : "btn--ghost"} ${large ? "" : "btn--sm"}" type="button" data-profile-compare="${item.id}" aria-pressed="${active}">${icon(active ? "check" : "compare")}${active ? "已加入对比" : "加入对比"}</button>`;
}

function sourceChip(type) {
  return `<span class="chip chip--dim">${esc(SOURCE_TYPE_LABELS[type] || type || "资料来源")}</span>`;
}

function profileCard(item) {
  const strengths = listItems((item.assessments?.strengths || []).slice(0, 2), "暂无优点摘要");
  return `<article class="profile-card glass liquid-card" data-profile-card data-search="${esc([
    item.model_name, item.model_name_en, item.provider_name, item.version_label, item.architecture, item.positioning,
  ].filter(Boolean).join(" ").toLowerCase())}">
    <div class="profile-card__top">
      <span class="eyebrow">TECHNICAL DOSSIER</span>
      <span class="badge badge--published">已发布</span>
    </div>
    <div class="profile-card__title">
      <div>
        <h2><a href="${profileUrl(item)}" data-link>${esc(item.model_name || "未命名模型")}</a></h2>
        <p class="profile-card__version">${text(item.version_label)}</p>
      </div>
    </div>
    <p class="profile-card__provider">${text(item.provider_name)} · ${text(item.context_window)} 上下文 · ${text(item.open_source_status)}</p>
    <p class="profile-card__positioning">${text(item.positioning)}</p>
    <div class="profile-card__facts">
      <span><small>架构</small>${text(item.architecture)}</span>
      <span><small>许可</small>${text(item.license)}</span>
      <span><small>核验日期</small>${text(item.verified_at ? formatDate(item.verified_at) : "")}</span>
    </div>
    <div class="profile-card__strengths"><small>显著优点</small>${strengths}</div>
    <div class="profile-card__foot">
      <a class="btn btn--ghost btn--sm" href="${profileUrl(item)}" data-link>${icon("book")}查看档案</a>
      ${profileCompareButton(item)}
    </div>
  </article>`;
}

export async function profilesView() {
  const data = await api.get("/api/profiles");
  const items = data.items || [];
  const selected = store.profileCompare();
  return `<div class="container page-shell profiles-page">
    <section class="page-head">
      <span class="eyebrow">MODEL DOSSIERS · ${items.length} 份已发布档案</span>
      <h1>模型技术档案</h1>
      <p>把“参数、架构、训练方式、优点与边界”拆成可核验的工程信息。所有描述均绑定来源；官方没有公开的内容，我们写“官方未披露”，不靠猜测补齐。</p>
      <div class="page-head__actions">
        <a class="btn btn--primary" href="${compareUrl(selected)}" data-link>${icon("compare")}去对比模型</a>
        <a class="btn btn--ghost" href="/leaderboard" data-link>${icon("trophy")}查看全球榜</a>
      </div>
    </section>
    <div class="profile-toolbar glass">
      <label class="field profile-search">
        <span class="field-label">筛选档案</span>
        <input type="search" id="profileSearchInput" placeholder="搜索模型、厂商、架构或定位…" aria-label="筛选技术档案">
      </label>
      <div class="profile-toolbar__right">
        <span class="small muted">已选 <strong id="profileCompareCount">${selected.length}</strong> / ${COMPARE_LIMIT}</span>
        <a class="btn btn--primary btn--sm" id="profileCompareBtn" href="${compareUrl(selected)}" data-link>${icon("compare")}模型对比</a>
      </div>
    </div>
    <div id="profileGrid" class="profile-grid">
      ${items.map(profileCard).join("")}
    </div>
    <div id="profileEmpty" class="admin-empty" hidden>没有匹配的档案，换个关键词试试。</div>
    <p class="notice mt-18">档案只讨论模型公开技术信息，不代表对其安全、合规或商业表现的保证。免费权益请在对应模型页面另行核验。</p>
  </div>`;
}

function updateCompareSummary() {
  const selected = store.profileCompare();
  const count = qs("#profileCompareCount");
  const link = qs("#profileCompareBtn");
  if (count) count.textContent = String(selected.length);
  if (link) link.setAttribute("href", compareUrl(selected));
  qsa("[data-profile-compare]").forEach((button) => {
    const active = selected.includes(Number(button.dataset.profileCompare));
    button.classList.toggle("btn--mint", active);
    button.classList.toggle("btn--ghost", !active);
    button.setAttribute("aria-pressed", String(active));
    button.innerHTML = `${icon(active ? "check" : "compare")}${active ? "已加入对比" : "加入对比"}`;
  });
}

function toggleCompare(id) {
  const result = store.toggleProfileCompare(id);
  if (result === "full") toast("一次最多对比 6 个模型档案。", "error");
  updateCompareSummary();
  return result;
}

export function bindProfilesList(root = document) {
  root.querySelectorAll("[data-profile-compare]").forEach((button) => {
    button.addEventListener("click", () => toggleCompare(button.dataset.profileCompare));
  });
  const search = qs("#profileSearchInput", root);
  if (search) {
    const apply = () => {
      const query = search.value.trim().toLowerCase();
      let visible = 0;
      qsa("[data-profile-card]", root).forEach((card) => {
        const match = !query || (card.dataset.search || "").includes(query);
        card.hidden = !match;
        if (match) visible += 1;
      });
      const empty = qs("#profileEmpty", root);
      if (empty) empty.hidden = visible > 0;
    };
    search.addEventListener("input", debounce(apply, 120));
  }
}

export async function profileDetailView(id) {
  let item;
  try {
    item = await api.get(`/api/profiles/${encodeURIComponent(id)}`);
  } catch (error) {
    return `<div class="container"><div class="glass panel error-panel"><span class="eyebrow">未找到档案</span><h2>这份档案暂时看不到</h2><p class="muted">${esc(error.message || "加载失败")}</p><a class="btn btn--primary mt-16" href="/profiles" data-link>返回模型档案</a></div></div>`;
  }
  const training = item.training || {};
  const assessments = item.assessments || {};
  const sources = item.sources || [];
  return `<div class="container page-shell profile-detail-page">
    <nav class="breadcrumb" aria-label="面包屑"><a href="/profiles" data-link>模型档案</a><span>/</span><span>${esc(item.model_name)}</span></nav>
    <section class="profile-hero glass liquid-card">
      <div class="profile-hero__main">
        <div class="row wrap gap-8">
          <span class="badge badge--published">${text(item.status_label, "已发布")}</span>
          <span class="chip chip--dim">${text(item.open_source_status)}</span>
          <span class="chip chip--dim">${text(item.modalities)}</span>
        </div>
        <h1>${esc(item.model_name || "模型档案")} <span>${text(item.version_label)}</span></h1>
        <p class="profile-hero__provider">${text(item.provider_name)}${item.model_name_en ? ` · ${esc(item.model_name_en)}` : ""}</p>
        <p class="profile-hero__positioning">${text(item.positioning)}</p>
        <div class="profile-hero__facts">
          <span><small>上下文</small>${text(item.context_window)}</span>
          <span><small>总参数 / 激活参数</small>${text(item.total_params)} / ${text(item.active_params)}</span>
          <span><small>许可</small>${text(item.license)}</span>
          <span><small>核验日期</small>${text(item.verified_at ? formatDate(item.verified_at) : "")}</span>
        </div>
      </div>
      <div class="profile-hero__side">
        <div class="profile-hero__actions">
          <a class="btn btn--primary" href="/models/${esc(item.model_id)}" data-link>${icon("basket")}查看免费权益</a>
          ${profileCompareButton(item, true)}
          <a class="btn btn--quiet" href="/model-compare?ids=${item.id}" data-link>${icon("compare")}去对比</a>
        </div>
        <p class="small muted">档案是技术说明，不是性能排行榜。涉及免费额度、有效期和硬性门槛，以模型页面中标注的证据为准。</p>
      </div>
    </section>

    <div class="profile-detail-grid">
      <div class="profile-detail-main">
        <section class="glass section-card">
          <p class="eyebrow">BOTTOM LINE</p>
          <h2>一句话结论</h2>
          <p class="lead-text">${text(item.bottom_line)}</p>
          <div class="profile-arch">
            <h3>架构与参数</h3>
            <dl class="detail-grid">
              <div><dt>架构</dt><dd>${text(item.architecture)}</dd></div>
              <div><dt>总参数</dt><dd>${text(item.total_params)}</dd></div>
              <div><dt>激活参数</dt><dd>${text(item.active_params)}</dd></div>
              <div><dt>模态</dt><dd>${text(item.modalities)}</dd></div>
              <div><dt>上下文</dt><dd>${text(item.context_window)}</dd></div>
              <div><dt>开放状态</dt><dd>${text(item.open_source_status)}</dd></div>
              <div><dt>部署要求</dt><dd>${text(item.deployment_requirement)}</dd></div>
              <div><dt>许可</dt><dd>${text(item.license)}</dd></div>
            </dl>
          </div>
        </section>
        <section class="glass section-card">
          <p class="eyebrow">TRAINING & TRANSPARENCY</p>
          <h2>训练方式与数据透明度</h2>
          <div class="training-list">
            ${TRAINING_FIELDS.map(([key, label]) => `<div class="training-row"><h3>${label}</h3><p>${text(training[key])}</p></div>`).join("")}
          </div>
        </section>
        <section class="glass section-card">
          <p class="eyebrow">LIMITS & CHOICES</p>
          <h2>能力边界与选择建议</h2>
          <div class="assessment-grid">
            <div class="assessment-card assessment-card--good"><h3>显著优点</h3>${listItems(assessments.strengths)}</div>
            <div class="assessment-card assessment-card--warn"><h3>显著缺点</h3>${listItems(assessments.weaknesses)}</div>
            <div class="assessment-card"><h3>适用场景</h3>${listItems(assessments.use_cases)}</div>
            <div class="assessment-card assessment-card--danger"><h3>不适用 / 谨慎场景</h3>${listItems(assessments.avoid_scenarios)}</div>
          </div>
          <p class="small muted mt-12">推理控制：${text(item.reasoning_control)}</p>
        </section>
      </div>
      <aside class="profile-detail-side">
        <section class="glass section-card">
          <p class="eyebrow">AT A GLANCE</p>
          <h2>档案速览</h2>
          <div class="profile-side-list">
            <div><small>代表版本</small><strong>${text(item.version_label)}</strong></div>
            <div><small>厂商</small><strong>${text(item.provider_name)}</strong></div>
            <div><small>来源数量</small><strong>${sources.length} 条</strong></div>
            <div><small>核验状态</small><strong>${text(item.status_label, "已发布")}</strong></div>
          </div>
        </section>
        <section class="glass section-card">
          <p class="eyebrow">SOURCE BINDING</p>
          <h2>来源与核验</h2>
          <p class="small muted">每条核心描述尽量绑定本档案的来源列表。点击来源可跳转到原始页面，核对公开信息。</p>
          <div class="source-list">
            ${sources.length ? sources.map((source) => `
              <div class="source-item">
                <div class="source-item__title">${esc(source.title || "未命名来源")}</div>
                <div class="row wrap gap-6">${sourceChip(source.source_type)}${source.published_at ? `<span class="small muted">发布：${esc(source.published_at)}</span>` : ""}${source.verified_at ? `<span class="small muted">核验：${esc(formatDate(source.verified_at))}</span>` : ""}</div>
                ${safeUrl(source.url) ? `<a class="source-link" href="${esc(safeUrl(source.url))}" target="_blank" rel="noopener noreferrer">${icon("external")}打开原始来源</a>` : ""}
              </div>`).join("") : `<p class="muted small">暂未提供来源，请联系管理员补齐。</p>`}
          </div>
        </section>
      </aside>
    </div>
    <p class="notice">数据说明：本页以模型公开技术资料为依据。不同厂商的参数量口径、上下文口径和训练披露程度可能不同；表中“官方未披露”表示我们未能从引用来源中确认，而非数值为零。返回 <a href="/profiles" data-link>模型档案列表</a>。</p>
  </div>`;
}

export function bindProfileDetail(root = document) {
  root.querySelectorAll("[data-profile-compare]").forEach((button) => {
    button.addEventListener("click", () => {
      const result = toggleCompare(button.dataset.profileCompare);
      if (result === "added") toast("已加入模型对比。");
    });
  });
}

function dimensionValue(item, key) {
  if (key === "params") return text(item.params);
  if (key === "training_summary") return text(item.training_summary);
  if (key.startsWith("assessments.")) {
    const list = item.assessments?.[key.slice("assessments.".length)] || [];
    return list.length ? `<ul class="bullet-list">${list.map((entry) => `<li>${esc(entry)}</li>`).join("")}</ul>` : `<span class="muted">${UNKNOWN}</span>`;
  }
  if (key.startsWith("training.")) return text(item.training?.[key.slice("training.".length)]);
  return text(item[key]);
}

function compareTable(data) {
  const dims = data.dimensions || [];
  const items = data.items || [];
  const header = items.map((item) => `<th>
    <a href="${profileUrl(item)}" data-link>${esc(item.model_name || "模型")}</a>
    <span class="compare-version">${text(item.version_label)}</span>
    <span class="compare-provider">${text(item.provider_name)}</span>
  </th>`).join("");
  const desktopRows = dims.map((dim) => `<tr class="compare-matrix" data-compare-dim="${esc(dim.key)}">
    <th scope="row">${esc(dim.label)}</th>
    ${items.map((item) => `<td>${dimensionValue(item, dim.key)}</td>`).join("")}
  </tr>`).join("");
  const mobileGroups = dims.map((dim) => `<section class="compare-matrix compare-mobile-card" data-compare-dim="${esc(dim.key)}">
    <h3>${esc(dim.label)}</h3>
    <div class="compare-mobile-grid">
      ${items.map((item) => `<div><a class="compare-mobile-model" href="${profileUrl(item)}" data-link>${esc(item.model_name)} <small>${esc(item.version_label || UNKNOWN)}</small></a><div>${dimensionValue(item, dim.key)}</div></div>`).join("")}
    </div>
  </section>`).join("");
  return `<div class="compare-result-head">
      <p class="eyebrow">SIDE-BY-SIDE</p>
      <h2>同维度并排对比 <span>${items.length} 份档案</span></h2>
      <p class="muted">${esc(data.note || "")}</p>
    </div>
    <div class="compare-scene-note" id="compareSceneNote" hidden></div>
    <div class="compare-desktop table-scroll">
      <table class="compare-table profile-compare-table">
        <thead><tr><th class="compare-sticky-col">对比维度</th>${header}</tr></thead>
        <tbody>${desktopRows}</tbody>
      </table>
    </div>
    <div class="compare-mobile">${mobileGroups}</div>`;
}

function comparePlaceholder() {
  return `<div class="glass panel compare-empty"><span class="eyebrow">SELECT 2–6 DOSSIERS</span><h2>先选至少 2 份模型档案</h2><p class="muted">在左侧勾选模型，即可按相同维度并排对比。未知字段统一显示“官方未披露”，我们不会替你编一个数值。</p></div>`;
}

function applyScene(sceneId) {
  const scene = SCENES.find((item) => item.id === sceneId) || SCENES[0];
  const keys = new Set(scene.keys);
  qsa("[data-compare-scene]").forEach((button) => {
    const active = button.dataset.compareScene === scene.id;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  qsa(".compare-matrix").forEach((row) => {
    const focus = scene.id === "all" || keys.has(row.dataset.compareDim);
    row.classList.toggle("is-focus", scene.id !== "all" && focus);
    row.classList.toggle("is-dimmed", scene.id !== "all" && !focus);
  });
  const note = qs("#compareSceneNote");
  if (note) {
    if (scene.id === "all") {
      note.hidden = true;
      note.textContent = "";
    } else {
      note.hidden = false;
      const labels = [...qsa(".compare-desktop [data-compare-dim]")].filter((row) => keys.has(row.dataset.compareDim))
        .map((row) => row.querySelector("th")?.textContent || "").filter(Boolean);
      note.innerHTML = `${icon("spark")} <strong>当前关注场景：${esc(scene.label)}</strong><span>聚焦维度：${esc(labels.join("、") || "相关维度")}。场景只是阅读重点，不是综合评分；其余维度仍保留在表中。</span>`;
    }
  }
  return scene;
}

function selectedIdsFromDom() {
  return qsa("[data-profile-toggle]:checked").map((input) => Number(input.value)).slice(0, COMPARE_LIMIT);
}

export async function modelCompareView() {
  const query = parseQuery();
  const queryIds = String(query.ids || "").split(",").map((part) => Number(part.trim()))
    .filter((value) => Number.isInteger(value) && value > 0);
  const selected = [...new Set(queryIds.length ? queryIds : store.profileCompare())].slice(0, COMPARE_LIMIT);
  if (queryIds.length) store.saveProfileCompare(selected);
  let listing = { items: [] };
  let data = null;
  let loadError = "";
  try {
    const requests = [api.get("/api/profiles")];
    if (selected.length >= 2) requests.push(api.get(`/api/compare?ids=${selected.join(",")}`));
    const results = await Promise.all(requests);
    listing = results[0];
    data = results[1] || null;
  } catch (error) {
    loadError = error.message || "对比数据加载失败。";
  }
  const profiles = listing.items || [];
  return `<div class="container page-shell compare-page model-compare-page">
    <section class="page-head">
      <span class="eyebrow">COMPARE 2–6 VERSIONS</span>
      <h1>模型技术对比</h1>
      <p>把参数、训练披露、能力边界与适用场景摆在同一张桌上。一次最多 6 份，同一模型家族只能选一个版本；我们不做“总分之一”来替厂商排名。</p>
      <div class="page-head__actions"><a class="btn btn--ghost" href="/profiles" data-link>${icon("book")}浏览全部档案</a></div>
    </section>
    <div class="compare-scene-bar glass">
      <span class="small muted">阅读重点</span>
      <div class="chips" role="group" aria-label="按场景聚焦">
        ${SCENES.map((scene) => `<button class="chip scene-chip ${scene.id === "all" ? "is-active" : ""}" type="button" data-compare-scene="${scene.id}" aria-pressed="${scene.id === "all"}">${esc(scene.label)}</button>`).join("")}
      </div>
    </div>
    <div class="model-compare-layout">
      <aside class="compare-picker-panel glass">
        <div class="section-head compact">
          <div><p class="eyebrow">PICK</p><h2>选择档案</h2></div>
          <span class="chip chip--dim" id="compareCount">${selected.length} / ${COMPARE_LIMIT}</span>
        </div>
        <div class="compare-profile-options">
          ${profiles.map((item) => `<label class="compare-option">
            <input type="checkbox" value="${item.id}" data-profile-toggle ${selected.includes(Number(item.id)) ? "checked" : ""}>
            <span><strong>${esc(item.model_name)}</strong><small>${esc(item.version_label)} · ${esc(item.provider_name)}</small></span>
          </label>`).join("")}
        </div>
        <p class="small muted mt-12">至少选择 2 份档案；先勾选，右侧会立即生成同维度对比。</p>
        <div class="compare-picker-actions">
          <button class="btn btn--primary btn--sm" type="button" id="compareGenerateBtn">${icon("compare")}生成对比</button>
          <button class="btn btn--quiet btn--sm" type="button" id="compareClearBtn">清空选择</button>
        </div>
      </aside>
      <section id="compareResult" class="compare-result" aria-live="polite">
        ${loadError ? `<div class="glass panel error-panel" role="alert"><span class="eyebrow">对比失败</span><h2>暂时无法对比</h2><p class="muted">${esc(loadError)}</p></div>` : (data ? compareTable(data) : comparePlaceholder())}
      </section>
    </div>
    <p class="notice mt-18">对比表中所有技术描述都以档案来源为准；价格、免费政策和额度不在此页展示。想算“哪家更划算”，请结合各自模型页的免费福利与硬门槛判断。</p>
  </div>`;
}

export function bindModelCompare(root = document) {
  let currentScene = "all";
  const result = qs("#compareResult", root);
  const updateCounter = (ids) => {
    const counter = qs("#compareCount", root);
    if (counter) counter.textContent = `${ids.length} / ${COMPARE_LIMIT}`;
    qsa("[data-profile-toggle]", root).forEach((input) => {
      input.disabled = !input.checked && ids.length >= COMPARE_LIMIT;
    });
  };
  const refresh = async () => {
    const ids = selectedIdsFromDom();
    store.saveProfileCompare(ids);
    updateCounter(ids);
    const path = `/model-compare${ids.length ? `?ids=${ids.join(",")}` : ""}`;
    history.replaceState({}, "", path);
    if (!result) return;
    if (ids.length < 2) {
      result.innerHTML = comparePlaceholder();
      return;
    }
    result.innerHTML = `<div class="glass panel compare-empty"><span class="boot-spinner" aria-hidden="true"></span><p>正在按同一组维度整理档案…</p></div>`;
    try {
      const data = await api.get(`/api/compare?ids=${ids.join(",")}`);
      result.innerHTML = compareTable(data);
      applyScene(currentScene);
    } catch (error) {
      result.innerHTML = `<div class="glass panel error-panel" role="alert"><span class="eyebrow">对比失败</span><h2>暂时无法对比</h2><p class="muted">${esc(error.message || "请求失败")}</p></div>`;
    }
  };
  qsa("[data-profile-toggle]", root).forEach((input) => {
    input.addEventListener("change", () => {
      const ids = selectedIdsFromDom();
      if (ids.length > COMPARE_LIMIT) {
        input.checked = false;
        toast("一次最多对比 6 份模型档案。", "error");
        return;
      }
      refresh();
    });
  });
  qs("#compareGenerateBtn", root)?.addEventListener("click", refresh);
  qs("#compareClearBtn", root)?.addEventListener("click", () => {
    qsa("[data-profile-toggle]", root).forEach((input) => { input.checked = false; });
    store.clearProfileCompare();
    history.replaceState({}, "", "/model-compare");
    updateCounter([]);
    if (result) result.innerHTML = comparePlaceholder();
  });
  qsa("[data-compare-scene]", root).forEach((button) => {
    button.addEventListener("click", () => {
      currentScene = button.dataset.compareScene;
      applyScene(currentScene);
    });
  });
  const ids = selectedIdsFromDom();
  updateCounter(ids);
  if (ids.length >= 2) applyScene("all");
}

function changeBadge(entry) {
  const label = entry.change_label || "first";
  if (label === "up") return `<span class="rank-change rank-change--up" title="较上一快照上升 ${Math.abs(entry.rank_change || 0)} 位">${icon("up")}${Math.abs(entry.rank_change || 0)}</span>`;
  if (label === "down") return `<span class="rank-change rank-change--down" title="较上一快照下降 ${Math.abs(entry.rank_change || 0)} 位">${icon("down")}${Math.abs(entry.rank_change || 0)}</span>`;
  if (label === "new") return `<span class="rank-change rank-change--new">新进</span>`;
  if (label === "same") return `<span class="rank-change rank-change--same">${icon("minus")}持平</span>`;
  return `<span class="rank-change rank-change--same">首次</span>`;
}

function leaderboardStatus(status) {
  return {
    ready: ["已同步", "badge--ok"],
    stale: ["当前快照已过期", "badge--warn"],
    pending: ["尚未同步", "badge--dim"],
    unavailable: ["未配置", "badge--dim"],
    historical: ["历史快照", "badge--info"],
  }[status] || [status || "未知", "badge--dim"];
}

function leaderboardMeta(data) {
  const cur = data.current;
  const [statusLabel, statusClass] = leaderboardStatus(data.status);
  return `<div class="leaderboard-meta glass liquid-card">
    <div class="leaderboard-meta__cell"><span>来源</span><strong>${esc(data.source_name || data.source_id)}</strong>${safeUrl(data.source?.homepage) ? `<a class="source-link" href="${esc(safeUrl(data.source.homepage))}" target="_blank" rel="noopener noreferrer">${icon("external")}来源主页</a>` : ""}</div>
    <div class="leaderboard-meta__cell"><span>评估指标 / 方法</span><strong>${text(cur?.method_version, "来源未提供")}</strong></div>
    <div class="leaderboard-meta__cell"><span>来源更新时间</span><strong>${text(cur?.source_updated_at ? formatDate(cur.source_updated_at) : cur?.source_updated_note, "尚未同步")}</strong></div>
    <div class="leaderboard-meta__cell"><span>本次抓取时间</span><strong>${text(cur?.fetched_at ? formatDate(cur.fetched_at, true) : "", "尚未同步")}</strong></div>
    <div class="leaderboard-meta__cell"><span>同步状态</span><strong><span class="badge ${statusClass}">${statusLabel}</span></strong></div>
    <div class="leaderboard-meta__cell"><span>边缘口径</span><strong>独立全球榜单，不计入国产免费福利统计</strong></div>
  </div>`;
}

function historyPanel(data) {
  const history = data.history || [];
  const selectedId = data.current?.snapshot_id;
  return `<aside class="leaderboard-history glass">
    <div class="section-head compact"><div><p class="eyebrow">SNAPSHOTS</p><h2>历史快照</h2></div></div>
    <p class="small muted">可切换到指定日期快照；每次同步都会保存原始抓取内容索引与解析记录。</p>
    ${history.length ? `<div class="history-list">
      ${history.map((item) => `<a class="history-item ${Number(selectedId) === Number(item.id) ? "is-active" : ""}" href="/leaderboard?source=${encodeURIComponent(data.source_id)}&snapshot=${item.id}" data-link>
        <span><strong>#${item.id} · ${esc(formatDate(item.fetched_at, true))}</strong><small>${item.entry_count} 条 · ${item.is_current ? "当前快照" : "历史快照"}</small></span>
        ${icon("arrowRight")}
      </a>`).join("")}
    </div>` : `<p class="muted small">还没有快照。</p>`}
    ${data.current?.is_historical ? `<a class="btn btn--ghost btn--sm w-100 mt-12" href="/leaderboard?source=${encodeURIComponent(data.source_id)}" data-link>回到当前快照</a>` : ""}
    <a class="btn btn--quiet btn--sm w-100 mt-8" href="/admin" target="_blank">管理员同步 / 回滚</a>
  </aside>`;
}

function leaderboardRow(entry, index, sourceId) {
  const m = entry.metrics || {};
  return `<tr data-lb-row="${index}">
    <td><span class="rank-pill ${entry.rank <= 3 ? "rank-pill--top" : ""}">${entry.rank}</span></td>
    <td><div class="lb-model"><button class="lb-model__button" type="button" data-lb-entry="${index}">${esc(entry.model_name)}</button><small>${esc(entry.summary || "")}</small></div></td>
    <td>${text(entry.developer, "来源未提供")}</td>
    <td><strong class="lb-score">${text(entry.score)}</strong></td>
    <td>${changeBadge(entry)}</td>
    <td class="lb-metrics"><span>${text(m.cost_per_task, "—")} <small>成本</small></span><span>${text(m.time_per_task_minutes, "—")} <small>分钟</small></span><span>${text(m.context_window, "—")} <small>上下文</small></span></td>
    <td><button class="btn btn--quiet btn--sm" type="button" data-lb-entry="${index}">详情</button></td>
  </tr>`;
}

function githubHotPanel(gh) {
  const items = (gh && gh.items) || [];
  if (!items.length) return "";
  return `<section class="glass section-card github-hot">
    <div class="section-head compact">
      <div><p class="eyebrow">GITHUB STARS · REFERENCE</p><h2>GitHub 开源热度参考</h2></div>
      <span class="small muted">快照 ${esc(gh.date || "")}</span>
    </div>
    <p class="small muted github-hot__note">按各厂商官方代表仓库的 Star 数排序，仅作开源社区热度参考，不是模型能力评测，也不参与上方的第三方评测排名。</p>
    <div class="table-scroll">
      <table class="compare-table leaderboard-table github-hot__table">
        <thead><tr><th>#</th><th>模型</th><th>官方仓库</th><th>Star</th></tr></thead>
        <tbody>${items.map((it, i) => `<tr>
          <td>${i + 1}</td>
          <td><a class="btn-link" href="/models/${esc(it.id)}" data-link>${esc(it.name)}</a></td>
          <td><a class="btn-link" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">${esc(it.repo)}</a>${it.note ? `<br><span class="small muted">${esc(it.note)}</span>` : ""}</td>
          <td><strong>★ ${esc(fmtNumber(it.stars))}</strong></td>
        </tr>`).join("")}</tbody>
      </table>
    </div>
    <p class="small muted mt-12">${esc(gh.note || "")}</p>
  </section>`;
}

export async function leaderboardView() {
  const query = parseQuery();
  const source = query.source || "aa";
  const snapshot = query.snapshot && /^\d+$/.test(query.snapshot) ? `&snapshot=${query.snapshot}` : "";
  let data;
  try {
    data = await api.get(`/api/leaderboard?source=${encodeURIComponent(source)}${snapshot}`);
  } catch (error) {
    return `<div class="container page-shell leaderboard-page">
      <section class="page-head"><span class="eyebrow">GLOBAL TOP 50 · INDEPENDENT RANKINGS</span><h1>全球模型榜</h1><p>国外与国内模型同台展示的独立榜单。只引用外部来源的公开指标，不把排名折算成免费福利，也不合并不同榜单。</p></section>
      <div class="glass panel error-panel" role="alert"><span class="eyebrow">榜单未加载</span><h2>暂时无法展示这份榜单</h2><p class="muted">${esc(error.message || "请求失败")}</p><a class="btn btn--primary mt-16" href="/leaderboard?source=aa" data-link>查看 Artificial Analysis 榜单</a></div>
    </div>`;
  }
  leaderboardCache = data;
  const cur = data.current;
  const sources = data.sources || [];
  const [statusLabel, statusClass] = leaderboardStatus(data.status);
  const warnings = [];
  if (data.status === "stale") warnings.push(data.message || "当前快照已过期，请管理员重新同步。");
  if (data.status === "pending") warnings.push(data.message || "尚未同步，请管理员手动同步，或等待每日自动同步。");
  if (data.status === "unavailable") warnings.push(data.message || "该来源尚未配置解析适配器。");
  if (cur?.is_historical) warnings.push(cur.history_note || "当前正在查看历史快照。");
  return `<div class="container page-shell leaderboard-page">
    <section class="page-head leaderboard-head">
      <span class="eyebrow">GLOBAL TOP 50 · INDEPENDENT RANKINGS</span>
      <h1>全球模型榜</h1>
      <p>独立展示全球模型第三方评测前 50 名。这里不是“国产模型”榜，也不影响首页的国产模型与免费福利统计；AA 与 LMArena 分开呈现，允许各自缺失，绝不用一份榜单补另一份。</p>
      <div class="leaderboard-source-tabs" role="tablist" aria-label="榜单来源">
        ${sources.map((item) => `<a role="tab" aria-selected="${item.id === data.source_id}" class="source-tab ${item.id === data.source_id ? "is-active" : ""}" href="/leaderboard?source=${encodeURIComponent(item.id)}" data-link>${esc(item.name)}${item.enabled ? "" : " <small>可选 · 未配置</small>"}</a>`).join("")}
      </div>
    </section>
    ${leaderboardMeta(data)}
    ${warnings.length ? `<div class="leaderboard-warning ${data.status === "stale" ? "is-warn" : ""}" role="status">${icon("info")}<span>${esc(warnings.join(" "))}</span></div>` : ""}
    <div class="leaderboard-layout">
      <div class="leaderboard-main">
        ${cur ? `<div class="glass section-card leaderboard-card">
          <div class="section-head compact">
            <div><p class="eyebrow">TOP 50 · ${esc(data.source_name)}</p><h2>${cur.is_historical ? `历史快照 #${cur.snapshot_id}` : "当前快照"} <span class="chip ${statusClass}">${statusLabel}</span></h2></div>
            <span class="small muted">前 ${cur.entry_count || cur.entries?.length || 0} 名</span>
          </div>
          <div class="table-scroll">
            <table class="compare-table leaderboard-table">
              <thead><tr><th>排名</th><th>模型 / 简介</th><th>厂商</th><th>指标</th><th>排名变化</th><th>成本 / 耗时 / 上下文</th><th></th></tr></thead>
              <tbody>${(cur.entries || []).map((entry, index) => leaderboardRow(entry, index, data.source_id)).join("")}</tbody>
            </table>
          </div>
          <p class="small muted mt-12">${esc(data.disclaimer || "")}</p>
        </div>` : `<div class="glass panel leaderboard-empty">
          <span class="eyebrow">NO SNAPSHOT YET</span>
          <h2>${data.status === "unavailable" ? "这份榜单尚未接入" : "尚未同步榜单数据"}</h2>
          <p class="muted">${esc(data.message || "该来源尚无可用快照。")}</p>
          ${sources.some((item) => item.id !== data.source_id) ? `<a class="btn btn--ghost mt-12" href="/leaderboard?source=${encodeURIComponent(sources.find((item) => item.id !== data.source_id)?.id || "aa")}" data-link>查看其他来源</a>` : ""}
        </div>`}
      </div>
      ${cur ? historyPanel(data) : (data.history?.length ? historyPanel(data) : "")}
    </div>
    ${githubHotPanel(data.github)}
    <p class="notice mt-18"><strong>数据边界：</strong>榜单分数、排名及变化均来自外部来源公开页面，本站只做结构化展示，不代表模型在免费额度、中文任务或安全性上的表现。来源未提供的国家/地区与官方链接，跳转来源页查看，本站不补造字段。</p>
  </div>`;
}

function openLeaderboardEntry(index, origin = null) {
  const data = leaderboardCache;
  const entry = data?.current?.entries?.[index];
  if (!entry) return;
  const m = entry.metrics || {};
  const sourceLink = safeUrl(entry.source_url);
  openModal(`<div class="modal__head"><div><p class="eyebrow">LEADERBOARD RECORD #${entry.rank}</p><h3>${esc(entry.model_name)}</h3></div><button class="icon-btn" type="button" data-modal-close aria-label="关闭">${icon("close")}</button></div>
    <div class="modal__body">
      <p>${esc(entry.summary || "来源未提供模型简介。")}</p>
      <dl class="detail-grid modal-detail-grid">
        <div><dt>厂商</dt><dd>${text(entry.developer, "来源未提供")}</dd></div>
        <div><dt>国家 / 地区</dt><dd>公开结构化来源未提供</dd></div>
        <div><dt>指标</dt><dd>${text(entry.score)} · ${text(entry.score_unit, "未注明单位")}</dd></div>
        <div><dt>排名变化</dt><dd>${text(entry.change_label_text, "首次同步")}</dd></div>
        <div><dt>单任务成本</dt><dd>${text(m.cost_per_task, "来源未提供")}</dd></div>
        <div><dt>单任务耗时</dt><dd>${text(m.time_per_task_minutes, "来源未提供")} 分钟</dd></div>
        <div><dt>上下文</dt><dd>${text(m.context_window, "来源未提供")}</dd></div>
        <div><dt>快照编号</dt><dd>#${data.current.snapshot_id}</dd></div>
      </dl>
      <div class="modal-source-box">
        <p class="small muted">官方链接：当前解析来源未提供可核验的模型官方链接，请从来源页面进一步查看。</p>
        ${sourceLink ? `<a class="btn btn--ghost btn--sm" href="${esc(sourceLink)}" target="_blank" rel="noopener noreferrer">${icon("external")}打开 ${esc(data.source_name)} 来源页</a>` : ""}
      </div>
    </div>
    <div class="modal__foot"><button class="btn btn--quiet" type="button" data-modal-close>关闭</button></div>`, { wide: true, origin });
}

export function bindLeaderboardView(root = document) {
  root.querySelectorAll("[data-lb-entry]").forEach((button) => {
    button.addEventListener("click", () => openLeaderboardEntry(Number(button.dataset.lbEntry), button));
  });
}
