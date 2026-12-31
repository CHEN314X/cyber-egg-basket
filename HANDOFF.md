# 《赛博鸡蛋篮子》任务交接说明

> 交接时间：2026-12-17（Asia/Shanghai）  
> 项目状态：**开发与自动化验收已完成**；待人工内容抽查、干净演示库确认、上线 / 比赛材料等收尾事项。  
> 配套提示词：[HANDOFF_PROMPT.md](HANDOFF_PROMPT.md)  
> 接手复核：2026-12-17 21:49–21:52（实测 pytest 17 passed、基础 37/37、v1.2 60/60、v1.3 41/41；详见第 7.1 节）

## 0. 一句话结论

项目代码、数据、文档、测试和四主题液态玻璃 UI 已交付；接手者不需要从零重做。请先读本文件，再按第 8 节的优先级继续。**不要把本文件当成“所有内容已人工核实”的证明**：AI 生成的数据、评估与来源仍需人工抽查。

## 1. 交付物在哪里

- 项目根目录：`cyber-egg-basket`
- 项目说明：[README.md](README.md)
- 本交接说明：[HANDOFF.md](HANDOFF.md)
- 可复制交接提示词：[HANDOFF_PROMPT.md](HANDOFF_PROMPT.md)
- 液态玻璃 UI 长短提示词：[docs/AI提示词-液态玻璃UI.md](docs/AI提示词-液态玻璃UI.md)
- 开源项目研究报告：[docs/开源项目研究报告.md](docs/开源项目研究报告.md)
- AI 使用范围说明：[AI_USAGE.md](AI_USAGE.md)
- AI 协作记录与人工作业清单：[AI_COLLABORATION.md](AI_COLLABORATION.md)
- 浏览器截图（31 张）：`docs/screenshots/`
- 交接压缩包：`cyber-egg-basket-handoff-20261217.zip`

压缩包包含源码、测试、脚本、文档、截图、`.research` 研究快照和 `data/source_excel.json`；**不包含** `.shots`、`.tmp`、`.pytest_cache`、`pytest-of-陈`、`data/*.sqlite3`、`__pycache__` 等临时或可重建文件。干净数据库应由应用首次启动自动生成。

## 2. 交接时的运行状态

- 交接复核时 8013 演示服务**未运行**；2026-12-17 接手复核曾用临时库启动一次，复核结束后已停止。如需演示，按第 10 节重新启动。
- 2026-12-17 21:58 曾用干净库 `data\demo_clean.sqlite3` 在本地演示；22:07 起已切换为下面的公网演示配置。
- 2026-12-17 22:07 起，公网演示服务使用独立库 `data\public\egg_basket.sqlite3`（34 条福利、0 条投稿、AA 快照 50 条），监听 `127.0.0.1:8013`，通过 localtunnel（loca.lt）临时隧道暴露。
- 当前公网地址：<https://happy-mugs-watch.loca.lt>（临时地址，隧道重连会变化；停止隧道即关闭公网访问）。
- 公网管理令牌已改为强随机值，保存在项目外 `workspace\.secrets\cyber-egg-admin-token.txt`；不要在聊天、截图、仓库或前端传播。
- 公网配置：`EGG_DOCS_ENABLED=false`（`/docs`、`/redoc`、`/openapi.json` 均 404）、`EGG_LEADERBOARD_AUTO_SYNC=0`；管理接口无令牌 401、有令牌 200；启动前已备份为 `data\public\egg_basket_backup_20261217_220736.sqlite3` 与 `data\public\egg_basket_backup_before_profiles_20261217_222657.sqlite3`。
- 本地开发令牌仍是 `egg-admin-local-2026`，**仅限本地**；公网演示已改用上面的强随机令牌。
- 此前 8013 服务使用的数据库是 `.shots\cyber_ui_final.sqlite3`；实测含 46 条福利（种子为 34）、7 条投稿、12 个导入批次、24 条管理日志，**不能直接当正式演示库**。接手复核没有使用该库。
- 接手复核使用的临时库：`.tmp\handoff_verify.sqlite3`（初始为 34 条种子福利 + 离线 AA 快照 50 条；跑完基础验收后为 36 条福利 / 1 条投稿）。它只用于复跑验收，复核后已清理。
- 本机没有创建可用的项目级 `.venv`。本轮验证使用的是 `workspace\ai-out-of-control-lab\.venv\Scripts\python.exe`；已核对 `fastapi 0.162.5`、`pydantic 2.14.4`、`pytest 8.4.2`、`uvicorn 0.54.0`、`httpx 0.29.0`、`PyYAML 6.0.5` 与 `requirements.txt` 一致，但该环境是 **Python 3.10.9**（README 推荐 3.12）。**新环境请按 README 在项目目录内重建 `.venv`**。
- `.env` 文件未随项目提供；`.env.example` 可复制为 `.env`。系统环境变量优先于 `.env`。
- 如果 8013 服务不可访问，不要假设后台任务仍在；请按第 10 节重新启动。

## 3. 项目是什么

