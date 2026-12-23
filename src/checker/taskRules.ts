import { paragraphIssue } from "./common";
import { cellAt, tableGrids, type GridCell } from "./tableGrid";
import type { CheckDocument, Issue } from "./types";

/**
 * Bảng phân công nhiệm vụ: mỗi nhiệm vụ phải có chủ trì, phối hợp, thời hạn, sản phẩm. Nhận ra bảng nhờ dòng tiêu đề có cột
 * nhiệm vụ (nội dung, công việc) và cột chủ trì.
 */

const REFERENCE = "Soát phân công nhiệm vụ (không phải quy định thể thức)";
const TASK = /nhiệm vụ|nội dung|công việc/iu;
const FIELDS = [
  { label: "chủ trì", header: /chủ trì/iu },
  { label: "phối hợp", header: /phối hợp/iu },
  { label: "thời hạn", header: /thời (?:hạn|gian)|hoàn thành|tiến độ/iu },
  { label: "sản phẩm", header: /sản phẩm|kết quả|đầu ra/iu },
] as const;
const LEAD = FIELDS[0].header;
const SECTION_INDEX = /^(?:[IVX]+|\p{Lu})[.)]?$/u;

interface TaskTable {
  columns: Array<{ label: (typeof FIELDS)[number]["label"]; grid: number | undefined }>;
  task: GridCell;
  headerCell: GridCell;
  body: GridCell[][];
}

/** Các bảng phân công nhiệm vụ trong văn bản. Tiêu đề hai hàng ("Phân công" gộp trên "Chủ trì", "Phối hợp") ghép chữ theo cột. */
function taskTables(doc: CheckDocument): TaskTable[] {
  return tableGrids(doc).flatMap(({ rows }) => {
    const headerAt = rows.slice(0, 3).findIndex((row) => row.some((cell) => TASK.test(cell.text) && !LEAD.test(cell.text)) && row.some((cell) => LEAD.test(cell.text)));
    if (headerAt < 0) return [];
    const header = rows.slice(0, headerAt + 1).flat();
    const task = rows[headerAt].find((cell) => TASK.test(cell.text) && !LEAD.test(cell.text)) as GridCell;
    const columns = FIELDS.map((field) => ({ label: field.label, grid: [...header].reverse().find((cell) => field.header.test(cell.text) && cell !== task)?.grid }));
    return [{ columns, task, headerCell: rows[headerAt][0], body: rows.slice(headerAt + 1) }];
  });
}

const isBlankAt = (row: readonly GridCell[], grid: number): boolean => {
  const cell = cellAt(row, grid);
  return cell === undefined || (cell.text === "" && !cell.continued);
};

/** Dòng tên nhóm nhiệm vụ: ô gộp, đánh số La Mã, chữ cái hoặc in hoa toàn bộ, và không phân công cho ai. */
const isGroupRow = (row: readonly GridCell[], name: string): boolean => row.some((cell) => cell.span > 1) || SECTION_INDEX.test(row[0].text) || (name !== "" && name === name.toUpperCase());

export function checkTaskTables(doc: CheckDocument): Issue[] {
  const issues: Issue[] = [];
  for (const { columns, task, headerCell, body } of taskTables(doc)) {
    const absent = columns.filter((column) => column.grid === undefined).map((column) => column.label);
    if (absent.length > 0) issues.push(paragraphIssue(headerCell.first, { ruleId: "table.tasks.column", severity: "warning", message: `Bảng phân công nhiệm vụ thiếu cột ${absent.join(", ")}.`, reference: REFERENCE }));

    body.forEach((row, i) => {
      const present = columns.filter((column) => column.grid !== undefined);
      const blank = present.filter((column) => isBlankAt(row, column.grid as number)).map((column) => column.label);
      if (blank.length === 0) return;
      const name = cellAt(row, task.grid)?.text ?? "";
      const all = blank.length === present.length;
      if (all && isGroupRow(row, name)) return;
      const at = (cellAt(row, task.grid) ?? row[0]).first;
      const message = all && name === "" ? `Hàng ${i + 1} của bảng phân công còn trống; hãy điền hoặc xoá hàng.` : `Nhiệm vụ "${name.length > 50 ? `${name.slice(0, 50)}…` : name}" chưa ghi ${blank.join(", ")}. Không có đơn vị phối hợp thì ghi "Không".`;
      issues.push(paragraphIssue(at, { ruleId: "table.tasks.blank", severity: "warning", message, reference: REFERENCE }));
    });
  }
  return issues;
}

export interface ReadTask {
  noiDung: string;
  chuTri: string;
  phoiHop: string;
  thoiHan: string;
  sanPham: string;
}

/** Các nhiệm vụ trong bảng phân công của văn bản: bỏ dòng tên nhóm và hàng chưa điền; ô gộp dọc lấy chữ của hàng trên. */
export function readTaskTables(doc: CheckDocument): ReadTask[] {
  return taskTables(doc).flatMap(({ columns, task, body }) => {
    const above = new Map<number, string>();
    const valueAt = (row: readonly GridCell[], grid: number | undefined): string => {
      if (grid === undefined) return "";
      const cell = cellAt(row, grid);
      const text = cell?.continued ? (above.get(grid) ?? "") : (cell?.text ?? "").replace(/^\[…[^\]]*\]$/u, "");
      above.set(grid, text);
      return text;
    };
    return body.flatMap((row) => {
      const noiDung = valueAt(row, task.grid);
      const [chuTri, phoiHop, thoiHan, sanPham] = columns.map((column) => valueAt(row, column.grid));
      const unassigned = [chuTri, phoiHop, thoiHan, sanPham].every((text) => text === "");
      return noiDung === "" || (unassigned && isGroupRow(row, noiDung)) ? [] : [{ noiDung, chuTri, phoiHop, thoiHan, sanPham }];
    });
  });
}
