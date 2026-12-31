"""Baseline dataset built from the user-supplied Excel and clearly-marked public
official-site clues.

The Excel workbook is the primary source of quota facts.  Entries that are not
confirmed in the workbook are stored as pending review and never silently
promoted to active.  Open-source projects are kept in a separate
``open_source_tool`` resource category because they do not provide quota.
"""
from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path
from typing import Any

from .config import BASELINE_DATE, BASELINE_VERIFIED_AT, DATA_DIR
from .database import connect, init_db, json_dump, reset_db
from .leaderboard import ensure_leaderboard_seed
from .profiles import ensure_profile_seed
from .scoring import compute_quality

SOURCE_FILE = DATA_DIR / "source_excel.json"
VERIFIED_AT = BASELINE_VERIFIED_AT
CREATED_AT = BASELINE_VERIFIED_AT


def _source() -> dict[int, dict[str, str]]:
    raw = json.loads(SOURCE_FILE.read_text(encoding="utf-8"))
    return {int(row["序号"]): row for row in raw["rows"]}


ROWS = _source()


def first_url(text: str) -> str:
    match = re.search(r"https?://[^\s；;，,]+", text or "")
    return match.group(0) if match else ""


def notes(*parts: str) -> str:
    return "；".join(p.strip("； ") for p in parts if p and p.strip())


PROVIDERS = [
    ("zhipu", "智谱 AI", "Zhipu AI", "https://www.zhipuai.cn", "GLM 系列模型厂商，运营 BigModel 开放平台。"),
    ("moonshot", "月之暗面 Moonshot AI", "Moonshot AI", "https://www.moonshot.cn", "Kimi 系列模型厂商。"),
    ("alibaba", "阿里巴巴 / 阿里云", "Alibaba Cloud", "https://www.aliyun.com", "通义千问 Qwen 模型厂商与阿里云百炼平台运营方。"),
    ("baidu", "百度", "Baidu", "https://www.baidu.com", "文心 ERNIE 模型厂商与百度智能云千帆平台运营方。"),
    ("bytedance", "字节跳动 / 火山引擎", "ByteDance / Volcano Engine", "https://www.volcengine.com", "豆包大模型与火山方舟平台运营方。"),
    ("iflytek", "科大讯飞", "iFlytek", "https://www.iflytek.com", "讯飞星火大模型厂商。"),
    ("tencent", "腾讯", "Tencent", "https://www.tencent.com", "腾讯混元大模型与腾讯云平台运营方。"),
    ("minimax", "MiniMax（稀宇科技）", "MiniMax", "https://www.minimaxi.com", "MiniMax 系列模型厂商。"),
    ("deepseek", "深度求索 DeepSeek", "DeepSeek", "https://www.deepseek.com", "DeepSeek 系列模型厂商。"),
    ("stepfun", "阶跃星辰 StepFun", "StepFun", "https://www.stepfun.com", "Step 系列模型厂商。"),
    ("xiaomi", "小米", "Xiaomi", "https://www.mi.com", "小米 MiMo 开源模型系列。"),
    ("siliconflow", "硅基流动 SiliconFlow", "SiliconFlow", "https://siliconflow.cn", "第三方模型 API 聚合平台，不是模型厂商官方服务。"),
    ("modelscope", "魔搭社区 ModelScope", "ModelScope", "https://modelscope.cn", "开放模型社区与推理平台。"),
    ("scnet", "国家超算互联网", "SCNet", "https://www.scnet.cn", "国家级算力与模型服务平台运营方。"),
    ("ctyun", "天翼云", "CTYun", "https://www.ctyun.cn", "中国电信云与模型服务平台。"),
    ("jdcloud", "京东云", "JD Cloud", "https://www.jdcloud.com", "第三方云与 AI 平台。"),
]

MODELS = [
    {
        "id": "deepseek", "provider_id": "deepseek", "name": "DeepSeek", "name_en": "DeepSeek",
        "description": "深度求索推出的推理与通用大模型系列，公开资料中常见 DeepSeek-R1、V3、V3.1 等型号；本平台按模型家族聚合免费权益。",
        "capabilities": ["推理", "通用对话", "代码"], "official_url": "https://www.deepseek.com",
        "tags": ["开源权重", "推理模型", "国产"],
    },
    {
        "id": "qwen", "provider_id": "alibaba", "name": "通义千问 Qwen", "name_en": "Qwen",
        "description": "阿里通义千问模型家族，覆盖通用对话、推理、代码与多模态方向；免费 API 额度主要出现在阿里云百炼、千帆与魔搭等渠道。",
        "capabilities": ["通用对话", "推理", "代码", "多模态"], "official_url": "https://www.tongyi.com",
        "tags": ["开源权重", "多尺寸", "国产"],
    },
    {
        "id": "kimi", "provider_id": "moonshot", "name": "Kimi", "name_en": "Kimi / Moonshot",
        "description": "月之暗面 Kimi 大模型家族，主打长上下文与 Agent 能力；开放平台为新用户提供 API 代金券。",
        "capabilities": ["长文本", "推理", "Agent"], "official_url": "https://www.kimi.com",
        "tags": ["长上下文", "国产"],
    },
    {
        "id": "glm", "provider_id": "zhipu", "name": "智谱 GLM", "name_en": "GLM / ChatGLM",
        "description": "智谱 GLM 系列模型，覆盖语言、视觉理解与推理；GLM-4.7-Flash、GLM-4.6V-Flash 等在 BigModel 开放平台提供免费模型。",
        "capabilities": ["通用对话", "推理", "代码", "多模态"], "official_url": "https://www.zhipuai.cn",
        "tags": ["开源权重", "Flash 模型", "国产"],
    },
    {
        "id": "doubao", "provider_id": "bytedance", "name": "豆包大模型", "name_en": "Doubao",
        "description": "字节跳动豆包大模型家族，通过火山方舟提供 API 服务；新用户可按模型开启安心体验免费额度。",
        "capabilities": ["通用对话", "多模态", "语音"], "official_url": "https://www.doubao.com",
        "tags": ["多模态", "国产"],
    },
    {
        "id": "minimax", "provider_id": "minimax", "name": "MiniMax", "name_en": "MiniMax",
        "description": "MiniMax（稀宇科技）模型家族，覆盖文本、语音与多模态；用户表格核查显示官方新用户 API 固定额度尚未公示。",
        "capabilities": ["通用对话", "多模态", "语音"], "official_url": "https://www.minimaxi.com",
        "tags": ["多模态", "国产"],
    },
    {
        "id": "hunyuan", "provider_id": "tencent", "name": "腾讯混元", "name_en": "Tencent Hunyuan",
        "description": "腾讯混元大模型家族，覆盖语言、翻译与多模态；新用户可通过 TokenHub、硅基流动免费模型等渠道体验。",
        "capabilities": ["通用对话", "翻译", "多模态"], "official_url": "https://hunyuan.tencent.com",
        "tags": ["开源权重", "国产"],
    },
    {
        "id": "ernie", "provider_id": "baidu", "name": "文心 ERNIE", "name_en": "ERNIE / Wenxin",
        "description": "百度文心大模型家族，常见 ERNIE-4.5-Turbo、ERNIE-X1-Turbo 等型号；千帆平台为新用户提供 17 个指定模型的免费在线推理额度。",
        "capabilities": ["通用对话", "推理", "代码"], "official_url": "https://yiyan.baidu.com",
        "tags": ["国产", "知识增强"],
    },
    {
        "id": "mimo", "provider_id": "xiaomi", "name": "小米 MiMo", "name_en": "Xiaomi MiMo",
        "description": "小米开源的推理模型系列（MiMo）。当前用户表格中没有可核验的免费 API 额度记录，先保留模型档案，不将其标记为有效福利。",
        "capabilities": ["推理", "代码"], "official_url": "https://github.com/XiaomiMiMo",
        "tags": ["开源权重", "推理模型", "国产"],
    },
    {
        "id": "stepfun", "provider_id": "stepfun", "name": "阶跃星辰 StepFun", "name_en": "StepFun",
        "description": "阶跃星辰 Step 系列模型，覆盖语言与多模态；Step Plan 新用户免费体验活动已于 2026-08-24 结束。",
        "capabilities": ["通用对话", "多模态", "推理"], "official_url": "https://www.stepfun.com",
        "tags": ["多模态", "国产"],
    },
    {
        "id": "spark", "provider_id": "iflytek", "name": "讯飞星火", "name_en": "iFlytek Spark",
        "description": "科大讯飞星火认知大模型，Spark Lite 模型长期免费，个人/企业认证另有免费 Tokens 包。",
        "capabilities": ["通用对话", "语音", "代码"], "official_url": "https://xinghuo.xfyun.cn",
        "tags": ["语音", "国产"],
    },
]