只收录**国产大模型与国内平台免费额度**的福利地图 / 信息管理工具：

- 本地管理福利线索、证据等级、有效期、领取步骤与来源；
- 展示国产模型档案、统一维度优缺点对比；
- 独立展示全球模型榜 Top 50 快照；
- 提供本机清单、额度钱包、福利对比、活动日历与计算工具；
- 提供管理员导入、审核、发布、榜单同步与回滚后台。

**边界**：不是 API 中转站，不代注册、不代充、不托管 Key、不提供真实模型调用；福利数据没有自动定时抓取，只有全球榜单页面快照同步；所有筛选、状态、评分与发布权限由程序控制，不由大模型自由决定。

## 4. 已实现范围

### 4.1 站点与业务功能

- 首页、模型库与模型详情、免费福利列表与详情。
- 免费 API / 免费体验两条固定车道及通用 `curl` 占位模板。
- 攻略中心 `/guides`、活动日历 `/calendar`、额度雷达 `/radar`、额度钱包 `/wallet`、福利对比 `/compare`。
- 参考 Excel 整理出的福利数据、模型库、平台与种子数据；来源核验 / 去重 / 导入预览与提交。
- 本机 localStorage 工具：收藏、领取清单、分步勾选、备注、额度记录、价值估算和 JSON 备份 / 恢复。
- 用户投稿、状态查询、玩法介绍、关于、隐私与免责声明。
- 管理台：令牌登录、概览、投稿审核、福利核验、批量导入、来源 / 变化记录。

### 4.2 模型档案与对比

- 10 份已公开发布的国产模型档案（2026-12-17 更新到官方最新版本）：DeepSeek-V4.1-Flash / V4-Pro、Qwen4-Max / Qwen4-35B-A3B、Kimi K3.1 Pro、GLM-5.4、Doubao-Seed-2.1-Pro、MiniMax-M4、Tencent Hy4、ERNIE 5.5 Flash Preview、MiMo-V2.6-Pro / Flash、Step 5。
- 讯飞星火档案已更新到 Spark X2.6 官方资料，但保持**待核验**状态，公开页面不返回；管理员列表可见。
- 模型库卡片使用各厂商官方应用商店 / 官网图标（本地 128px PNG），仅用于识别；MiMo 无独立应用图标，使用官方文字标识。
- 档案包含代表版本、架构、参数、模态、上下文、许可证、部署门槛、推理控制、训练 / 后训练、评估、优缺点、来源等。
- 后端对比接口 `/api/compare?ids=...` 支持 2–6 份已发布档案；前端 `/model-compare` 同维度对照并高亮差异，选择保存在浏览器。
- 管理台支持草稿 → 待审核 → 通过（已发布）/ 驳回的完整状态机，并保留审核备注。

### 4.3 全球模型榜

- 页面 `/leaderboard` 独立于国产模型 / 福利统计；不混入主站计数。
- 默认来源 Artificial Analysis 公开嵌入页，抓取并写入 Top 50；来源、更新说明、状态与历史快照均可见。
- 支持历史快照切换、排名变化、管理员同步、历史查看与回滚。
- 源站失败或解析少于 50 条时：**保留上一份完整快照，记录失败原因并标 stale**；不补造数据。
- LMArena 作为独立可选来源保留；目前因 Cloudflare 限制未配置，页面明确显示“未配置”，不视为已接入。
- `.research/aa_embed_full.html` 是保存的 AA 页面快照，可用于离线同步。

### 4.4 液态玻璃 UI

