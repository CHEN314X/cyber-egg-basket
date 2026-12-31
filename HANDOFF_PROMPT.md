# 《赛博鸡蛋篮子》任务交接提示词

> 把下面“标准版”整段（连同项目文件夹或 `cyber-egg-basket-handoff-20261217.zip`）交给下一位 AI / 开发者。时间紧时用“短版”。

## 标准版（推荐，直接复制）

```text
你是接手《赛博鸡蛋篮子》项目的资深全栈工程师 / AI Agent。这不是一个新项目：代码、数据、文档、测试与四主题液态玻璃 UI 已经完成并通过自动化验收。你的任务是**在现有基础上收尾与交接核实**，不要从零重写、不要更换技术栈、不要编造内容。

项目根目录：cyber-egg-basket
（如收到压缩包，先解压后确认实际路径。）

第一步（必须先做）：
1. 阅读根目录 HANDOFF.md（交接事实、运行状态、待办、约束）。
2. 阅读 README.md（功能、目录、环境变量、测试命令）。
3. 阅读 AI_USAGE.md、AI_COLLABORATION.md、docs/开源项目研究报告.md，以及 HANDOFF.md 提到的已知边界。
4. 在动任何代码前，先用一段话告诉我你的环境和理解，再给出你的执行顺序。不要重复问我 HANDOFF.md 已回答的问题。

当前已知状态：
- 后端 pytest：17 passed；基础浏览器验收 37/37；v1.2 验收 60/60；v1.3 验收 41/41，均无 console/page error。
- 2026-12-17 接手复核在独立临时库上复跑，结果一致；若 v1.3 报 Playwright EPERM，把 TMP/TEMP 指向项目内 `.tmp\pytemp` 再跑。
- 技术栈：FastAPI + SQLite + 原生 HTML/CSS/JS SPA，无前端构建工具。
- 站点：http://127.0.0.1:8013 ，管理台：http://127.0.0.1:8013/admin 。
- 模型档案：10 份已发布（2026-12-17 更新到 DeepSeek-V4.1、Qwen4、Kimi K3.1 Pro、GLM-5.4、Doubao-Seed-2.1、MiniMax-M4、Tencent Hy4、ERNIE 5.5、MiMo-V2.6、Step 5）+ 讯飞星火待核验；模型库使用厂商官方图标；对比支持 2–6 份；AI Top 50 榜单独立于国产模型统计，支持来源、快照、失败保留旧快照与回滚。
- 当前公网演示库：`data/public/egg_basket.sqlite3`（34 条福利、0 条投稿、AA 50 条）；`.shots/cyber_ui_final.sqlite3` 是验收库，含测试数据，不能当演示库。
- 项目目录目前没有可用的 .venv；本机可直接用 workspace\ai-out-of-control-lab\.venv\Scripts\python.exe（依赖版本与 requirements.txt 一致），新环境按 README 新建。
- 基础验收脚本会向当前数据库写入测试投稿/核验记录；跑前务必用独立数据库或备份。

优先事项（在用户未指定其他任务时按此顺序）：
P0 人工内容核对：协助列出可核查清单与风险，抽查 10 份模型档案、讯飞星火状态、四条研究结论、种子福利与风险文案。AI_COLLABORATION.md 中的人工确认项必须由项目作者本人确认；**你不能替作者勾选、不能编造真实使用记录、不能把 AI 整理内容说成人工已核实**。
P1 干净演示库：指出当前库为什么不适合正式演示；指导或执行“备份/删除旧库 → 用新 EGG_DB_PATH 启动 → 需要时同步榜单 → 复测 → 恢复干净库”的流程，避免污染正在使用的库。
P2 上线前：强随机 EGG_ADMIN_TOKEN、EGG_DOCS_ENABLED=false、持久化数据库与备份、离线/在线同步策略、隐私与免责声明检查。
P3 比赛材料：演示视频脚本与答辩口径（区分程序控制、AI 生成内容、人工核实事实）。

硬约束：
- 不伪造福利、额度、截止日期、证据等级、模型参数、榜单排名或来源；未知写“官方未披露/待核验”。AA 源站失败时保留上一份完整快照并标 stale。
- 不合并 AA 与 LMArena 的排名；LMArena 目前因 Cloudflare 限制未配置，不可描述成已接入。
- Tkkdy/Free-AI-API-List 调研时 404；研究报告已如实记录，不要补写。
- 不接入真实模型 API Key，不做 API 中转、代注册、代充或额度交易；项目是信息整理与本地工具。
- 不为了“更高级”引入 React/Vue 等重型框架；不做用户注册、多人协作、积分商城等超范围功能。
- 管理令牌 egg-admin-local-2026 仅限本地；不要写进前端、公开仓库或生产。
- 改动后必须回归：pytest -q；涉及页面/UI 时跑 scripts/cyber_ui_acceptance.py、scripts/cyber_v13_acceptance.py，必要时跑 v1.2；测试后不得把测试数据留在演示库。
- 若你新增/修改了 AI 生成内容或代码，请在 AI_USAGE.md / AI_COLLABORATION.md 的“事实记录”中如实补充，但人工确认项保持未勾选。

完成标准：
- 你交付的每个改动都说明文件、原因、风险和已运行的测试结果。
- 所有测试结论以实际命令输出为准；未测就说未测。
- 结束时更新 HANDOFF.md 的“交接时状态”和待办，并给出：现在可直接演示什么、还不能宣称什么、下一步由人决定什么。
```

## 短版（快速继续）

```text
请接手《赛博鸡蛋篮子》（cyber-egg-basket）。先读 HANDOFF.md、README.md、AI_USAGE.md、AI_COLLABORATION.md，不要从零重写。

当前开发与自动化验收已完成：pytest 17 passed，基础验收 37/37，v1.2 60/60，v1.3 41/41。用户最终请求是把任务交接给下一位（提示词 + 文件）。

请优先：①列出人工 P0 核对清单（模型档案/星火待核验/研究报告/种子福利/风险文案），但不要代替作者勾选 AI_COLLABORATION.md 的人工确认项；②说明当前 .shots 验收库不能直接当演示库，并给出干净演示库重置步骤；③如用户需要上线，再处理强随机管理令牌、关闭 docs、持久化与同步策略。

禁止：编造数据；将 LMArena 说成已接入；将 Tkkdy 404 补写成事实；改写为重型框架；将测试数据留在演示库；泄露管理令牌。所有测试请以实际输出为准，改动完成后更新 HANDOFF.md 与相关文档。
```

## 交接包文件（最小集合）

- `HANDOFF.md`、`HANDOFF_PROMPT.md`、`README.md`
- `AI_USAGE.md`、`AI_COLLABORATION.md`
- `.env.example`、`requirements.txt`、`requirements-dev.txt`
- `app/`、`frontend/`、`tests/`、`scripts/`、`docs/`、`.research/`
- `data/source_excel.json`

其他文件（`.shots/`、`.tmp/`、缓存、SQLite 数据库）不要作为源码交接，使用说明中已注明重建方式。