def P(pid: str, name: str, provider_id: str | None, ptype: str, category: str, official: str,
      description: str, api: str = "", docs: str = "", transparency: str = "", register: str = "", claim: str = "") -> dict[str, Any]:
    return {
        "id": pid, "provider_id": provider_id, "name": name, "name_en": name,
        "provider_type": ptype, "category": category, "official_url": official,
        "register_url": register or official, "claim_url": claim or official,
        "api_base_url": api, "docs_url": docs, "description": description,
        "transparency_note": transparency,
    }


PLATFORMS = [
    P("zhipu-bigmodel", "智谱 BigModel", "zhipu", "vendor_official", "模型厂商官方平台",
      "https://open.bigmodel.cn", "智谱 AI 官方开放平台，提供 GLM 系列模型 API。",
      "https://open.bigmodel.cn/api/paas/v4", first_url(ROWS[1]["信息来源"]),
      "模型厂商官方平台；免费模型有速率限制，活动规则以官方页面为准。"),
    P("moonshot-api", "Kimi 开放平台", "moonshot", "vendor_official", "模型厂商官方平台",
      "https://platform.moonshot.cn", "月之暗面官方 API 平台，新用户完成实名后自动发放 15 元代金券。",
      "https://api.moonshot.cn/v1", "https://platform.moonshot.cn/docs", "模型厂商官方平台；代金券适用模型以控制台为准。"),
    P("aliyun-bailian", "阿里云百炼", "alibaba", "vendor_official", "模型厂商官方平台",
      "https://bailian.console.aliyun.com", "阿里云一站式大模型服务与开发平台，提供 Qwen 等模型。",
      "https://dashscope.aliyuncs.com/compatible-mode/v1", "https://help.aliyun.com/zh/model-studio/", "模型厂商官方平台；免费额度仅限指定地域与实时推理。"),
    P("baidu-qianfan", "百度千帆", "baidu", "vendor_official", "模型厂商官方平台",
      "https://console.bce.baidu.com/qianfan", "百度智能云千帆大模型平台，聚合文心及多个国产模型。",
      "https://qianfan.baidubce.com/v2", first_url(ROWS[4]["信息来源"]), "模型厂商官方平台；17 个指定模型各 100 万 Tokens，仅限在线推理。"),
    P("volcano-ark", "火山方舟", "bytedance", "vendor_official", "模型厂商官方平台",
      "https://console.volcengine.com/ark", "火山引擎大模型服务平台，提供豆包等模型 API 与安心体验模式。",
      "https://ark.cn-beijing.volces.com/api/v3", first_url(ROWS[5]["信息来源"]), "模型厂商官方平台；安心体验模式关闭后无法重新开启。"),
    P("iflytek-spark", "讯飞星火开放平台", "iflytek", "vendor_official", "模型厂商官方平台",
      "https://xinghuo.xfyun.cn/sparkapi", "讯飞星火大模型 API 与体验平台。",
      "https://spark-api-open.xf-yun.com/v1", first_url(ROWS[6]["信息来源"]), "模型厂商官方平台；领取免费包需登录并按页面完成认证。"),
    P("siliconflow", "硅基流动 SiliconFlow", "siliconflow", "third_party", "模型厂商官方平台",
      "https://siliconflow.cn", "第三方模型 API 聚合与托管平台，提供部分免费模型与新用户赠送额度。",
      "https://api.siliconflow.cn/v1", "https://docs.siliconflow.cn/", "第三方平台，不是模型厂商官方服务；使用前请自行评估数据与连续性风险，勿上传隐私或商业机密。"),
    P("modelscope", "魔搭 ModelScope", "modelscope", "community", "模型厂商官方平台",
      "https://modelscope.cn", "开放模型社区与推理平台，提供 API-Inference 每日免费调用。",
      "https://api-inference.modelscope.cn/v1", "https://modelscope.cn/docs", "开放社区平台；免费 API-Inference 仅限个人非商业用途，不适合高并发生产任务。"),
    P("tencent-tokenhub", "腾讯云 TokenHub", "tencent", "vendor_official", "提供免费额度的其他平台",
      "https://cloud.tencent.com/product/tokenhub", "腾讯云大模型服务平台，提供混元等模型的 API 新用户免费体验。",
      "", first_url(ROWS[9]["信息来源"]), "模型厂商官方平台；免费额度有效期存在 1 年 / 90 天等不同说法，以控制台为准。"),
    P("scnet", "国家超算互联网", "scnet", "community", "提供免费额度的其他平台",
      "https://www.scnet.cn", "国家级算力与模型服务平台，提供新人 Tokens、算力与存储权益。",
      "", first_url(ROWS[10]["信息来源"]), "公共/社区属性平台；赠送 Tokens 用完后会自动扣减现金余额，不想付费请提前停用。",
      claim="https://www.scnet.cn/home/subject/double11/index.html"),
    P("ctyun", "天翼云息壤", "ctyun", "third_party", "提供免费额度的其他平台",
      "https://www.ctyun.cn", "天翼云模型推理服务平台，提供每模型 2500 万 Tokens 新用户额度。",
      "", first_url(ROWS[11]["信息来源"]), "第三方云平台；额度自首次调用起 14 天，用完或到期后需开通付费。"),
    P("deepseek-platform", "DeepSeek 开放平台", "deepseek", "vendor_official", "未确认或已失效的渠道",
      "https://platform.deepseek.com", "DeepSeek 官方 API 平台；官方未公布固定注册赠送额度。",
      "https://api.deepseek.com", "https://api-docs.deepseek.com/quick_start/pricing", "模型厂商官方平台；网页/App 聊天与 API 是两套服务，API 赠送额度以账户余额页为准。"),
    P("minimax-platform", "MiniMax 开放平台", "minimax", "vendor_official", "未确认或已失效的渠道",
      "https://platform.minimaxi.com", "MiniMax 官方 API 平台；固定新用户额度尚未在官方页面公示。",
      "", "https://platform.minimaxi.com", "模型厂商官方平台；网传注册赠送金额相互矛盾且无官方出处，请勿据此充值。"),
    P("jdcloud-ai", "京东云 AI 平台", "jdcloud", "third_party", "未确认或已失效的渠道",
      "https://ai.jd.com", "京东云 AI 平台；第三方新用户额度说法尚未在官方文档核实。",
      "", first_url(ROWS[15]["信息来源"]), "第三方云平台；新用户额度说法未经官方证实，以控制台实际展示为准。"),
    P("stepfun-platform", "阶跃星辰开放平台", "stepfun", "vendor_official", "未确认或已失效的渠道",
      "https://platform.stepfun.com", "阶跃星辰官方 API 平台；Step Plan 免费体验活动已结束。",
      "", first_url(ROWS[14]["信息来源"]), "模型厂商官方平台；Step Plan 已于 2026-08-24 结束，后续活动以官方公告为准。"),
    # Official web / app experience entry points.  Entries not confirmed by the
    # workbook are stored as pending official-site clues.
    P("deepseek-chat", "DeepSeek 网页 / App", "deepseek", "vendor_official", "官方网页体验入口",
      "https://chat.deepseek.com", "DeepSeek 官方对话产品，网页和 App 聊天免费但有用量配额。",
      transparency="官方产品入口；聊天免费范围与用量配额以页面实时规则为准。"),
    P("tongyi", "通义千问", "alibaba", "vendor_official", "官方网页体验入口",
      "https://www.tongyi.com", "阿里巴巴通义千问官方网页/App 入口，免费体验范围待核验。",
      transparency="官方站点线索，尚未逐项实测，以页面实时规则为准。"),
    P("kimi-chat", "Kimi 智能助手", "moonshot", "vendor_official", "官方网页体验入口",
      "https://www.kimi.com", "月之暗面 Kimi 官方网页/App 入口，免费体验范围待核验。",
      transparency="官方站点线索，尚未逐项实测，以页面实时规则为准。"),
    P("chatglm", "智谱清言", "zhipu", "vendor_official", "官方网页体验入口",
      "https://chatglm.cn", "智谱清言官方网页/App 入口，免费体验范围待核验。",
      transparency="官方站点线索，尚未逐项实测，以页面实时规则为准。"),
    P("doubao-chat", "豆包", "bytedance", "vendor_official", "官方网页体验入口",
      "https://www.doubao.com", "字节跳动豆包官方网页/App 入口，免费体验范围待核验。",
      transparency="官方站点线索，尚未逐项实测，以页面实时规则为准。"),
    P("hailuoai", "MiniMax 海螺 AI", "minimax", "vendor_official", "官方网页体验入口",
      "https://hailuoai.com", "MiniMax 官方对话产品入口，免费体验范围待核验。",
      transparency="官方站点线索，尚未逐项实测，以页面实时规则为准。"),
    P("yuanbao", "腾讯元宝", "tencent", "vendor_official", "官方网页体验入口",
      "https://yuanbao.tencent.com", "腾讯元宝官方网页/App 入口，免费体验范围待核验。",
      transparency="官方站点线索，尚未逐项实测，以页面实时规则为准。"),
    P("yiyan", "文心一言", "baidu", "vendor_official", "官方网页体验入口",
      "https://yiyan.baidu.com", "百度文心一言官方网页/App 入口，免费体验范围待核验。",
      transparency="官方站点线索，尚未逐项实测，以页面实时规则为准。"),
    P("yuewen", "阶跃星辰跃问", "stepfun", "vendor_official", "官方网页体验入口",
      "https://yuewen.cn", "阶跃星辰跃问官方网页/App 入口，免费体验范围待核验。",
      transparency="官方站点线索，尚未逐项实测，以页面实时规则为准。"),
    P("xinghuo-chat", "讯飞星火体验入口", "iflytek", "vendor_official", "官方网页体验入口",
      "https://xinghuo.xfyun.cn", "讯飞星火官方网页入口，免费体验范围待核验。",
      transparency="官方站点线索，尚未逐项实测，以页面实时规则为准。"),
]