- 四套主题：暖黑金（`obsidian`）/ 深海蓝灰（`ink`）/ 暖白香槟（`silver`，默认）/ 冰川浅蓝（`ice`）；选择保存在 `localStorage`。
- 导航：桌面端底部居中悬浮液态玻璃 Dock（10 个图标入口，悬停浮起并显示名称，选中胶囊滑动回弹）；下滑超过 220px 自动隐藏、上滑恢复，配合 `body.has-dock` 底部留白，既保留玻璃 Dock 的视觉签名，也避免挡住第二排卡片与页脚。≤1180px 切换为 5 项移动底部 Dock + 汉堡菜单；顶部只保留品牌、全站搜索、“更多”和主题按钮，“更多”收纳免费体验 / 额度钱包 / 福利对比 / 提交线索 / 关于本站。
- 光照：`liquid.css` 中集中 Design Tokens；四层环境光（远景底色 / 主光 / 反射 / 内容阴影）由每套主题的 `--light-*`、`--ambient-*`、`--glass-*` 变量驱动；网格透明度约 -50%，粒子数量约 -40%，环境光以静态渐变为主，不覆盖正文。
- 玻璃：三级材质（内容卡 / 工具栏 / 弹窗与浮层），不同透明度、模糊与阴影；卡片去掉强左上反光，保留顶部微高光。
- 卡片：3D 倾斜最大 3.6°（大面板 1.2°）、上浮 6px、缩放 1.014，`perspective` + `preserve-3d`，少量 `translateZ` 分层；鼠标光泽随指针移动、按主题取色，移动端关闭。厂商图标改为 `object-fit: cover` 铺满 44px 圆角方块，不再内缩留白；浅色主题补深色细边与柔和投影。
- 大型模块透视视差：`liquid.js` 的 `setupTiltModules` 自动标记 Hero 主视觉（2.6° / 4px / z8）、搜索筛选面板（1.5° / 2.5px）、统计条（1.5° / 3px）、模型档案 / 详情头 / 档案头（1.3° / 2.5px）；`requestAnimationFrame` 合并指针事件，注入 `.module-light` 跟随光斑与方向性阴影；平板 ×0.6，≤680px 关闭；输入框、按钮、下拉、内部卡片优先，父模块立即复位，避免父子同时旋转。
- Apple × HarmonyOS 双层材质：功能层（header / dock / toolbar / popover / modal）使用 28–40px 模糊与 1.5–1.75 饱和，内容层（模型卡、福利卡、统计条、档案卡）改为更实的标准材质（14px 模糊、1.25 饱和、更高填充），避免“玻璃叠玻璃”；字体栈加入 SF Pro 与 HarmonyOS Sans，标题 `text-wrap: balance`、数字 `tabular-nums`，卡片 24px 圆角 / 24px 内边距，桌面 Dock 68px 高、48px 热区；滚动时顶部 26px 渐进模糊，分段控件改为白色胶囊选中态；新增 `prefers-reduced-transparency`、`prefers-contrast: more` 与 `forced-colors` 回退。
- 动效：按钮按压 0.97 回弹（约 440ms）、收藏图标弹跳、筛选/导航平滑过渡、卡片错峰渐入、弹窗分段淡入与原路收回；仅 Hero 主按钮与领取主按钮启用磁吸（最大 3px）。
- 主题弹层新增“环境光”预设（随主题 / 香槟暖光 / 冰川冷光 / 极光柔光 / 星云微光）与“减少动效”开关，均持久化到本机；同时尊重 `prefers-reduced-motion`。
- 无障碍：焦点可见、弹窗 Tab 循环与 ESC 关闭、`aria-pressed` / `aria-expanded` / `aria-current` 状态完整；浅色主题的警告条与徽章改为主题语义色，保证对比度。
- 管理台登录卡片、模型档案区块补齐玻璃材质与内边距；模型详情的“站内关注度”明确标注为信息热度、非模型评分。

### 4.5 管理台新增

- 模型档案管理：统计、状态卡片、搜索、新建 / 编辑、状态操作。
- 榜单管理：来源摘要、手动同步、当前 / 历史快照、前 10 行预览、回滚。
- 令牌登录、投稿审核、福利核验、导入批次等原有能力保留。

## 5. 技术架构与关键文件

| 位置 | 作用 |
| --- | --- |
| `app/main.py` | FastAPI 路由、管理接口、静态文件与 SPA fallback |
| `app/database.py` | SQLite 连接、表结构；模型档案与榜单新增表已加入初始化 |
| `app/services.py` | 福利 / 模型查询、状态边界、详情序列化 |
| `app/seed.py` | 初始种子数据 |
| `app/importer.py` | JSON / YAML / Markdown 导入、去重、预览与提交 |
| `app/scoring.py` | 数据质量分 |
| `app/profile_data.py` | 11 条模型档案种子（10 公开 + 星火待核验） |
| `app/profiles.py` | 档案校验、公开查询、对比维度、审核状态机 |
| `app/leaderboard.py` | AA HTML 解析、Top 50 校验、同步、历史、回滚、后台线程 |
| `frontend/index.html` | 主站 SPA 壳；含 `liquid.css` 与主题脚本 |
| `frontend/admin.html` | 管理台页面 |
| `frontend/assets/js/app.js` | 路由、导航、页面启动 |
| `frontend/assets/js/views.js` | 原有业务页面 |
| `frontend/assets/js/profiles.js` | 档案列表 / 详情、模型对比、榜单页面 |
| `frontend/assets/js/admin.js` | 管理台，包括档案编辑与榜单管理 |
| `frontend/assets/js/liquid.js` | 主题与环境光预设、顶部/底部导航胶囊、聚光与 3D 倾斜、磁吸、粒子、弹窗与滚动动效 |
| `frontend/assets/css/app.css` | 基础设计 token 与原有样式 |
| `frontend/assets/css/liquid.css` | Design Tokens、四主题、四层环境光、三级玻璃、导航与响应式覆盖层 |
| `tests/test_profiles_leaderboard.py` | 模型档案、对比、审核状态机、榜单同步 / 失败保留 / 回滚测试 |
| `scripts/sync_leaderboards.py` | 榜单命令行同步 / 回滚工具 |
| `scripts/cyber_ui_acceptance.py` | 基础浏览器验收 37 项 |
| `scripts/cyber_v12_acceptance.py` | 车道、工具等验收 60 项 |
| `scripts/cyber_v13_acceptance.py` | 档案 / 对比 / 榜单 / 液态 UI / 响应式验收 42 项 |
| `scripts/cyber_v14_module_depth_acceptance.py` | 大型模块 3D 纵深、父子交互优先级、平板/移动/减少动效验收 20 项 |

