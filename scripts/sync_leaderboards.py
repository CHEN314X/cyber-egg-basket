#!/usr/bin/env python3
"""手动同步或回滚大模型排行榜快照。

示例：
    python scripts/sync_leaderboards.py --source aa
    python scripts/sync_leaderboards.py --source aa --html .research/aa_embed_full.html
    python scripts/sync_leaderboards.py --rollback 3
    python scripts/sync_leaderboards.py --status

脚本只写入 EGG_DB_PATH 指定的数据库；成功或失败都会留下同步日志。
外部网页不可用时退出码为 1，但不会破坏上一份成功快照。
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import database  # noqa: E402
from app.config import db_path  # noqa: E402
from app.leaderboard import (  # noqa: E402
    LEADERBOARD_SOURCES,
    ensure_leaderboard_seed,
    get_leaderboard,
    rollback_snapshot,
    sync_source,
)


def _print_json(value: object) -> None:
    print(json.dumps(value, ensure_ascii=False, indent=2))


def main(argv: list[str] | None = None) -> int:
    source_ids = [source["id"] for source in LEADERBOARD_SOURCES]
    parser = argparse.ArgumentParser(description="同步/回滚 AI 模型排行榜快照")
    parser.add_argument("--source", default="aa", choices=source_ids, help="榜单来源，默认 aa")
    parser.add_argument("--html", type=Path, help="用本地 HTML 代替联网抓取（离线演示/测试）")
    parser.add_argument("--timeout", type=float, default=45.0, help="抓取超时秒数，默认 45")
    parser.add_argument("--rollback", type=int, metavar="SNAPSHOT_ID", help="把历史快照恢复为当前榜单")
    parser.add_argument("--status", action="store_true", help="只查看当前榜单状态，不执行同步")
    parser.add_argument("--json", action="store_true", help="仅输出 JSON（便于自动化）")
    args = parser.parse_args(argv)

    database.init_db(db_path())
    ensure_leaderboard_seed()
    if args.rollback is not None:
        result = rollback_snapshot(args.rollback, admin_key="cli")
        if args.json:
            _print_json(result)
        else:
            print(("成功: " if result.get("ok") else "失败: ") + str(result.get("message", "")))
        return 0 if result.get("ok") else 1

    if args.status:
        data = get_leaderboard(args.source)
        if args.json:
            _print_json(data)
        else:
            current = data.get("current") or {}
            entry_count = current.get("entry_count", 0)
            print(f"{args.source}: {data.get('status')} · 当前快照 {current.get('snapshot_id', '无')} · {entry_count} 条")
        return 0

    html = None
    if args.html:
        try:
            html = args.html.read_text(encoding="utf-8", errors="replace")
        except OSError as exc:
            print(f"无法读取 HTML 文件: {exc}", file=sys.stderr)
            return 2
    result = sync_source(args.source, html=html, action="cli", timeout=args.timeout)
    if args.json:
        _print_json(result)
    else:
        status = "成功" if result.get("ok") else "失败"
        print(f"{status}: {result.get('message', '')}")
        if result.get("snapshot_id"):
            print(f"快照 ID: {result['snapshot_id']} · 新增 {result.get('added', 0)} · 移出 {result.get('removed', 0)}")
    return 0 if result.get("ok") else 1


if __name__ == "__main__":
    raise SystemExit(main())