def _tool_platform(row_no: int, tool_id: str) -> dict[str, Any]:
    row = ROWS[row_no]
    return P(tool_id, row["名称"], None, "open_source_tool", "GitHub 开源项目",
             row["官方链接"], row["免费额度内容"],
             transparency=notes(row["备注"], "开源工具本身不提供免费额度；使用需自行准备并妥善保管各平台 API Key。"))


TOOL_ROWS = [(16, "tool-freellmapi"), (17, "tool-new-api"), (18, "tool-one-api"), (19, "tool-gpt-load"),
             (20, "tool-litellm"), (21, "tool-uni-api"), (22, "tool-awesome-free-llm-api")]
PLATFORMS.extend(_tool_platform(n, pid) for n, pid in TOOL_ROWS)
PLATFORM_BY_ID = {p["id"]: p for p in PLATFORMS}
MODEL_BY_ID = {m["id"]: m for m in MODELS}


def row_steps(row_no: int) -> list[str]:
    """Human-readable generic steps from the workbook acquisition method."""
    method = ROWS[row_no]["领取方式"]
    chunks = [c.strip("；;。 ") for c in re.split(r"；|;|。", method) if c.strip("；;。 ")]
    if len(chunks) >= 2:
        return chunks
    return [method] if method else []


def mk(bid: str, row_no: int | None, *, title: str, platform_id: str, resource_type: str,
       free_type: str, subtype: str, model_id: str | None = None, supported: list[str] | None = None,
       quota_amount: float | None = None, quota_unit: str = "", quota_text: str | None = None,
       quota_period: str | None = None, quota_scope: str = "", steps: list[str] | None = None,
       status: str = "active", vlevel: str = "A", vstatus: str = "verified",
       verified_at: str | None = VERIFIED_AT, requires_registration: bool | None = True,
       requires_real_name: bool | None = None, requires_payment_binding: bool | None = False,
       requires_invitation: bool | None = False, requires_tasks: bool | None = False,
       login_required: bool | None = None, expiration_date: str | None = None, expiry_days: int | None = None,
       activity_end_at: str | None = None, difficulty: str = "medium", risk_note: str | None = None,
       evidence_note: str | None = None, meta: dict[str, Any] | None = None,
       register_url: str | None = None, claim_url: str | None = None, official_docs_url: str | None = None,
       source_url: str | None = None, source_kind: str = "excel_baseline", is_featured: bool = False,
       sort_order: int = 100) -> dict[str, Any]:
    platform = PLATFORM_BY_ID[platform_id]
    row = ROWS.get(row_no) if row_no else None
    source_info = row["信息来源"] if row else ""
    docs = official_docs_url if official_docs_url is not None else first_url(source_info)
    risk = risk_note if risk_note is not None else (row["备注"] if row else "")
    if source_kind == "official_site_clue":
        risk = notes(risk, "仅确认官方入口存在；免费条件与限额尚未逐项核验，展示为待核验，不代表平台承诺。")
    return {
        "id": bid, "model_id": model_id, "provider_id": MODEL_BY_ID.get(model_id, {}).get("provider_id") or platform.get("provider_id"),
        "platform_id": platform_id, "platform_name": platform["name"], "provider_type": platform["provider_type"],
        "resource_type": resource_type, "free_type": free_type, "benefit_subtype": subtype,
        "title": title, "summary": (row["免费额度内容"] if row else ""),
        "quota_amount": quota_amount, "quota_unit": quota_unit,
        "quota_text": quota_text if quota_text is not None else (row["免费额度内容"] if row else ""),
        "quota_period": quota_period if quota_period is not None else (row["额度有效期"] if row else ""),
        "quota_scope": quota_scope,
        "acquisition_method": row["领取方式"] if row else (steps[0] if steps else ""),
        "acquisition_steps": steps or (row_steps(row_no) if row_no else []),
        "register_url": register_url if register_url is not None else (row["官方链接"] if row else platform["register_url"]),
        "claim_url": claim_url if claim_url is not None else (row["官方链接"] if row else platform["claim_url"]),
        "official_docs_url": docs, "source_url": source_url if source_url is not None else source_info,
        "requires_registration": requires_registration, "requires_real_name": requires_real_name,
        "requires_payment_binding": requires_payment_binding, "requires_invitation": requires_invitation,
        "requires_tasks": requires_tasks, "login_required": login_required,
        "expiration_date": expiration_date, "expiry_days": expiry_days, "activity_end_at": activity_end_at,
        "usage_limit": (row["备注"] if row else ""),
        "supported_model_ids": sorted(set(supported if supported is not None else ([model_id] if model_id else []))),
        "verification_level": vlevel, "verification_status": vstatus, "status": status,
        "verified_at": verified_at, "created_at": CREATED_AT, "updated_at": CREATED_AT,
        "source_kind": source_kind, "risk_note": risk,
        "evidence_note": evidence_note if evidence_note is not None else (source_info if source_kind != "excel_baseline" else ""),
        "difficulty": difficulty, "is_featured": 1 if is_featured else 0, "sort_order": sort_order,
        "meta": meta or {},
    }