关键公开 API：

- `GET /api/profiles`、`GET /api/profiles/{profile_id}`
- `GET /api/compare?ids=1,2,...`（参数是档案编号，不是 `model_id`）
- `GET /api/leaderboard?source=aa&snapshot=...`
- `GET /api/models/{model_id}` 返回模型及内嵌档案
- 管理端需 `X-Admin-Token`：`GET/POST/PUT` `/api/admin/profiles...`、`GET /api/admin/leaderboard`、`POST /api/admin/leaderboard/{source_id}/sync`、`POST /api/admin/leaderboard/snapshots/{snapshot_id}/rollback`

## 6. 数据口径与已知事实

- 干净初始数据：34 条福利（20 有效、13 待核验、1 已失效）、11 个模型、32 个平台、10 份公开模型档案 + 1 份星火待核验档案；全球榜初始为空，首次同步后才有快照。
- 当前验收库可能因测试出现更多福利 / 投稿；这是测试产物，不是业务数据。
- `Tkkdy/Free-AI-API-List` 仓库在调研时返回 404，研究报告明确记录无法获取；不要补写其定位、许可证或字段。
- 研究报告基于 `.research` 下的本地快照，未重新运行第三方同步脚本；报告中“未实现建议”不得写成已实现。
- 四个参考项目中，`.research` 来源快照和 Excel 导出 JSON 均在本交接包内。
- 数据基准日期与 `README` / 种子有关；真实平台额度、截止时间与领取规则随时可能变化，演示前须再核对官方页面。
- README 的“目录结构”已注明 `examples/` 当前为空；这是交接时发现的小示例缺口，不影响运行。若要补充，优先给真实可导入的 JSON / YAML 示例并验证导入预览与去重。

## 7. 验收记录（交接前最后状态）

- 后端：`pytest -q` → **17 passed**；本轮最后一次针对档案对比维度的小修（增加许可证维度）后也通过。
- 基础浏览器：`scripts/cyber_ui_acceptance.py` → **37/37**，0 console / page error。
- v1.2：`scripts/cyber_v12_acceptance.py` → **60/60**，0 console / page error。
- v1.3：`scripts/cyber_v13_acceptance.py` → **41/41**，0 console / page error。
- 管理台编辑 / 新建弹窗、榜单预览人工冒烟：无页面错误。
- 全新数据库启动探针：health 200、models=11、benefits_total=34、公开 profiles=10、leaderboard.current_snapshot=None、`/` 与 `/leaderboard` 均 200。
- 列表截图见 `docs/screenshots/`（基础 13 + v12 6 + v13 12，共 31 张）。

> 注意：基础验收脚本会向服务当前数据库创建测试投稿 / 核验记录；运行前请先确认数据库路径，或用独立备份库。

### 7.1 接手复核实测（2026-12-17 21:49–21:52）

以下数字来自接手后的实际命令输出，不是转抄：

- `pytest -q` → `17 passed, 2 warnings in 3.79s`。
- `python scripts/cyber_ui_acceptance.py` → `37/37 checks passed; console_errors=0 page_errors=0`。
- `python scripts/cyber_v12_acceptance.py` → `60/60 passed; console_errors=0 page_errors=0`。
- `python scripts/cyber_v13_acceptance.py` → `41/41 checks passed; console_errors=0 page_errors=0`。
- 干净库启动：`GET /api/health` → 200，`storage=sqlite`，`docs_enabled=true`。
- 离线 AA 同步：`python scripts/sync_leaderboards.py --source aa --html .research/aa_embed_full.html` → “保存完整前 50 条记录。快照 ID: 1”。
- 干净库口径核对：福利 20 `active` / 13 `pending` / 1 `expired`；证据等级 A 17 / B 4 / C 13；档案 10 `published` + 1 `pending`；LMArena 来源 `enabled=0`、`adapter=not_configured`。
- 交接包清单（该次为 126 个条目；加入 11 个厂商图标后的最终包见 7.2）：无 `.shots`、`.tmp`、`*.sqlite3`、`__pycache__`、`.pytest_cache`；`docs/screenshots/` 31 张；`HANDOFF.md`、`HANDOFF_PROMPT.md`、`README.md`、`AI_USAGE.md`、`AI_COLLABORATION.md` 与磁盘哈希一致。

环境注意：

- 首次运行 v1.3 时 Playwright 在默认 `%TEMP%` 创建临时目录报 `EPERM ... mkdtemp`；把 `TMP`/`TEMP` 指到项目内 `.tmp\pytemp` 后 41/41 通过，未改业务代码。
- 三套浏览器验收会覆盖 `docs/screenshots/` 下的同名截图（脚本行为）；本次截图已按复核运行结果覆盖，仍是真实页面渲染。
- 复核完成后已停止临时服务并清理 `.tmp/` 下的临时库 / Playwright 目录；这类文件不属于交付内容。

