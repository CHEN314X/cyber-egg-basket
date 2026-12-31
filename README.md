# 赛博鸡蛋篮子 · Cyber Egg Basket

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE) [![Frontend](https://img.shields.io/badge/Frontend-Vanilla%20JS-blue.svg)](#技术栈) [![Backend](https://img.shields.io/badge/Backend-FastAPI-009688.svg)](https://fastapi.tiangolo.com/)

一份只收**国产大模型 / 国内平台免费额度**的福利地图。先看证据等级、硬条件与有效期，再决定要不要把这一枚“鸡蛋”放进篮子。

> 本站是免费福利信息整理与核验状态展示工具，**不提供 API 中转、代充、代注册、账号代管、额度交易或真实 API 调用**。页面中的额度、截止时间、领取条件与风险说明均以官方实时页面为准；“有效 / 待核验 / 已失效”和 A/B/C 证据等级是本站的信息管理标记，不是对平台安全性、稳定性或合法性的保证。

## 当前功能

- **首页**：真实统计、推荐模型与福利、近期活动、最近变化、多条车道入口。
- **模型库与模型详情**：11 个国产模型、关联平台与福利篮子；模型详情页内嵌该模型的档案摘要与证据来源。
- **免费福利 / 福利详情**：状态、资源类型、免费类型、模型、平台、证据等级、免绑卡、免实名、关键词和排序筛选；详情展示额度、门槛、步骤、证据、质量分与变化记录。
- **免费 API / 免费体验车道**：固定只看 `free_api` 或 `free_trial`，不会混入其他资源类型；详情页为免费 API 提供通用 `curl` 上手模板。
- **攻略中心 `/guides`**：按模型分组展示已核验有效福利的领取步骤与证据等级。
- **模型档案 `/profiles`**：面向国产主力模型的可溯源档案，固定维度展示基础规格、训练与后训练、能力与限制、版本差异、评估表现、价格、亮点与短处；10 个公开档案已更新到 2026-12-17 官方最新版本，讯飞星火只保留待核验档案。公开接口只返回已发布内容。
- **模型对比 `/model-compare`**：2–6 个模型同维度对照、差异高亮、本机记忆选择；和“福利对比 `/compare`”是两套不同工具。
- **全球模型榜 `/leaderboard`**：Artificial Analysis Top 50 独立快照、历史快照切换、排名变化、来源与状态；LMArena 作为独立可选来源，未配置时明确显示“未配置”，不补数据。该榜不混入国产模型 / 福利统计。
- **活动日历 `/calendar`**：全部、今日可领取、本周结束、即将开始、临近截止、已结束，前端按真实活动日期筛选。
- **额度雷达 `/radar`**：有效、14 天内到期、待核验、最近变化统计，以及临期、新上线、变化与活动视图。
- **额度钱包 `/wallet`**：本机记录已领取额度、到期日与管理、价值估算器（自填参考单价）。
- **福利对比 `/compare`**：最多 4 条，跨模型比较额度、有效期、证据、硬条件、难度与风险。
- **我的蛋篮 `/checklist`**：本机领取清单、按资源类型分组、分步勾选、备注、标记领取、收藏、额度记录与 JSON 备份/恢复。
- **更新现场 `/changes`**、**提交线索 `/submit` 与状态查询**、玩法介绍、关于本站、隐私与免责声明。
- **管理台 `/admin`**：令牌登录、数据统计、待审队列、导入预览与提交、核验发布/驳回、来源与变化记录；另含模型档案“草稿 / 待审核 / 通过（已发布）/ 驳回”全流程管理，以及全球榜单的同步、预览、历史快照与回滚。
- **界面与主题（Liquid Glass 2026）**：四套玻璃配色为「晨雾珠光」（浅色）、「深空星云」（深色）、「深海极光」（深色）、「冰川晴空」（浅色），以低饱和薄荷、冰蓝与少量暖金点缀。主题弹层顶部提供「浅色 / 深色 / 系统」三段外观控制：默认跟随系统并实时响应系统明暗，用户选择保存在 `localStorage`。桌面玻璃 Dock（10 个图标入口、悬停浮起名称提示、下滑自动隐藏、上滑恢复）与移动端 5 项 Dock、环境光（随主题 / 香槟暖光 / 冰川冷光 / 极光柔光 / 星云微光）、“减少动效”开关、滚动揭示、指针光泽、SF Pro + HarmonyOS Sans 字体栈、8pt 间距、48px 热区、1.3°–2.6° 透视倾斜与 ≤3.6° 模型卡 3D 倾斜均保留，并统一为同一套深浅液态玻璃材质；对 `prefers-reduced-motion`、`prefers-reduced-transparency`、`prefers-contrast`、`forced-colors` 及不支持 `backdrop-filter` 的浏览器提供降级。可复制的长短提示词见 [AI提示词-液态玻璃UI](docs/AI提示词-液态玻璃UI.md)。

项目早期开源生态调研见本仓库报告：[开源项目研究报告](docs/开源项目研究报告.md)。研究范围、未取得的 Tkkdy 仓库（404）与研究时间边界已写进报告正文。

## 液态玻璃 2026

2026-12-24 完成 Liquid Glass 视效升级。以独立样式层叠加在现有页面上，保留原页面路由、数据与业务逻辑，无新增框架或外部依赖。

- `frontend/assets/css/liquid-2026.css`（新增）：最后一次加载的 `--lg-*` 材质系统，为浅色与深色分别调校背景、玻璃、文字、阴影与强调色。覆盖悬浮玻璃导航胶囊、Hero 主视觉与玻璃球体、统计条、入口卡与内容卡、模型卡 / 福利行、工具栏与筛选条、表单、表格、弹窗、底部 Dock 和页脚；包含亮暗两套液态高光、环境光晕、边缘描边、多层阴影、点击反馈与响应式修正。`home-split` 两栏顶部对齐，避免被拉伸的玻璃面板留下大片空白。
- `frontend/assets/js/liquid.js`：主题弹层顶部新增「浅色 / 深色 / 系统」三段外观控制与无障碍单选语义；默认外观为系统，监听系统配色实时切换；主题切换时短暂启用柔和的颜色与材质过渡，尊重减少动效；四套配色、环境光与“减少动效”设置继续兼容。主题弹层按头部底边定位，桌面宽 306px，小屏自适应不留出视口。
- `frontend/index.html`：接入 `liquid-2026.css` 与页面头部结构补充；首屏前内联脚本先确定主题、外观与环境光属性，避免刷新时闪屏。
- `frontend/assets/js/views.js`：模型库移动端结果计数 `.result-meta` 整句包入内联 `<span>`，避免 flex 布局把句子断开。
- `scripts/cyber_v15_liquid_acceptance.py`（新增）：外观三态、跟随系统、持久化、四套配色、环境光、减少动效、弹层键盘关闭、搜索、移动端 Dock / 弹层与无横向溢出的 49 项浏览器验收。

| 浅色 · 晨雾珠光 | 深色 · 深空星云 |
| --- | --- |
| ![晨雾珠光桌面首页](docs/screenshots/cyber-v15-liquid-desktop-silver.png) | ![深空星云桌面首页](docs/screenshots/cyber-v15-liquid-desktop-obsidian.png) |
| 浅色 · 冰川晴空 | 深色 · 深海极光 |
| ![冰川晴空桌面首页](docs/screenshots/cyber-v15-liquid-desktop-ice.png) | ![深海极光桌面首页](docs/screenshots/cyber-v15-liquid-desktop-ink.png) |
| 移动端 · 晨雾珠光 | 移动端 · 深空星云 |
| ![晨雾珠光移动端首页](docs/screenshots/cyber-v15-liquid-mobile-silver.png) | ![深空星云移动端首页](docs/screenshots/cyber-v15-liquid-mobile-obsidian.png) |

主题与外观弹层：[晨雾珠光 · 主题与外观弹层](docs/screenshots/cyber-v15-liquid-appearance-popover.png)。以上截图在 1440×1000 桌面与 390×844 移动视口采集（移动端为 2× 像素密度）。

## 纯折射液态玻璃与 11 角色台词互动（2026-12-25 / 12-26 更新）

在 12 月 24 日 Liquid Glass 2026 与 11 角色立绘素材的基础上完成两项升级，不改动任何业务数据、路由与福利链接：

- **纯折射液态玻璃（零 `blur`）**：新增 `frontend/assets/css/liquid-clear.css`，在 `index.html`（`liquid-2026.css` 之后）与 `admin.html`（`liquid.css` 之后）最后加载。所有 `backdrop-filter` 仅使用 SVG 位移折射滤镜（`#lc-refract` / `#lc-refract-soft` / `#lc-refract-float`）配合饱和度与亮度调整，**不含任何 `blur()` 毛玻璃模糊**；`app.css`、`liquid.css`、`characters.css`、`liquid-2026.css` 中的模糊声明与旧降级块已同步清理。通过调低 `--lg-*` 材质令牌透明度保留四套配色，配合斜角边缘高光、折光环 `.lq-rim` 与缓慢流动的环境折光带；对 `prefers-reduced-transparency`、`forced-colors` 等提供高可读性降级。
- **11 角色热梗台词轻互动**：`frontend/assets/js/characters/config.js` 维护 11 人专属词池 `CHARACTERS` 与 MiMo 专属彩蛋 `MIMO_EGG`；`frontend/assets/js/characters/interactions.js` 提供轻量互动引擎。支持详情页进入欢迎词、卡片入视口错峰欢迎词、悬停台词（仅精确指针）、点击随机台词（卡片立绘与大头照可点且不触发跳转）、防重复与冷却、自动消失；仅 MiMo 点击有 20% 概率依次连播「Are you OK？」→「Hello！」→「Thank you！」→「Thank you very much！」。文心一言采用温和脉冲反馈，词库全站不出现「月球背面」。
- 详细维护约定见 `HANDOFF.md` 末尾章节；效果截图见 `docs/screenshots/char-talk-*.png`。

## 技术栈

- 后端：Python 3.12、FastAPI、Pydantic v2、SQLite（标准库 `sqlite3`）。
- 前端：原生 HTML / CSS / JavaScript（ES Modules），无构建步骤、无前端框架；由 FastAPI 统一托管。
- 测试：pytest；浏览器验收使用 Playwright + 本机 Chrome。
- 榜单同步只读取 Artificial Analysis 公开嵌入页面的 Top 50 表格（Python 标准库 `urllib` + 轻量 HTML 解析），不依赖额外爬虫包；解析失败时保留上一份完整快照并记录失败原因。
- 运行时不调用任何大模型 API。所有筛选、状态判定、导入去重、质量分与证据等级边界均由程序控制；界面文案、种子数据整理和开发文档由 AI 辅助生成，详见 [AI_USAGE.md](AI_USAGE.md)。

## 快速开始

在项目根目录 `cyber-egg-basket` 下执行（Windows PowerShell 示例）：

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# 可选：复制后修改管理台令牌
Copy-Item .env.example .env

$env:EGG_ADMIN_TOKEN = "egg-admin-local-2026"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8013
```

打开 <http://127.0.0.1:8013>，管理台在 <http://127.0.0.1:8013/admin>。

注意：

- 项目启动目录应为仓库根目录；`.env` 位于仓库根目录，相对 `EGG_DB_PATH=data/egg_basket.sqlite3` 也按该目录解析。
- `.env` 是可选文件，应用会以不引入额外依赖的方式读取（系统环境变量优先）。不创建 `.env` 时使用默认数据库 `data/egg_basket.sqlite3` 与默认开发令牌 `egg-admin-demo`。
- **部署前必须设置强随机 `EGG_ADMIN_TOKEN`**，并把 `EGG_DOCS_ENABLED` 设为 `false`（如不需要在线 Swagger）。
- 首次启动若数据库不存在，会自动建表并写入初始种子。初始种子为 34 条福利（20 条有效、13 条待核验、1 条已失效）、11 个模型、32 个平台，以及 10 份已发布的模型档案与 1 份待核验的讯飞星火档案；全球榜初始状态为“尚未同步”，联网时后台检查或手动执行同步脚本后才会出现快照。当地数据库可能已有管理员导入的额外条目或新的核验状态。
- 想恢复干净的演示数据：停止服务，备份并移除 `EGG_DB_PATH` 指向的 SQLite 文件，再启动。

Linux / macOS 等价命令：

```bash
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
export EGG_ADMIN_TOKEN="egg-admin-local-2026"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8013
```

## 环境变量

| 名称 | 默认值 | 说明 |
| --- | --- | --- |
| `EGG_DB_PATH` | `data/egg_basket.sqlite3` | SQLite 数据库文件路径。 |
| `EGG_ADMIN_TOKEN` | `egg-admin-demo`（仅本地开发兜底） | 管理台 `X-Admin-Token` 与登录令牌。部署必须替换。 |
| `EGG_DOCS_ENABLED` | `true` | 是否开放 `/docs`、`/redoc`、`/openapi.json`。 |
| `EGG_LEADERBOARD_AUTO_SYNC` | `1` | 是否启用进程内榜单自动同步；本地测试或纯离线演示建议设为 `0`。 |
| `EGG_LEADERBOARD_SYNC_INTERVAL` | `3600` | 自动同步检查间隔（秒），最小 300。 |

模板见 [.env.example](.env.example)。任何密钥、令牌都不应提交到版本库；前端不包含管理令牌。

## 数据与证据规则

- `app/seed.py` 负责初始模型、平台、福利与活动种子；`app/database.py` 管理 SQLite 表结构与迁移。
- `data/source_excel.json` 是用户提供的 Excel 汇总表的 JSON 导出；`data/egg_basket.sqlite3` 是运行数据库（不纳入版本管理）。
- 状态边界由程序决定：公开有效列表默认只取 `active`；`pending`（待核验线索）与 `expired`（已失效）分开；活动截止后过期项不会混入有效福利。
- A / B / C 是内部证据等级：A 为官方页面或官方文档，B 为官方入口线索 / 部分核验，C 为社区线索 / 待核验。管理台核验接口要求 A/B 级及有效 http(s) 证据，不允许用 C 级直接发布。
- 导入支持 JSON、YAML（需要 PyYAML）、Markdown 与批量文本的预览、字段别名、平台 + 标题 / 链接去重、质量分和批次记录；仅审核通过的条目进入待核验（C 级 `pending`），不会直接变成有效福利。
- 详情页的“数据质量分”只反映来源、额度完整度、时效、步骤、API 证据与平台透明度的完整程度，不是安全或服务排名。
- 活动、截止日期与额度规则会变化；所有内容都应回到官方页面复核。情报失效、平台调整或无法确认时，应更新状态并保留变化记录。

### 模型档案口径

- 10 个公开档案（DeepSeek-V4.1-Flash / V4-Pro、Qwen4-Max / Qwen4-35B-A3B、Kimi K3.1 Pro、GLM-5.4、Doubao-Seed-2.1-Pro、MiniMax-M4、Tencent Hy4、ERNIE 5.5 Flash Preview、MiMo-V2.6-Pro / Flash、Step 5）以 2026-12-17 可访问的官方发布页、技术报告、官方模型库或官方仓库为准；具体版本、训练数据规模、后训练方法、许可证和引用链接逐项列在档案内。
- 事实与观点分开：发布方可核实的技术/训练/基准/价格进入“可溯源报道事实”，使用判断与限制进入“我们的评估”，并标注生成日期。官方未披露、未公开或无法确认的字段一律写“官方未披露 / 无法确认”，不根据参数量、价格或知名度反推。
- 典型版本与最新版本分开记录；仅在评估或价格字段中写“典型版本 …；最新版 …”，不把旧版本成绩说成当前版本成绩，也不默认最新版在每一维都更强。
- 档案独立于福利数据：模型档案的审核、发布或待核验状态不改变福利的“有效 / 待核验 / 已失效”统计；反之亦然。
- 模型库卡片图标来自各厂商官方应用商店 / 官网，仅用于识别，版权归各厂商所有；MiMo 无独立应用图标，使用官方文字标识。

### 全球模型榜口径

- 默认来源是 Artificial Analysis 的公开嵌入榜单页 `https://artificialanalysis.ai/embed/llm-leaderboard`，只取该页面当前表头下的前 50 名及其数值列；这是第三方页面快照，不是官方 API。
- 来源页面未展示更新日期时，界面显示“来源未标注更新日期”；抓取时间单独记录为“本次抓取时间”。页面名次变化通过与上一份完整快照比较生成，“首次进入榜单”和“无变化”分开显示。
- AA 与 LMArena 是独立来源：LMArena 当前未启用抓取（页面访问被 Cloudflare 阻断），界面明确显示“未配置”，绝不用 AA 数据补 LMArena 的榜位。任何榜单都不计入首页“国产模型 / 有效福利”统计。
- 同步校验要求至少 50 条有效名次、连续名次、非空模型名；抓取、解析或写入失败时保留上一份完整快照，记录失败与 `stale` 状态，不写入半份快照。历史快照可查看但不能改动；管理员回滚只会恢复为目标已存在快照，不会生成伪造数据。
- 榜单数据是第三方信息整理，不代表本站对模型性能的保证；AA Intelligence Index 等指标的口径、适用条件与更新节奏以来源页为准。

更完整的研究边界与四仓库对比见 [docs/开源项目研究报告.md](docs/开源项目研究报告.md)。

## 本地工具与隐私

以下工具完全在浏览器本机运行，保存在 `localStorage`，不登录、不上传、不跨设备同步：

- 收藏、福利对比（最多 4 条）、模型对比（2–6 个）、领取清单（步骤、备注、领取状态）、额度钱包与价值估算。
- `/checklist` 提供 JSON 导出 / 导入 / 清空；导出不含密码或 API Key。
- `/wallet` 的到期提醒是页面内提示，不会发邮件、短信或系统通知。
- 前端只是展示与本地工具层：真正修改公开数据必须经过管理台令牌与后端校验。

## 测试与验收

后端测试（每个测试使用独立临时 SQLite，不会改本地库）：

```powershell
pytest -q
```

（测试会自动关闭后台榜单同步，避免联网影响用例；模型档案/榜单专项为 `tests/test_profiles_leaderboard.py`。）

浏览器端到端验收（需要本机 Chrome 与 Playwright；先按上文启动 8013 服务）：

```powershell
pip install -r requirements-dev.txt
$env:EGG_ADMIN_TOKEN = "egg-admin-local-2026"   # 与启动服务时一致
python scripts/cyber_ui_acceptance.py            # 基础全站流程（会向目标库创建测试提交/核验记录）
python scripts/cyber_v12_acceptance.py           # 新车道验收 60 项（只改当前浏览器 localStorage）
python scripts/cyber_v13_acceptance.py           # 模型档案 / 对比 / 榜单 / 液态 UI / 管理台冒烟
python scripts/cyber_v15_liquid_acceptance.py    # Liquid Glass 2026：外观三态 / 持久化 / 响应式与交互 49 项
```

榜单离线同步（不联网，直接用仓库内已保存的 AA 页面快照；需要 `EGG_DB_PATH` 指向要写入的数据库）：

```powershell
$env:EGG_DB_PATH = "data/egg_basket.sqlite3"
python scripts/sync_leaderboards.py --source aa --html .research/aa_embed_full.html
```

当前记录：`pytest` 17 项通过（含 4 项模型档案/榜单测试）；基础浏览器验收 37 项通过（37/37，0 console error、0 page error）；v1.2 车道验收 60 项通过、0 JS 错误、0 页面异常（桌面 1440px 与移动 390px）；v1.3 验收 41 项通过（41/41，0 console error、0 page error；目标库需已有榜单快照，否则榜单数据项会明确标为 skipped，也可设置 `CYBER_REQUIRE_LEADERBOARD=1` 要求必须同步）。`cyber_ui_acceptance.py` 默认向服务所用数据库写入测试记录，演示前建议使用备份或独立数据库。2026-12-17 更新模型档案与图标后，已在独立临时库复跑：pytest 17 passed、基础 37/37、v1.2 60/60、v1.3 41/41。

2026-12-24 Liquid Glass 2026 专项验收：`scripts/cyber_v15_liquid_acceptance.py` **49/49 通过**（0 console error、0 page error；1440×1000 桌面与 390×844 移动视口；覆盖外观三态 / 跟随系统 / 持久化 / 四套配色 / 环境光 / 减少动效 / 键盘关闭弹层 / 搜索 / 移动端 Dock / 无横向溢出 / 两栏玻璃面板高度贴合）。同日复跑 `pytest -q`：**17 passed**；本次未改后端接口与数据库。

额外说明：

- 2026-12-17 的验收在 1440×1000 桌面与 390×844 移动视口进行；截图保存在 `docs/screenshots/`。
- 液态 UI 四主题与新页面截图以 `cyber-v13-*.png` 保存在 `docs/screenshots/`。
- 2026-12-24 Liquid Glass 2026 的四套配色、移动端与主题弹层截图以 `cyber-v15-liquid-*.png` 保存在 `docs/screenshots/`。
- 浏览器脚本使用 `channel="chrome"` 启动本机 Chrome，不额外下载 Playwright 自带 Chromium。
- 若 Windows 默认 `%TEMP%` 不可写导致 v1.3 报 Playwright `EPERM ... mkdtemp`，可先把 `TMP`/`TEMP` 指向项目内 `.tmp\pytemp` 再运行。
- 在新环境安装依赖、启动与运行测试后即可复现；研究子代理未联网，研究报告基于 `.research` 中的本地快照，未重新运行第三方脚本。

## 目录结构

```
cyber-egg-basket/
├─ app/
│  ├─ config.py        # 环境变量、.env 读取、路径
│  ├─ database.py      # SQLite 连接、表结构、迁移
│  ├─ seed.py          # 初始数据（可重建）
│  ├─ importer.py      # 解析、去重、预览与提交导入
│  ├─ scoring.py       # 数据质量分
│  ├─ services.py      # 查询、状态边界、详情字段
│  ├─ profile_data.py  # 11 个模型的种子档案（10 份公开 + 星火待核验）
│  ├─ profiles.py      # 档案校验、浏览、对比、审核与发布
│  ├─ leaderboard.py   # AA 页面解析、同步、历史、回滚与后台线程
│  └─ main.py          # FastAPI 路由、管理接口、静态与 SPA 托管
├─ frontend/
│  ├─ index.html
│  ├─ admin.html
│  └─ assets/{css,js}/ # 含 profiles.js、liquid.js、liquid.css、liquid-2026.css
├─ data/               # 源 Excel 导出 JSON；运行数据库不入库
├─ examples/           # 导入示例（当前为空，可按管理台导入要求补充）
├─ scripts/            # 导出、榜单同步与浏览器验收脚本
├─ tests/              # pytest
├─ docs/               # 研究报告与验收截图
├─ requirements.txt    # 运行与后端测试依赖
├─ requirements-dev.txt# 追加 Playwright
├─ .env.example
├─ AI_COLLABORATION.md # 真实的人机协作记录与模板
└─ AI_USAGE.md         # AI 生成范围与程序控制边界
```

## 已知边界与后续建议

- 当前不提供用户注册、多人协作、云同步或额度交易。
- 本项目的自动同步只针对**全球模型榜页面快照**；福利/额度数据没有自动定时抓取或自动复核任务，仍以人工核验与管理台发布为准。研究报告中的“只读适配器、下一次复核日、证据快照、追踪参数治理”等均明确标为建议 / 未实现。
- Artificial Analysis 是第三方页面 HTML 解析，上游改版会导致同步失败；此时旧快照保留并显示过期/失败，不会补造数据。LMArena 抓取当前未启用（页面有 Cloudflare 403），不能视为已接入。
- 模型档案的“许可证 / 版本 / 训练规模”来自公开材料，不构成法律意见；GitHub 仓库页展示的许可证只覆盖仓库内容，不能自动等同于模型权重许可。讯飞星火档案已在 2026-12-17 更新 Spark X2.6 官方资料，但仍为待核验，公开页面不返回该档案。
- `/free-api` 详情只给出通用 `curl` 占位模板，不包含真实 Key，也不调用模型；不同平台协议以官方文档为准。
- 管理台导入的 YAML 需要安装 PyYAML；Markdown 导入按表格/标题规则解析，复杂 HTML 表格可能需要在导入前整理。
- 页面“有效 / 待核验 / 已过期”基于本地基准日期与录入数据；真实平台状态可能已变化，使用前必须再核对官方页面。**不要仅凭本站内容向陌生渠道提供密码、验证码、实名信息或 API Key。**
- 2026-12-17 版已补齐免费 API、免费体验、攻略中心、活动日历、额度雷达、额度钱包、福利对比、本地价值计算与清单备注；端到端验收记录见 `docs/screenshots/cyber-v12-*.png`。

## 相关文档

- [开源项目研究报告](docs/开源项目研究报告.md)
- [AI 提示词：液态玻璃 UI（长 / 短两款）](docs/AI提示词-液态玻璃UI.md)
- [AI 协作记录](AI_COLLABORATION.md)
- [AI 使用说明](AI_USAGE.md)
- [任务交接说明](HANDOFF.md)
- [任务交接提示词（长 / 短两款）](HANDOFF_PROMPT.md)
- 运行站点后访问 `/privacy`（隐私与免责声明页）。

## 开源协议与素材版权

- **代码与程序逻辑**：基于 [MIT License](LICENSE) 开源，可自由使用、修改与二次分发（需保留版权声明）。
- **角色立绘、大头照与厂商商标**：不随代码 MIT 授权商用。详细边界见 [ASSETS_NOTICE.md](ASSETS_NOTICE.md)。各 AI 厂商名称与商标权利归原权利人所有，本站为独立的非官方信息整理与创意展示项目。