BENEFITS: list[dict[str, Any]] = []

BENEFITS += [
    mk("zhipu-free-models", 1, title="GLM-4.7-Flash / GLM-4.6V-Flash 免费模型", platform_id="zhipu-bigmodel",
       resource_type="free_api", free_type="permanent_free", subtype="free_models", model_id="glm", supported=["glm"],
       quota_unit="tokens", quota_text=ROWS[1]["免费额度内容"],
       quota_period="免费模型长期有效（有速率限制）",
       quota_scope="GLM-4.7-Flash（200K 上下文）与 GLM-4.6V-Flash 的输入、输出、缓存全部免费",
       steps=["打开智谱 BigModel 开放平台并注册/登录", "按平台要求完成账号与实名设置",
              "在模型列表选择 GLM-4.7-Flash 或 GLM-4.6V-Flash", "创建 API Key 后直接调用；免费模型无需手动领取"],
       requires_registration=True, requires_real_name=None, difficulty="easy", is_featured=True, sort_order=10,
       meta={"free_models": ["GLM-4.7-Flash", "GLM-4.6V-Flash"], "context": "200K"}),
    mk("zhipu-signup-20m", 1, title="新用户注册 2000 万 Tokens（首页横幅口径）", platform_id="zhipu-bigmodel",
       resource_type="registration_bonus", free_type="registration_bonus", subtype="signup_tokens",
       model_id="glm", supported=["glm"], quota_amount=20_000_000, quota_unit="tokens",
       quota_text="官网首页另写“新用户注册得 2000 万 Tokens”（适用模型与规则官方文档未写明）",
       quota_period="官方未写明", quota_scope="仅官网首页横幅口径，适用模型与规则未在官方文档核实",
       steps=["注册智谱开放平台账号", "在官网首页或控制台查看“新用户注册得 2000 万 Tokens”活动状态",
              "确认适用模型、起止时间和领取规则（官方文档未写明）", "以控制台实际到账为准，勿按未证实规则充值"],
       status="pending", vlevel="B", vstatus="partial", verified_at=VERIFIED_AT,
       requires_registration=True, requires_real_name=None, difficulty="medium", sort_order=11,
       evidence_note="仅官网首页横幅表述，规则不完整，暂列待核验", risk_note=ROWS[1]["备注"]),
    mk("kimi-15-voucher", 2, title="新用户 15 元 API 代金券", platform_id="moonshot-api",
       resource_type="free_api", free_type="registration_bonus", subtype="voucher", model_id="kimi", supported=["kimi"],
       quota_amount=15, quota_unit="CNY", quota_period="自发放之日起 3 个月",
       quota_scope="优先于充值余额扣减；不可用于 Kimi K3 高速版，最新模型以控制台为准",
       steps=["用国内手机号注册 Kimi 开放平台", "完成实名认证",
              "系统自动发放 15 元代金券，可在「费用明细」查看", "创建 API Key 调用；代金券用完且余额为 0 时接口会返回 403"],
       requires_registration=True, requires_real_name=True, difficulty="easy", is_featured=True, sort_order=12,
       meta={"voucher_currency": "CNY", "voucher_amount": 15}),
    mk("aliyun-bailian-free", 3, title="新用户每模型约 100 万 Tokens（90 天）", platform_id="aliyun-bailian",
       resource_type="free_api", free_type="new_user_quota", subtype="new_user_tokens",
       model_id="qwen", supported=["qwen"], quota_amount=1_000_000, quota_unit="tokens",
       quota_period="90 天（自开通、模型发布或申请通过之日起，以较晚者为准）",
       quota_scope="每个模型约 100 万 Token，各模型额度独立不互通；仅限华北 2（北京）地域",
       steps=["注册阿里云账号并完成实名认证（同一实名主体限领一次）", "首次开通阿里云百炼，通常 2 小时内发放额度",
              "在模型广场确认目标模型额度并创建 API Key", "仅用于实时推理；按需手动开启「免费额度用完即停」"],
       requires_registration=True, requires_real_name=True, difficulty="medium", is_featured=True, sort_order=13,
       meta={"free_quota": "1,000,000 tokens / model", "region": "cn-beijing", "claimed_once_per_identity": True}),
    mk("baidu-qianfan-free", 4, title="17 个指定模型各 100 万 Tokens（3 个月）", platform_id="baidu-qianfan",
       resource_type="free_api", free_type="new_user_quota", subtype="new_user_tokens",
       model_id="ernie", supported=["ernie", "deepseek", "kimi", "qwen"], quota_amount=1_000_000,
       quota_unit="tokens", quota_period="3 个月", quota_scope="17 个指定模型各 100 万，合计 1700 万；仅抵扣预置模型在线推理",
       steps=["访问百度智能云千帆平台并登录", "同意用户协议并完成实名认证",
              "自动开通并发放 17 个指定模型各 100 万 Tokens", "在模型版本详情页查看剩余额度，仅用于在线推理"],
       requires_registration=True, requires_real_name=True, difficulty="easy", is_featured=True, sort_order=14,
       meta={"model_count": 17, "total_tokens": 17_000_000, "rule_effective": "2025-10-24",
             "example_models": ["ERNIE-4.5-Turbo", "ERNIE-X1-Turbo", "DeepSeek-R1/V3/V3.1", "Kimi-K2-Instruct", "Qwen3 系列"]}),
    mk("volcano-ark-free", 5, title="豆包等模型免费推理额度（安心体验模式）", platform_id="volcano-ark",
       resource_type="free_api", free_type="free_tier", subtype="free_tokens", model_id="doubao", supported=["doubao"],
       quota_amount=500_000, quota_unit="tokens", quota_period="官方未写明",
       quota_scope="每个模型各有一份免费推理额度（官方以 50 万 Token 为例）；安心体验模式下额度用完即停",
       steps=["注册火山引擎账号并完成实名认证", "进入火山方舟控制台「开通管理」页",
              "为尚未开通过模型服务的新用户开启「安心体验模式」", "开通目标模型服务后调用；该模式关闭后无法重新开启"],
       requires_registration=True, requires_real_name=True, difficulty="medium", is_featured=True, sort_order=15,
       meta={"safe_experience_mode": True, "example_quota_tokens": 500_000}),
    mk("iflytek-spark-free", 6, title="Spark Lite 免费 + 新用户免费包", platform_id="iflytek-spark",
       resource_type="free_api", free_type="free_tier", subtype="free_package", model_id="spark", supported=["spark"],
       quota_amount=200_000, quota_unit="tokens", quota_period="官方页面未写明",
       quota_scope="Spark Lite 免费；免费包：个人认证 20 万 Tokens（20 路并发），企业认证 100 万 Tokens（40 路并发）",
       steps=["访问讯飞星火开放平台并登录", "完成个人认证或企业认证",
              "在星火产品页点击「领取」免费包", "按认证主体获得 20 万/100 万 Tokens 后创建 API Key 调用"],
       requires_registration=True, requires_real_name=True, requires_tasks=True, difficulty="easy", sort_order=16,
       meta={"tiers": [{"name": "个人认证", "tokens": 200_000, "concurrency": 20}, {"name": "企业认证", "tokens": 1_000_000, "concurrency": 40}]}),
    mk("siliconflow-free-models", 7, title="指定免费模型长期可调用", platform_id="siliconflow",
       resource_type="free_api", free_type="permanent_free", subtype="free_models",
       model_id="glm", supported=["glm", "hunyuan"], quota_unit="tokens", quota_period="免费模型长期有效",
       quota_scope="GLM-Z1-9B-0414、Hunyuan-MT-7B、PaddleOCR-VL-1.5、bge-m3、bge-reranker-v2-m3、Kolors、SenseVoiceSmall 等",
       steps=["注册硅基流动账号并完成实名认证", "在模型广场筛选「免费」模型并确认当前定价",
              "创建 API Key 后直接调用", "新用户赠金金额以账户实际到账为准"],
       requires_registration=True, requires_real_name=True, difficulty="medium", is_featured=True, sort_order=17,
       meta={"free_models": ["GLM-Z1-9B-0414", "Hunyuan-MT-7B", "PaddleOCR-VL-1.5", "bge-m3", "bge-reranker-v2-m3", "Kolors", "SenseVoiceSmall"]}),
    mk("siliconflow-signup-credit", 7, title="新用户注册赠送额度（金额待核实）", platform_id="siliconflow",
       resource_type="registration_bonus", free_type="registration_bonus", subtype="signup_credit",
       model_id=None, supported=["glm", "hunyuan"], quota_unit="CNY", quota_period="官方未写明",
       quota_text="官方称新用户通常另有注册赠送额度；网传“14 元”“实名送 16 元券（至 2026-12-31）”未在官方页面核实到",
       quota_scope="金额、使用范围与有效期均未核实",
       steps=["注册硅基流动账号并完成实名认证", "在费用/余额页面查看是否有实际到账的赠送额度",
              "不要依据网传金额充值或预期到账", "以控制台实际显示为准"],
       status="pending", vlevel="C", vstatus="pending", verified_at=None,
       requires_registration=True, requires_real_name=True, difficulty="medium", sort_order=18,
       evidence_note="仅官方“通常另有注册赠送额度”的概括表述；具体金额未核实", risk_note=ROWS[7]["备注"]),
    mk("modelscope-daily-api", 8, title="每日 2000 次免费 API-Inference", platform_id="modelscope",
       resource_type="free_api", free_type="daily_free_quota", subtype="daily_calls",
       model_id="qwen", supported=["qwen", "deepseek", "glm", "minimax"], quota_amount=2000,
       quota_unit="requests/day", quota_period="每日刷新",
       quota_scope="每日 2000 次免费 API-Inference，覆盖 Qwen、DeepSeek、GLM、MiniMax 等",
       steps=["注册魔搭 ModelScope 账号并绑定阿里云账号", "在个人中心获取 SDK Token",
              "通过 API-Inference 调用支持的模型", "每天额度刷新；仅限个人非商业用途，避免高并发依赖"],
       requires_registration=True, requires_real_name=True, difficulty="easy", is_featured=True, sort_order=19,
       meta={"daily_limit": 2000, "non_commercial_only": True}),
    mk("tencent-tokenhub-free", 9, title="TokenHub 每个模型 100 万 Tokens 新用户免费体验", platform_id="tencent-tokenhub",
       resource_type="free_api", free_type="new_user_quota", subtype="new_user_tokens",
       model_id="hunyuan", supported=["hunyuan"], quota_amount=1_000_000, quota_unit="tokens",
       quota_period="1 年（社区文章另有 90 天说法，以控制台为准）",
       quota_scope="语言模型每个 100 万 Tokens；多模态理解模型 100 万；图像/视频/3D 另有免费包",
       steps=["注册/登录腾讯云并完成实名认证", "进入 TokenHub 控制台「模型广场」",
              "点击「新用户福利免费体验」，或首次调用时自动领取", "每个账号每个模型仅限领取一次；有效期以控制台为准"],
       requires_registration=True, requires_real_name=True, requires_tasks=True, difficulty="medium", sort_order=20,
       meta={"per_model_tokens": 1_000_000, "validity_claimed": "1 年（控制台为准）"}),
    mk("scnet-new-user", 10, title="新用户 1000 万 Tokens + 200 卡时 + 500G 存储", platform_id="scnet",
       resource_type="free_api", free_type="new_user_quota", subtype="new_user_bundle",
       model_id=None, supported=[], quota_amount=10_000_000, quota_unit="tokens", quota_period="官方未写明",
       quota_scope="另含 200 卡时算力、500G 存储；Tokens 与算力为不同资源，不直接相加",
       steps=["注册国家超算互联网账号", "下载并登录客户端", "在「新人专享」入口领取 1000 万 Tokens 等新人权益",
              "Tokens 用完会自动扣减现金余额，不想付费请提前停止使用"],
       requires_registration=True, requires_real_name=None, requires_tasks=True, difficulty="medium", sort_order=21,
       meta={"compute_card_hours": 200, "storage_gb": 500, "auto_charge_warning": True}),
    mk("scnet-double11", 10, title="双十一 1 亿 Tokens（首期 GLM-5.3-Flash）", platform_id="scnet",
       resource_type="free_api", free_type="limited_time_activity", subtype="activity_tokens",
       model_id="glm", supported=["glm"], quota_amount=100_000_000, quota_unit="tokens",
       quota_period="到账后 30 天", activity_end_at="2026-12-31T23:59:00+08:00",
       quota_scope="每个新账号限领 1 次，首期默认发放 GLM-5.3-Flash 额度",
       steps=["注册国家超算互联网新账号（每个新账号限领 1 次）", "下载并登录客户端",
              "进入双十一活动页领取 1 亿 Tokens", "额度到账后 30 天内使用；活动至 2026-12-31 23:59 截止"],
       requires_registration=True, requires_real_name=None, requires_tasks=True, difficulty="medium",
       is_featured=True, sort_order=22,
       register_url="https://www.scnet.cn/home/subject/double11/index.html",
       claim_url="https://www.scnet.cn/home/subject/double11/index.html",
       meta={"first_model": "GLM-5.3-Flash", "limited_one_per_new_account": True, "activity_end": "2026-12-31T23:59:00+08:00"}),
    mk("ctyun-xiyang-free", 11, title="每模型 2500 万 Tokens（14 天）", platform_id="ctyun",
       resource_type="free_api", free_type="new_user_quota", subtype="new_user_tokens",
       model_id=None, supported=[], quota_amount=25_000_000, quota_unit="tokens",
       quota_period="自首次调用之日起 14 天",
       quota_scope="每个模型 2500 万 Tokens；具体模型清单以平台展示为准",
       steps=["登录天翼云并完成实名认证", "进入「息壤模型推理服务控制台」→「模型广场」",
              "领取每个模型 2500 万 Tokens", "首次调用起 14 天内使用；额度用完或到期后需开通付费"],
       requires_registration=True, requires_real_name=True, difficulty="medium", is_featured=True, sort_order=23,
       meta={"per_model_tokens": 25_000_000, "validity_days": 14}),
]