### 7.2 模型档案与图标更新实测（2026-12-17 22:20–22:27）

- `pytest -q` → `17 passed`（4.59s）。
- 独立临时库上复跑：基础 37/37、v1.2 60/60、v1.3 41/41，均 0 console / page error。
- 浏览器检查：模型库 11 个 `.model-sigil--icon img` 全部 `naturalWidth=128`，0 console error；档案页包含 DeepSeek-V4、Qwen4、Kimi K3.1 等最新版本文字。
- 公网库重建后：34 条福利、0 条投稿、11 份档案、AA 快照 50 条；`/docs` 404，管理接口无令牌 401 / 有令牌 200。
- 公网地址已更新为上方 localtunnel 临时地址；模型图标位于 `frontend/assets/icons/`（11 个 128px PNG）。
- 最终交接包：137 个条目（126 + 11 个图标），未包含 `.shots`、`.tmp`、SQLite 或缓存文件。

### 7.3 四主题配色重构实测（2026-12-17 22:35–22:42）

- 色板：黑曜改为暖石墨底 + 香槟金；墨蓝改为深墨蓝 + 低饱和黄铜；白银改为暖瓷 + 深棕；浅蓝改为雾青 + 深青。语义色统一为玉青 / 铜金 / 砖红 / 钢蓝。
- 独立临时库复跑：基础 37/37、v1.2 60/60、v1.3 41/41，均 0 console / page error；`pytest` 结果不受 CSS 改动影响（17 passed 见 7.2）。
- 对比度检查：四主题正文对比度约 14.1–17.3:1，主按钮文字约 4.95–11.16:1；浅蓝的 muted/faint 已上调。
- 已修复白银 / 浅蓝首页浮动统计卡、轨道标签的深底深字问题；模型库、档案页、管理台在四主题下均已截图检查。
- `docs/screenshots/` 的 31 张截图已按新配色重新生成；公网静态文件即时生效，未改动公网数据库（仍为 34 条福利、0 条投稿、11 份档案、AA 50 条）。

### 7.4 全站 UI / UX 升级实测（2026-12-17 23:00–23:40）

- 统一 Design Tokens：四主题颜色、环境光颜色与位置、三级玻璃透明度/模糊/边框/阴影、圆角、动效时长与弹簧参数集中到 `liquid.css` 的 `:root` 与 `html[data-theme]`。
- 导航重构：桌面端恢复底部居中悬浮液态玻璃 Dock（10 个图标入口、悬停名称提示、选中胶囊滑动），并新增下滑隐藏 / 上滑恢复；≤1180px 使用 5 项移动底部 Dock。底部内容预留 `--mob-dock-h` / 108px，页脚最后一行与 Dock 实测不重叠；下滑后第二排卡片完整可见。
- 光照与材质：四层环境光；网格透明度由 0.07 降至 0.026–0.03，粒子目标数约为原公式的 60%；卡片去除强左上角反光，改为顶部微高光 + 柔和阴影；三级玻璃分别用于内容卡、工具栏、弹窗/浮层。
- 交互：卡片倾斜 ≤3.6°（大面板 ≤1.2°）、上浮 6px、缩放 1.014；鼠标光泽跟随指针；按钮按压 0.97；收藏图标弹跳；Hero/领取主按钮磁吸最大 3px（触摸设备关闭）；ESC、遮罩、Tab 循环与焦点返还均可用。
- 主题弹层新增环境光预设与“减少动效”开关；`prefers-reduced-motion` 下关闭倾斜、粒子与光泽；低性能设备（≤4 核 / ≤4GB / 省流模式 / 2G）自动关闭粒子、倾斜与磁吸。
- 实测：`pytest` 17 passed；独立临时库（8014 端口）`cyber_ui_acceptance` 37/37、`cyber_v12_acceptance` 60/60、`cyber_v13_acceptance` 42/42，均 0 console / page error。
- 大型模块 3D 纵深验收：`cyber_v14_module_depth_acceptance` 20/20 —— Hero 2°–3°、筛选 1°–2°、统计 1°–2°、详情 1°–2°，位移 2–4px；输入框、链接与内部卡片均能阻断父模块倾斜；平板降为 60%，390px 与 `prefers-reduced-motion` 下完全关闭。
- Apple × HarmonyOS 视觉体系：功能层 / 内容层材质分离、SF Pro + HarmonyOS Sans 字体栈、24px 圆角与 8pt 间距、48px Dock 热区、滚动边缘渐进模糊、白色胶囊分段控件、Reduce Transparency / Increase Contrast / forced-colors 回退；四主题桌面 / 平板 / 手机复测无溢出、无 console error。
- 响应式实测宽度 390 / 768 / 1081 / 1180 / 1181 / 1280 / 1440 / 1920 均无横向溢出；1440 下四主题、浅色主题卡片与背景层次已逐张检查；390 下底部 Dock 5 项、触控区 ≥52px。
- `docs/screenshots/cyber-v13-home-{obsidian,ink,silver,ice}.png` 已由最终版本重新生成；公网 8013 静态文件即时生效，未重启公网服务，未修改公网数据库。
- 交接包已重建为 143 个文件（含 34 张验收截图，排除 `.tmp`、`.shots`、SQLite、缓存）；公网 tunnel 与 8013 健康检查正常。

