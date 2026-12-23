import type { CheckDocument, CheckParagraph } from "./types";

/** Bảng xếp theo lưới cột: ô gộp chiếm đủ số cột của nó nên cột của dòng dữ liệu khớp với cột của dòng tiêu đề. */
export interface GridCell {
  row: number;
  /** Cột lưới đầu tiên của ô (đếm từ 0). */
  grid: number;
  span: number;
  /** Phần nối tiếp của ô gộp dọc: ô trống vì nội dung nằm ở ô phía trên. */
  continued: boolean;
  text: string;
  first: CheckParagraph;
}

export interface TableGrid {
  index: number;
  rows: GridCell[][];
}

const squash = (text: string): string => text.replace(/[\s\u00a0]+/g, " ").trim();

export function tableGrids(doc: CheckDocument): TableGrid[] {
  const byTable = new Map<number, Map<number, Map<number, CheckParagraph[]>>>();
  for (const p of doc.paragraphs) {
    if (!p.table) continue;
    const rows = byTable.get(p.table.index) ?? new Map<number, Map<number, CheckParagraph[]>>();
    byTable.set(p.table.index, rows);
    const cells = rows.get(p.table.row) ?? new Map<number, CheckParagraph[]>();
    rows.set(p.table.row, cells);
    cells.set(p.table.col, [...(cells.get(p.table.col) ?? []), p]);
  }
  return [...byTable].map(([index, rows]) => {
    const merges = doc.tables?.find((table) => table.index === index)?.merges ?? [];
    return {
      index,
      rows: [...rows].map(([row, cells]) => {
        let grid = 0;
        return [...cells].map(([col, paragraphs]) => {
          const merge = merges.find((m) => m.row === row && m.col === col);
          const cell: GridCell = { row, grid, span: merge?.span ?? 1, continued: merge?.continued ?? false, text: squash(paragraphs.map((p) => p.resolved.text).join(" ")), first: paragraphs[0] };
          grid += cell.span;
          return cell;
        });
      }),
    };
  });
}

/** Ô phủ lên cột lưới `grid` của một hàng. */
export const cellAt = (row: readonly GridCell[], grid: number): GridCell | undefined => row.find((cell) => cell.grid <= grid && grid < cell.grid + cell.span);