BENEFITS += [
    mk("deepseek-official-api", 12, title="官方 API 注册赠送额度（未核实）", platform_id="deepseek-platform",
       resource_type="no_verified_quota", free_type="none_verified", subtype="official_pending",
       model_id="deepseek", supported=["deepseek"], quota_unit="", quota_period="不适用",
       steps=["打开 DeepSeek 开放平台并注册/登录", "查看账户余额页是否显示赠送余额（官方未公布固定注册赠送）",
              "如需使用 API，请按需充值并创建 API Key", "网页/App 聊天免费属于另一项服务，请勿混淆"],
       status="pending", vlevel="C", vstatus="pending", verified_at=None,
       requires_registration=True, requires_real_name=None, difficulty="easy", sort_order=30,
       evidence_note="官方未公布注册赠送额度；网传 500 万 Tokens、10 元均无官方出处",
       risk_note=ROWS[12]["备注"]),
    mk("deepseek-web-chat", 12, title="DeepSeek 网页端 / App 免费聊天", platform_id="deepseek-chat",
       resource_type="free_trial", free_type="web_chat_free", subtype="web_chat",
       model_id="deepseek", supported=["deepseek"], quota_unit="tokens",
       quota_text="网页和 App 聊天免费但有用量配额", quota_period="以页面当前规则为准",
       quota_scope="网页/App 对话；API 调用不包含在本条目内",
       steps=["打开 chat.deepseek.com 或下载 DeepSeek App", "注册并登录",
              "直接开始对话；免费使用但可能有用量配额", "如用于 API 调用，请前往开放平台另行查看"],
       status="active", vlevel="B", vstatus="partial", verified_at=VERIFIED_AT,
       requires_registration=True, login_required=True, requires_real_name=None, requires_payment_binding=False,
       requires_tasks=False, difficulty="easy", is_featured=True, sort_order=31,
       official_docs_url="https://chat.deepseek.com", source_url="https://platform.deepseek.com",
       evidence_note="用户 Excel 备注：网页和 App 聊天免费但有用量配额；未逐项实测当前登录/限额规则",
       risk_note="网页/App 免费聊天不代表 API 免费；官方注册赠送额度见另一条待核验记录。"),
    mk("minimax-official-api", 13, title="官方 API 新用户额度（未公示）", platform_id="minimax-platform",
       resource_type="no_verified_quota", free_type="none_verified", subtype="official_pending",
       model_id="minimax", supported=["minimax"], quota_unit="", quota_period="不适用",
       steps=["注册/登录 MiniMax 开放平台", "在「钱包账户」页面查看实际可用额度",
              "未订阅用户可先用平台显示的免费额度试用", "网传注册送 15 元 / 1000 积分未获官方证实，勿轻信"],
       status="pending", vlevel="C", vstatus="pending", verified_at=None,
       requires_registration=True, difficulty="easy", sort_order=32,
       evidence_note="官方未公示固定新用户额度；只有未订阅用户可先用免费额度尝试的概括说明",
       risk_note=ROWS[13]["备注"]),
    mk("minimax-web-chat", None, title="MiniMax 海螺 AI 网页 / App（待核验）", platform_id="hailuoai",
       resource_type="free_trial", free_type="web_chat_free", subtype="web_chat_pending",
       model_id="minimax", supported=["minimax"], quota_unit="tokens",
       quota_text="官方入口线索；免费范围、登录要求与用量限额待核验", quota_period="待核验",
       quota_scope="官方对话产品入口，未逐项实测",
       steps=["打开 MiniMax 海螺 AI 官方入口", "注册/登录后进入对话页面", "具体免费范围与限额以页面实际显示为准"],
       status="pending", vlevel="C", vstatus="pending", verified_at=None,
       requires_registration=True, login_required=True, requires_real_name=None, difficulty="easy", sort_order=33,
       source_kind="official_site_clue", official_docs_url="https://hailuoai.com", source_url="https://www.minimaxi.com",
       evidence_note="官方站点入口线索，未逐项核验免费条件与限额"),
    mk("stepfun-step-plan", 14, title="Step Plan 免费体验（已结束）", platform_id="stepfun-platform",
       resource_type="free_trial", free_type="limited_time_activity", subtype="expired_activity",
       model_id="stepfun", supported=["stepfun"], quota_unit="days", quota_period="不适用",
       quota_text="曾为登录送 15 天、首次调用再送 15 天", activity_end_at="2026-08-24T23:59:59+08:00",
       steps=["原活动：登录 Step Plan 送 15 天", "首次调用再送 15 天",
              "活动已于 2026-08-24 结束", "请关注阶跃星辰开放平台的新活动，不要依据旧攻略操作"],
       status="expired", vlevel="C", vstatus="expired", verified_at=VERIFIED_AT,
       requires_registration=False, requires_real_name=False, requires_payment_binding=False,
       requires_tasks=False, difficulty="easy", sort_order=34,
       evidence_note="国际站条款写明活动于 2026-08-24 结束；第三方 2026-12-11 标注福利已结束",
       risk_note="福利已失效，请勿相信仍然可领的旧截图或攻略。"),
    mk("jdcloud-ai-pending", 15, title="京东云 AI 新用户额度（第三方说法，未核实）", platform_id="jdcloud-ai",
       resource_type="no_verified_quota", free_type="none_verified", subtype="official_pending",
       model_id=None, supported=[], quota_unit="tokens", quota_period="未核实",
       quota_text="第三方称新用户每模型 50 万 Token、合计超 500 万，未在官方文档核实到",
       quota_scope="第三方说法，官方文档未确认",
       steps=["登录京东云账号", "进入 AI 平台查看是否有新用户额度（第三方信息未核实）", "以控制台实际展示为准"],
       status="pending", vlevel="C", vstatus="pending", verified_at=None,
       requires_registration=True, difficulty="easy", sort_order=35,
       evidence_note="第三方说法未获官方文档证实；链接为京东云 AI 文档页"),
]