## 8. 交接后待完成事项（按优先级）

### P0 — 人工内容核对（必须由人完成）

对应 `AI_COLLABORATION.md` 第五节“仍待人工确认与补充”的全部未勾选项。重点是：

1. 抽查 10 份模型档案：代表版本、参数量、上下文、许可证、训练数据 / 后训练、基准 / 价格、官方链接是否与最新官方页面一致。
2. 决定讯飞星火档案是否继续保持待核验；没有人工核实就不要发布。
3. 复核四份研究报告结论，特别是 Tkkdy 404 与 Free-API 推广链接 / 返利提示。
4. 核对种子福利的额度、截止日期、证据等级、领取步骤与官方页面。
5. 确认 AA 榜单快照适用于演示时的口径；LMArena 保持未配置即可，不得描述为已接入。
6. 复核隐私 / 风险文案，确保没有“安全保证”“永久有效”等不实承诺。
7. 由项目作者补齐真实使用过的 AI 工具、日期与会话记录，**不得编造**。

未完成上述核对前，不要代作者勾选，也不要把 AI 整理内容称为已核验事实。

### P1 — 准备干净的正式演示库

1. 停止演示服务；
2. **不要使用** `.shots\cyber_ui_final.sqlite3`：实测含 46 条福利（种子为 34）、7 条投稿（其中多条标题含“验收”）、12 个导入批次、24 条管理日志和 1 份 AA 快照，均为验收写入的测试数据；
3. 备份并删除要用的旧 SQLite 文件，或显式设置一个全新的 `EGG_DB_PATH`。注意 `data\egg_basket.sqlite3` 是 16 张表的旧结构（当前为 24 张），启动时虽会补建缺失表并写入档案 / 榜单种子，仍建议直接删除或换新路径；
4. 启动应用（会自动建表并写入初始种子：34 条福利、11 个模型、32 个平台、10 份公开档案 + 1 份星火待核验档案；全球榜为空）；
5. 如需展示榜单，使用离线快照或在线同步一次，确认 50 条；
6. 重新跑 pytest 与三套浏览器验收（务必指向独立库）；验收后再次恢复干净库或备份库用于演示。

### P2 — 上线 / 部署（如需要公网访问）

- 设置强随机 `EGG_ADMIN_TOKEN`。
- `EGG_DOCS_ENABLED=false`（如不需要在线 Swagger）。
- 固定持久化数据库目录与备份策略。
- 确认出网策略：允许访问 AA 页面则自动同步可开；离线演示建议 `EGG_LEADERBOARD_AUTO_SYNC=0`，展示已同步快照。
- 关闭调试输出，检查隐私 / 免责声明与数据许可说明。
- 具体部署平台可按比赛 / 学校环境选择，不要把管理令牌写进前端或仓库。

当前公网演示配置（2026-12-17 22:07）：强随机令牌、`EGG_DOCS_ENABLED=false`、独立库 `data\public\egg_basket.sqlite3`、`EGG_LEADERBOARD_AUTO_SYNC=0`、localtunnel 临时隧道。尚未配置：限流 / WAF、固定域名、自动备份调度；因此这是临时演示入口，演示结束应停止隧道并恢复备份。

### P3 — 比赛 / 展示材料（如适用）

- 90 秒演示视频脚本：建议顺序为“问题 → 模型档案 / 对比 → Top 50 榜单与失败留旧 → 管理台审核 / 回滚 → 四主题液态 UI → 人工核对与边界说明”。
- 答辩时可解释：三 Agent / 采集 / 同步中哪些是程序控制，哪些是 AI 生成内容，哪些仍需人工确认。
- 本项目没有真实用户系统与多人在线能力，不要在答辩中宣称有。

## 9. 交接约束（请遵守）

- **不要编造数据**：未知字段写“官方未披露 / 待核验”；源站失败保留旧快照，不补造排名或福利。
- **不要把 AI 生成内容冒充人工确认**：`AI_USAGE.md` 与 `AI_COLLABORATION.md` 需保持真实。
- **不要合并不同榜单来源的排名**；AA 与 LMArena 独立。
- **不要重新引入真实 API Key 调用或额度交易**；项目边界是信息整理。
- **不要无理由重构为重型框架**；当前原生 HTML / CSS / JS + FastAPI + SQLite 已可交付。
- **不要泄露管理令牌**；当前 `egg-admin-local-2026` 只用于本地。
- **测试会改库**：基础验收脚本会写记录，跑前用独立数据库或备份。
- **改动后必须重跑**：`pytest -q` + 至少 `cyber_ui_acceptance.py` / `cyber_v13_acceptance.py`；涉及 UI / 动效时补跑 v1.2，并检查四主题与 390px 移动端。
- **不要用旧项目《AI 失控实验室》的业务代码**；仅借鉴过其视觉与文档方法。当前项目是其独立项目。

