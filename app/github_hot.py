# -*- coding: utf-8 -*-
"""GitHub 开源热度参考（手动快照，只读）。

2026-12-21 用 GitHub Search API 核对：每家选一个官方 GitHub 组织下的代表仓库，
取该仓库当时的 Star 数。没有开源模型仓库的厂商用官方 SDK / 同源团队仓库，并在
note 里注明。Star 只代表开源社区的关注度，不是模型能力评测，也不参与站内关注度
公式或福利数量统计；更新时整体替换本文件的快照日期与数值即可。
"""

GITHUB_SNAPSHOT_DATE = "2026-12-21"

GITHUB_NOTE = (
    "GitHub Star 为 2026-12-21 快照，仅反映开源社区关注度，不代表模型能力、"
    "免费福利或本站站内关注度；仓库为官方 GitHub 组织下的代表仓库（非模型评测结果）。"
)

GITHUB_HOT: dict[str, dict[str, object]] = {
    "deepseek": {"repo": "deepseek-ai/DeepSeek-V3", "stars": 105049},
    "glm": {"repo": "zai-org/ChatGLM-6B", "stars": 40794},
    "qwen": {"repo": "QwenLM/Qwen3", "stars": 27830},
    "hunyuan": {"repo": "Tencent-Hunyuan/Hunyuan3D-2", "stars": 15988},
    "minimax": {"repo": "MiniMax-AI/MiniMax-H3", "stars": 12862},
    "kimi": {"repo": "MoonshotAI/Kimi-K2", "stars": 11120},
    "ernie": {"repo": "PaddlePaddle/ERNIE", "stars": 7747},
    "stepfun": {"repo": "stepfun-ai/Step-Video-T2V", "stars": 3187},
    "mimo": {"repo": "XiaomiMiMo/MiMo", "stars": 2423},
    "doubao": {"repo": "ByteDance-Seed/Seed1.5-VL", "stars": 1591, "note": "字节 Seed 官方开源模型仓库"},
    "spark": {"repo": "iflytek/spark-ai-python", "stars": 305, "note": "官方 SDK 仓库"},
}