def web_pending(bid: str, platform_id: str, model_id: str, title: str, claim_url: str, sort_order: int) -> dict[str, Any]:
    return mk(bid, None, title=title, platform_id=platform_id, resource_type="free_trial",
              free_type="web_chat_free", subtype="web_chat_pending", model_id=model_id, supported=[model_id],
              quota_unit="tokens", quota_text="官方入口线索；免费范围、登录要求与用量限额待核验", quota_period="待核验",
              quota_scope="官方对话产品入口，未逐项实测",
              steps=["打开官方入口并注册/登录", "进入网页或 App 对话界面", "具体免费范围、限额与是否需要实名以页面实时规则为准"],
              status="pending", vlevel="C", vstatus="pending", verified_at=None,
              requires_registration=True, login_required=True, requires_real_name=None,
              difficulty="easy", sort_order=sort_order, source_kind="official_site_clue",
              official_docs_url=claim_url, source_url=claim_url,
              evidence_note="官方站点入口线索，未逐项核验免费条件与限额")


BENEFITS += [
    web_pending("qwen-web-chat", "tongyi", "qwen", "通义千问官方网页 / App 体验（待核验）", "https://www.tongyi.com", 40),
    web_pending("kimi-web-chat", "kimi-chat", "kimi", "Kimi 智能助手官方体验（待核验）", "https://www.kimi.com", 41),
    web_pending("glm-web-chat", "chatglm", "glm", "智谱清言官方体验（待核验）", "https://chatglm.cn", 42),
    web_pending("doubao-web-chat", "doubao-chat", "doubao", "豆包官方网页 / App 体验（待核验）", "https://www.doubao.com", 43),
    web_pending("hunyuan-web-chat", "yuanbao", "hunyuan", "腾讯元宝官方体验（待核验）", "https://yuanbao.tencent.com", 44),
    web_pending("ernie-web-chat", "yiyan", "ernie", "文心一言官方体验（待核验）", "https://yiyan.baidu.com", 45),
    web_pending("spark-web-chat", "xinghuo-chat", "spark", "讯飞星火官方体验（待核验）", "https://xinghuo.xfyun.cn", 46),
]