## 10. 常用命令（PowerShell，项目根目录）

```powershell
# 创建环境（README 推荐）
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# 启动（本地演示）
$env:EGG_ADMIN_TOKEN = "egg-admin-local-2026"
$env:EGG_LEADERBOARD_AUTO_SYNC = "0"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8013

# 后端测试
pytest -q

# 浏览器验收（另开终端；需要 Chrome 与 Playwright）
pip install -r requirements-dev.txt
$env:EGG_ADMIN_TOKEN = "egg-admin-local-2026"
python scripts/cyber_ui_acceptance.py
python scripts/cyber_v12_acceptance.py
python scripts/cyber_v13_acceptance.py

# 离线同步 AA 榜单（先设置 EGG_DB_PATH 指向目标库）
$env:EGG_DB_PATH = "data/egg_basket.sqlite3"
python scripts/sync_leaderboards.py --source aa --html .research/aa_embed_full.html

# 干净演示库：停止服务后备份 / 删除目标 SQLite，再启动；不要直接删除正在使用的库

# 若 v1.3 报 Playwright EPERM（默认 %TEMP% 不可写）
$env:TMP = "$PWD\.tmp\pytemp"; $env:TEMP = $env:TMP
New-Item -ItemType Directory -Force $env:TMP | Out-Null
python scripts/cyber_v13_acceptance.py

# 公网演示启动（令牌从项目外文件读取）
$env:EGG_DB_PATH = "$PWD\data\public\egg_basket.sqlite3"
$env:EGG_ADMIN_TOKEN = (Get-Content "..\.secrets\cyber-egg-admin-token.txt" -Raw).Trim()
$env:EGG_DOCS_ENABLED = "false"
$env:EGG_LEADERBOARD_AUTO_SYNC = "0"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8013

# 另开终端：临时公网隧道（URL 每次重连会变化）
npx --yes localtunnel --port 8013 --local-host 127.0.0.1
```

## 11. 随包文件清单

- 必须保留：`README.md`、`HANDOFF.md`、`HANDOFF_PROMPT.md`、`AI_USAGE.md`、`AI_COLLABORATION.md`、`requirements*.txt`、`.env.example`、`.gitignore`、`app/`、`frontend/`、`tests/`、`scripts/`、`docs/`、`data/source_excel.json`、`.research/`。
- 可重新生成 / 不作为源码交付：`.shots/`、`.tmp/`、`.pytest_cache/`、`pytest-of-*/`、`__pycache__/`、`data/*.sqlite3`、`*.pyc`。
- 当前 `docs/` 下的截图与提示词 / 研究报告随压缩包交付；本地 `.shots` 里的额外验收图不属于正式交付。
- 模型图标：`frontend/assets/icons/*.png`（11 个 128×128 PNG，来自各厂商官方应用商店 / 官网，仅用于识别）。

## 12. 已知风险与边界

- AA 是第三方 HTML 页面解析，源站改版或出网受限会失败；失败时保留旧快照并显示 stale，这是设计行为，不是 bug。
- 模型档案的“评估”部分是 AI 辅助整理的观点，不是独立评测；许可证与版本信息不构成法律意见。
- 模型库图标来自各厂商官方应用商店 / 官网，仅用于识别，版权归各厂商所有；MiMo 无独立应用图标，使用官方文字标识。
- 榜单不是本站排名，也不是官方 API；福利数据需以官方实时页面为准。
- 目前没有用户注册、多人协作、云同步、自动福利复核、真实模型调用或额度交易。
- 管理台默认开发令牌绝不可用于生产；`.env.example` 中的 `change-this-before-deploy` 是占位符；当前公网服务已改用强随机令牌。
- 当前公网入口是 localtunnel 临时隧道，不是长期托管；隧道进程断开或重连后 URL 变化，停止隧道即关闭公网访问。
- 当前公网入口由第三方 localtunnel（loca.lt）终止 TLS 并转发；管理令牌和表单内容会经过该服务。演示只用非敏感数据，不要提交真实账号、密码、验证码或 API Key；演示结束建议停止隧道并轮换管理令牌。
- 公网投稿接口没有限流；演示期间可能被刷入待核验投稿。演示结束应停止隧道，必要时用 `data\public\egg_basket_backup_20261217_220736.sqlite3` 恢复。
- 强随机管理令牌只保存在项目外 `.secrets` 文件；不要截图、聊天转发或写进仓库。
- 当前项目没有可用 `.venv`；同一台机器可直接复用 `ai-out-of-control-lab\.venv`（实测 Python 3.10.9），新环境按 README 新建 3.12 环境。
- 三套浏览器验收会覆盖 `docs/screenshots/` 下的同名截图；截图反映运行当时的数据状态，不代表平台实时页面，也不是人工核验证明。
- 验收脚本会写入测试投稿 / 导入批次 / 管理日志；`.shots` 与 `.tmp` 中的数据库都不能作为正式演示库。

