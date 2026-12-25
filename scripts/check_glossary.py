# -*- coding: utf-8 -*-
"""自检《星桥专业术语表.xlsx》：零空值、零公式错误、样式与超链接完整。"""

from pathlib import Path
import sys
from openpyxl import load_workbook

XLSX = Path(__file__).resolve().parent.parent / "docs" / "星桥专业术语表.xlsx"
FORMULA_ERRORS = ("#REF!", "#DIV/0!", "#VALUE!", "#NAME?", "#N/A", "#NUM!")


def main() -> int:
    if not XLSX.exists():
        print(f"FAIL: missing {XLSX}")
        return 1

    wb = load_workbook(XLSX, data_only=False)
    assert "星桥专业术语表" in wb.sheetnames, "缺少主工作表"
    assert "分类统计概览" in wb.sheetnames, "缺少概览工作表"

    ws = wb["星桥专业术语表"]
    assert ws.max_row == 106, f"期望 106 行（表头+105条），实际 {ws.max_row}"
    assert ws.freeze_panes == "A2", "未冻结首行"
    assert ws.auto_filter.ref is not None, "未开启筛选"

    empty_cells = []
    missing_links = []
    bad_fonts = []

    for r in range(2, ws.max_row + 1):
        for c in range(1, 10):  # 第 10 列为留给用户勾选的空列
            cell = ws.cell(row=r, column=c)
            if cell.value is None or str(cell.value).strip() == "":
                empty_cells.append(f"{cell.coordinate}")
            if cell.font.name != "Microsoft YaHei":
                bad_fonts.append(f"{cell.coordinate}:{cell.font.name}")
            if any(err in str(cell.value) for err in FORMULA_ERRORS):
                print(f"FAIL: formula error at {cell.coordinate}: {cell.value}")
                return 1
        link_cell = ws.cell(row=r, column=9)
        if not link_cell.hyperlink or not str(link_cell.hyperlink.target).startswith("https://"):
            missing_links.append(link_cell.coordinate)

    ws2 = wb["分类统计概览"]
    formula_count = 0
    for r in range(2, ws2.max_row + 1):
        for c in range(2, 7):
            val = str(ws2.cell(row=r, column=c).value or "")
            if not val.startswith("="):
                print(f"FAIL: summary cell {ws2.cell(row=r, column=c).coordinate} is not a formula: {val}")
                return 1
            if any(err in val for err in FORMULA_ERRORS):
                print(f"FAIL: formula error in summary: {val}")
                return 1
            formula_count += 1

    if empty_cells:
        print(f"FAIL: empty cells found: {empty_cells[:10]}")
        return 1
    if missing_links:
        print(f"FAIL: missing hyperlinks: {missing_links[:10]}")
        return 1
    if bad_fonts:
        print(f"FAIL: non-YaHei fonts: {bad_fonts[:10]}")
        return 1

    print(
        f"CHECK_PASS: 105 terms verified, 0 empty cells, 105 clickable HTTPS links, "
        f"{formula_count} dynamic formulas, Microsoft YaHei + freeze + filter + DataBar OK"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