def _tool_benefit(row_no: int, bid: str, platform_id: str) -> dict[str, Any]:
    row = ROWS[row_no]
    level = "B" if row["核实等级"] == "B" else "A"
    return mk(bid, row_no, title=f"{row['名称']}（开源工具 / 清单，不提供额度）", platform_id=platform_id,
              resource_type="open_source_tool", free_type="tool_no_quota", subtype="open_source_tool",
              model_id=None, supported=[], quota_unit="", quota_text=row["免费额度内容"], quota_period="不适用",
              steps=["阅读项目 README 或清单说明", "准备自己的各平台 API Key，并只保存在本地或环境变量中",
                     "自行部署工具或按清单访问各平台；工具本身不提供免费额度"],
              status="active", vlevel=level, vstatus="verified" if level == "A" else "partial", verified_at=VERIFIED_AT,
              requires_registration=False, requires_real_name=False, requires_payment_binding=False,
              requires_invitation=False, requires_tasks=False, difficulty="medium", sort_order=60 + row_no,
              risk_note=notes(row["备注"], "本条目是开源工具/清单，不提供免费额度，也不代表对第三方项目的安全背书。"),
              evidence_note="许可证、维护状态与功能描述来自用户 Excel 备注（核实日期 2026-12-17）")


BENEFITS += [
    _tool_benefit(16, "tool-freellmapi", "tool-freellmapi"),
    _tool_benefit(17, "tool-new-api", "tool-new-api"),
    _tool_benefit(18, "tool-one-api", "tool-one-api"),
    _tool_benefit(19, "tool-gpt-load", "tool-gpt-load"),
    _tool_benefit(20, "tool-litellm", "tool-litellm"),
    _tool_benefit(21, "tool-uni-api", "tool-uni-api"),
    _tool_benefit(22, "tool-awesome-free-llm-api", "tool-awesome-free-llm-api"),
]

BENEFIT_BY_ID = {b["id"]: b for b in BENEFITS}

ACTIVITIES = [
    {
        "id": "activity-scnet-double11", "title": "国家超算互联网双十一 1 亿 Tokens 活动",
        "platform_id": "scnet", "benefit_id": "scnet-double11", "activity_type": "limited_time",
        "starts_at": "2026-11-06T00:00:00+08:00", "ends_at": "2026-12-31T23:59:00+08:00",
        "description": "每个新账号限领 1 次，首期默认发放 GLM-5.3-Flash 额度，Tokens 到账后 30 天内有效。",
        "claim_url": "https://www.scnet.cn/home/subject/double11/index.html",
        "source_url": first_url(ROWS[10]["信息来源"]),
    },
    {
        "id": "activity-tokenhub-intl", "title": "TokenHub 新用户免费体验（文档期至 2026-12-31）",
        "platform_id": "tencent-tokenhub", "benefit_id": "tencent-tokenhub-free", "activity_type": "limited_time",
        "starts_at": None, "ends_at": "2026-12-31T23:59:00+08:00",
        "description": "腾讯云国际站文档写本期免费体验至 2026-12-31；与 1 年有效期的说法是否冲突，以控制台为准。",
        "claim_url": "https://cloud.tencent.com/product/tokenhub",
        "source_url": first_url(ROWS[9]["信息来源"]),
    },
    {
        "id": "activity-stepfun-plan", "title": "阶跃星辰 Step Plan 免费体验",
        "platform_id": "stepfun-platform", "benefit_id": "stepfun-step-plan", "activity_type": "ended",
        "starts_at": None, "ends_at": "2026-08-24T23:59:59+08:00",
        "description": "登录送 15 天、首次调用再送 15 天的 Step Plan 免费体验已结束。",
        "claim_url": "https://platform.stepfun.com",
        "source_url": first_url(ROWS[14]["信息来源"]),
    },
    {
        "id": "activity-ctyun-spring", "title": "天翼云息壤集中活动（已结束）",
        "platform_id": "ctyun", "benefit_id": "ctyun-xiyang-free", "activity_type": "ended",
        "starts_at": None, "ends_at": "2026-03-01T23:59:59+08:00",
        "description": "用户表格备注：2026-03-01 前的集中活动已结束，当前页面展示的每模型额度以领取页为准。",
        "claim_url": "https://www.ctyun.cn",
        "source_url": first_url(ROWS[11]["信息来源"]),
    },
]