## 纯折射液态玻璃与角色人设勘误（2026-12-25 补充）

- **基底版本**：本包基于 2026-12-24 最新工作代码重建（含 `liquid-2026.css` 四套主题、`characters.css` 角色头像与卡片半身立绘、`detail-hero` 点击台词气泡、`GitHub ★` 标签及 2026 Liquid Glass 外观三态切换），不是 12 月 17 日旧版界面。
- **纯折射无模糊**：`app.css` / `liquid.css` / `characters.css` / `liquid-2026.css` 中所有 `backdrop-filter: blur(...)` 均已移除；新增最后加载的 `frontend/assets/css/liquid-clear.css`（`index.html` 与 `admin.html` 均在最后引入）统一提供纯 `url(#lc-refract*)` SVG 光学位移折射 + `saturate`/`brightness`，不叠加任何 `blur()`。SVG `feGaussianBlur` 仅用于平滑噪声贴图，不模糊页面内容。
- **材质与配色**：通过覆盖 `liquid-2026.css` 的 `--lg-*` 透明度令牌（`--lg-card-top/bottom`、`--lg-shell-*`、`--lg-header-bg`、`--lg-dock-bg` 等）实现更通透的低填充玻璃，完整保留四套主题原有配色、圆角、渐变和阴影；嵌套控件（chip、输入框、segmented、表格容器等）不叠背景折射。
- **兼容与降级**：`liquid.js` 在初始化时检测 `CSS.supports("backdrop-filter", "url(#lc-refract)")` 并设置 `lq-refraction` / `lq-no-refraction`，不支持时自动提高填充不透明度并关闭折射；同时遵循 `prefers-reduced-transparency`、`prefers-contrast: more`、`forced-colors`、`prefers-reduced-motion` / `data-motion="off"`。移动端全宽菜单使用近实色 `--surface-solid` 不叠加折射，避免背后标题串字。
- **角色人设与立绘道具（不可对调）**：
  - 千问（`qwen`）：立绘手持蓝白**折扇**、头戴礼帽，人设为**贵气优雅大小姐**；台词池以 `characters/config.js` 用户指定原文为准。
  - 混元（`hunyuan`）：立绘手持**算盘**（配小企鹅挂坠）、红围巾，人设为**商业大小姐**（大公司的千金，爱财、会做生意、喜欢下雪）；台词池以 `characters/config.js` 用户指定原文为准。
  - 卡片大头照 `.model-card__avatar`、卡片右侧半身立绘 `.model-card__figure` 及详情页立绘资源均原样保留，未重绘或替换。

## 11 角色热梗台词轻量互动（2026-12-26 补充）

- **台词与彩蛋注册表**：`frontend/assets/js/characters/config.js` 中 `CHARACTERS[id].lines` 为 11 个角色各自的专属台词池（逐字使用用户给定原文；Kimi 只用「月之暗面」；Seed 不单列角色，统一并入豆包）；`MIMO_EGG` 定义 MiMo 专属的雷军连续台词彩蛋（20% 点击概率，四句按 680ms 间隔逐句出现，末句停留 2.5s 后气泡自然消失）。`CHARACTER_TALK_ENABLED` 控制启用范围。
- **互动引擎**：`frontend/assets/js/characters/interactions.js` 导出 `initCharacterInteractions(root)` 与 `destroyCharacterInteractions()`；`views.js` 的 `bindCharacterTalk` 委托给它，`app.js` 在每次路由切换前调用 `destroyCharacterInteractions()`。
- **触发与反馈**：详情模块进入时延迟弹一条欢迎台词；卡片首次进入视口时错峰弹欢迎气泡（同屏最多 2 条）；桌面鼠标悬停立绘触发（2400ms 冷却）；点击卡片立绘/头像或详情立绘触发本池随机台词（450ms 点击冷却、连续不重复、3.8s 自动消失）。点击通过 `preventDefault + stopPropagation` 阻止卡片 `<a>` 跳转，悬停与点击放大/弹跳仅用 CSS transform/animation，文心一言使用无晃动的轻柔脉冲。
- **隔离与清理**：每个模块控制器闭包只持有自己的 `modelId` 与 `CHARACTERS[modelId].lines`；MiMo 彩蛋仅在 `modelId === "mimo"` 分支内触发；模块 DOM 脱离文档或路由离开时，通过 `AbortController`、定时器集合与 `IntersectionObserver.disconnect()` 彻底清理气泡与动画。
- **位置与可读性**：卡片气泡锚定在右侧立绘区、`.model-card__meta`（标签与 GitHub ★）上方空白带并向上生长，实测不遮挡模型名字形、厂商文字、简介、额度计数和按钮；详情页气泡定位在人物左侧空白区。气泡沿用 `.detail-hero__bubble` 的液态玻璃折射材质，在 `liquid-clear.css` 中同步适配减少透明度降级。移动端（≤860px）通过卡片立绘/头像点击互动（详情页半身像沿用原设计隐藏以保护移动排版）。
