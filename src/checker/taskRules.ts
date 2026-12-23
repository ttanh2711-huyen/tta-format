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

export function checkTaskTables(doc: CheckDocument): Issue[] {
  const issues: Issue[] = [];
  for (const { rows } of tableGrids(doc)) {
    const headerAt = rows.slice(0, 3).findIndex((row) => row.some((cell) => TASK.test(cell.text) && !LEAD.test(cell.text)) && row.some((cell) => LEAD.test(cell.text)));
    if (headerAt < 0) continue;
    // Tiêu đề hai hàng ("Phân công" gộp trên "Chủ trì", "Phối hợp"): ghép chữ của mọi hàng tiêu đề theo cột.
    const header = rows.slice(0, headerAt + 1).flat();
    const task = rows[headerAt].find((cell) => TASK.test(cell.text) && !LEAD.test(cell.text)) as GridCell;
    const columns = FIELDS.map((field) => ({ label: field.label, grid: [...header].reverse().find((cell) => field.header.test(cell.text) && cell !== task)?.grid }));
    const absent = columns.filter((column) => column.grid === undefined).map((column) => column.label);
    if (absent.length > 0) issues.push(paragraphIssue(rows[headerAt][0].first, { ruleId: "table.tasks.column", severity: "warning", message: `Bảng phân công nhiệm vụ thiếu cột ${absent.join(", ")}.`, reference: REFERENCE }));

    rows.slice(headerAt + 1).forEach((row, i) => {
      const present = columns.filter((column) => column.grid !== undefined);
      const isBlank = (grid: number): boolean => {
        const cell = cellAt(row, grid);
        return cell === undefined || (cell.text === "" && !cell.continued);
      };
      const blank = present.filter((column) => isBlank(column.grid as number)).map((column) => column.label);
      if (blank.length === 0) return;
      const name = cellAt(row, task.grid)?.text ?? "";
      const all = blank.length === present.length;
      // Dòng tên nhóm nhiệm vụ: ô gộp, đánh số La Mã, chữ cái hoặc in hoa toàn bộ.
      if (all && (row.some((cell) => cell.span > 1) || SECTION_INDEX.test(row[0].text) || (name !== "" && name === name.toUpperCase()))) return;
      const at = (cellAt(row, task.grid) ?? row[0]).first;
      const message = all && name === "" ? `Hàng ${i + 1} của bảng phân công còn trống; hãy điền hoặc xoá hàng.` : `Nhiệm vụ "${name.length > 50 ? `${name.slice(0, 50)}…` : name}" chưa ghi ${blank.join(", ")}. Không có đơn vị phối hợp thì ghi "Không".`;
      issues.push(paragraphIssue(at, { ruleId: "table.tasks.blank", severity: "warning", message, reference: REFERENCE }));
    });
  }
  return issues;
}
