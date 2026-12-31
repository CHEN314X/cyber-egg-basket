"""Export the provided Excel workbook to a JSON baseline.

Run with an interpreter that has openpyxl (e.g. the bundled DSH Python):

    python scripts/export_excel.py "D:\path\to\国产AI大模型免费额度汇总.xlsx"
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SRC = ROOT / "examples" / "国产AI大模型免费额度汇总.xlsx"  # 默认示例路径，也可命令行传入 Excel 路径


def main() -> None:
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC
    wb = openpyxl.load_workbook(src, data_only=True)
    ws = wb.active
    headers = [c.value for c in ws[1]]
    rows = []
    for r in ws.iter_rows(min_row=2, values_only=True):
        if not any(r):
            continue
        rows.append({headers[i]: (str(r[i]) if r[i] is not None else "") for i in range(len(headers))})
    out = {"sheet": ws.title, "headers": headers, "rows": rows}
    target = ROOT / "data" / "source_excel.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("rows", len(rows), "headers", headers)
    for i, row in enumerate(rows, 1):
        print(i, row.get(headers[0]), row.get(headers[2]), "|", row.get(headers[7]), "|", row.get(headers[8]))


if __name__ == "__main__":
    main()