CHANGE_LOGS = [
    {
        "benefit_id": None, "platform_id": None, "change_type": "baseline",
        "title": "免费额度数据库基线建立", "summary": "从用户提供的《国产AI大模型免费额度汇总》导入 22 条线索，保留 A/B/C 核实等级与来源；开源工具单列，不计入有效福利。",
        "old_value": "", "new_value": "22 条原始线索；35 条结构化条目（含拆分与待核验官方入口）",
        "source_url": "", "source_kind": "excel_baseline", "occurred_at": VERIFIED_AT,
    },
    {
        "benefit_id": "baidu-qianfan-free", "platform_id": "baidu-qianfan", "change_type": "policy_effective",
        "title": "百度千帆新用户免费额度规则开始执行",
        "summary": "17 个指定模型各 100 万 Tokens，有效期 3 个月；仅抵扣预置模型在线推理，不抵扣批量推理。",
        "old_value": "", "new_value": "17 个指定模型 × 100 万 Tokens / 3 个月",
        "source_url": first_url(ROWS[4]["信息来源"]), "source_kind": "excel_baseline",
        "occurred_at": "2025-10-24T00:00:00+08:00",
    },
    {
        "benefit_id": "scnet-double11", "platform_id": "scnet", "change_type": "activity_started",
        "title": "国家超算互联网双十一 1 亿 Tokens 活动开始",
        "summary": "活动期为 2026-11-06 至 2026-12-31 23:59，每个新账号限领 1 次，首期发放 GLM-5.3-Flash 额度，到账后 30 天有效。",
        "old_value": "", "new_value": "1 亿 Tokens 限时活动",
        "source_url": first_url(ROWS[10]["信息来源"]), "source_kind": "excel_baseline",
        "occurred_at": "2026-11-06T00:00:00+08:00",
    },
    {
        "benefit_id": "stepfun-step-plan", "platform_id": "stepfun-platform", "change_type": "activity_ended",
        "title": "阶跃星辰 Step Plan 免费体验结束",
        "summary": "Step Plan 的登录送 15 天、首次调用再送 15 天福利于 2026-08-24 结束，旧攻略不再适用。",
        "old_value": "登录送 15 天 + 首调送 15 天", "new_value": "已失效",
        "source_url": first_url(ROWS[14]["信息来源"]), "source_kind": "excel_baseline",
        "occurred_at": "2026-08-24T23:59:59+08:00",
    },
    {
        "benefit_id": "ctyun-xiyang-free", "platform_id": "ctyun", "change_type": "activity_ended",
        "title": "天翼云息壤 2026-03-01 前集中活动结束",
        "summary": "用户表格备注：2026-03-01 前的集中活动已结束；页面展示的每模型 2500 万 Tokens / 14 天规则以领取页为准。",
        "old_value": "集中活动", "new_value": "活动已结束；常规额度页面仍在",
        "source_url": first_url(ROWS[11]["信息来源"]), "source_kind": "excel_baseline",
        "occurred_at": "2026-03-01T23:59:59+08:00",
    },
    {
        "benefit_id": None, "platform_id": None, "change_type": "resource_retired",
        "title": "腾讯混元旧平台停服，旧混元 Lite 免费额度终止",
        "summary": "开源项目 awesome-free-llm-api 记录：旧混元平台于 2026-09-30 停服，hunyuan-lite 免费额度随之结束；新用户可查看 TokenHub 条目。",
        "old_value": "旧混元平台 / hunyuan-lite 免费", "new_value": "平台停服，迁移至 TokenHub（新平台规则以控制台为准）",
        "source_url": "https://github.com/peter123023/awesome-free-llm-api", "source_kind": "open_source_research",
        "occurred_at": "2026-09-30T00:00:00+08:00",
    },
    {
        "benefit_id": "siliconflow-signup-credit", "platform_id": "siliconflow", "change_type": "verification_note",
        "title": "硅基流动新用户赠金金额暂无法确认",
        "summary": "官方仅称新用户通常另有注册赠送额度；网传 14 元、实名送 16 元券至 2026-12-31 未在官方页面证实。",
        "old_value": "网传 14 元 / 16 元券", "new_value": "待核验（不纳入有效福利）",
        "source_url": first_url(ROWS[7]["信息来源"]), "source_kind": "excel_baseline",
        "occurred_at": VERIFIED_AT,
    },
    {
        "benefit_id": "deepseek-official-api", "platform_id": "deepseek-platform", "change_type": "verification_note",
        "title": "DeepSeek 官方注册赠送额度未获证实",
        "summary": "官方未公布固定注册赠送额度；网传 500 万 Tokens、10 元没有官方出处。网页/App 聊天免费是另一项服务。",
        "old_value": "网传 500 万 Tokens / 10 元", "new_value": "待核验（不纳入有效福利）",
        "source_url": first_url(ROWS[12]["信息来源"]), "source_kind": "excel_baseline",
        "occurred_at": VERIFIED_AT,
    },
]


def _insert(conn, table: str, data: dict[str, Any], json_fields: tuple[str, ...] = ()) -> None:
    cols = list(data.keys())
    vals = []
    for c in cols:
        v = data[c]
        if c in json_fields:
            v = json_dump(v)
        elif isinstance(v, bool):
            v = int(v)
        vals.append(v)
    placeholders = ",".join("?" for _ in cols)
    conn.execute(f"INSERT INTO {table} ({','.join(cols)}) VALUES ({placeholders})", vals)


def seed_database(reset: bool = True, path: str | Path | None = None) -> dict[str, int]:
    if reset:
        reset_db(path)
    else:
        init_db(path)
    conn = connect(path)
    try:
        for pid, name, name_en, url, desc in PROVIDERS:
            _insert(conn, "providers", {"id": pid, "name": name, "name_en": name_en, "country": "CN",
                                         "official_url": url, "description": desc, "created_at": CREATED_AT, "updated_at": CREATED_AT})
        for m in MODELS:
            _insert(conn, "models", {**m, "is_domestic": 1, "created_at": CREATED_AT, "updated_at": CREATED_AT},
                    json_fields=("capabilities", "tags"))
        for p in PLATFORMS:
            _insert(conn, "platforms", {**p, "name_en": p.get("name_en") or p["name"], "created_at": CREATED_AT, "updated_at": CREATED_AT})
        reference = date.fromisoformat(BASELINE_DATE)
        for b in BENEFITS:
            quality, breakdown = compute_quality(b, PLATFORM_BY_ID.get(b["platform_id"]), reference_date=reference)
            record = {**b, "quality_score": quality, "quality_breakdown": breakdown}
            _insert(conn, "free_benefits", record, json_fields=(
                "acquisition_steps", "supported_model_ids", "quality_breakdown", "meta"))
            for mid in b["supported_model_ids"]:
                conn.execute("INSERT OR IGNORE INTO benefit_models (benefit_id, model_id) VALUES (?, ?)", (b["id"], mid))
            # one guide per benefit, sourced from the same evidence
            conditions = notes(
                b["acquisition_method"],
                "需注册" if b["requires_registration"] else "",
                "需实名" if b["requires_real_name"] else "",
                "需完成任务/领取" if b["requires_tasks"] else "",
                "需邀请" if b["requires_invitation"] else "",
                "需绑卡" if b["requires_payment_binding"] else "",
            )
            _insert(conn, "claim_guides", {
                "id": "guide-" + b["id"], "benefit_id": b["id"], "platform_id": b["platform_id"],
                "title": f"{b['platform_name']} · {b['title']} 领取攻略",
                "steps": b["acquisition_steps"], "conditions": conditions, "quota_summary": b["quota_text"],
                "validity": b["quota_period"], "cautions": notes(b["risk_note"], b["evidence_note"]),
                "claim_url": b["claim_url"], "official_url": PLATFORM_BY_ID[b["platform_id"]]["official_url"],
                "evidence_url": b["official_docs_url"] or b["source_url"], "verified_at": b["verified_at"],
                "created_at": CREATED_AT, "updated_at": CREATED_AT,
            }, json_fields=("steps",))
            _insert(conn, "verification_records", {
                "benefit_id": b["id"], "level": b["verification_level"], "status": b["verification_status"],
                "verified_at": b["verified_at"], "evidence_url": b["official_docs_url"] or b["source_url"],
                "note": notes(b["evidence_note"], b["risk_note"]), "created_at": CREATED_AT,
            })
        for a in ACTIVITIES:
            _insert(conn, "activities", {**a, "created_at": CREATED_AT, "updated_at": CREATED_AT})
        for c in CHANGE_LOGS:
            _insert(conn, "change_logs", {**c, "created_at": CREATED_AT})
        conn.commit()
        # Technical profiles and leaderboard source metadata are seeded through
        # their own idempotent helpers (they skip already-populated tables).
        ensure_profile_seed(str(path) if path else None)
        ensure_leaderboard_seed(str(path) if path else None)
        counts = {}
        for table in ("providers", "models", "platforms", "free_benefits", "claim_guides", "activities",
                      "verification_records", "change_logs", "model_profiles", "leaderboard_sources"):
            counts[table] = conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
        return counts
    finally:
        conn.close()


if __name__ == "__main__":
    print(seed_database())
