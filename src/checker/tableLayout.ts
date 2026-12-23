import { paragraphIssue } from "./common";
import { INDEX_HEADER, isColumnIndexRow, parseVnNumber } from "./numberRules";
import { cellAt, tableGrids, type GridCell, type TableGrid } from "./tableGrid";
import type { CheckDocument, Issue } from "./types";

/**
 * Trình bày bảng dữ liệu: hàng tiêu đề lặp lại khi bảng sang trang, tiêu đề đậm canh giữa, cột số canh phải. Không chuẩn nào
 * trong hai chuẩn quy định chi tiết này; đây là thực hành trình bày để bảng dài dễ đọc. Chỉ xét bảng có viền.
 */

export const TABLE_PRACTICE = "Thực hành trình bày bảng (không phải quy định thể thức)";
/** Bảng từ bấy nhiêu hàng mới nhắc lặp hàng tiêu đề, vì bảng ngắn thường nằm gọn một trang. */
export const LONG_TABLE_ROWS = 15;
/** Cột toàn chữ số nhưng không phải số lượng: không canh phải. */
const CODE_COLUMN = /năm sinh|^năm$|ngày|điện thoại|cccd|cmnd|căn cước|tài khoản|(?<!\p{L})mã(?!\p{L})|số hiệu|số ký hiệu|thửa|tờ bản đồ|xếp hạng/iu;

const isIndexTable = (row: readonly GridCell[]): boolean => row.some((cell) => INDEX_HEADER.test(cell.text));

/** Số hàng tiêu đề ở đầu bảng; 0 nếu hàng đầu không giống tiêu đề. */
export function headerRowCount(table: TableGrid): number {
  const [first] = table.rows;
  if (!first) return 0;
  const filled = first.filter((cell) => cell.text !== "");
  const bold = filled.length > 0 && filled.every((cell) => cell.first.resolved.bold === true && typeof parseVnNumber(cell.text) !== "object");
  if (!isIndexTable(first) && !bold) return 0;
  let count = 1;
  // Tiêu đề nhiều tầng: hàng dưới còn ô gộp dọc với hàng trên, hoặc là hàng ghi số cột (1) (2) (3).
  while (count < table.rows.length && (table.rows[count].some((cell) => cell.continued) || isColumnIndexRow(table.rows[count]))) count += 1;
  return count < table.rows.length ? count : 0;
}

/** Các cột số lượng (cột lưới) của bảng: mọi ô có chữ dưới tiêu đề đều là số, có ít nhất hai số. */
export function amountColumns(table: TableGrid, headerRows: number): number[] {
  const width = Math.max(0, ...table.rows.map((row) => row.reduce((sum, cell) => sum + cell.span, 0)));
  const head = table.rows.slice(0, headerRows);
  const data = table.rows.slice(headerRows);
  return Array.from({ length: width }, (_, grid) => grid).filter((grid) => {
    const titles = head.map((row) => cellAt(row, grid)?.text ?? "");
    if (titles.some((text) => INDEX_HEADER.test(text) || CODE_COLUMN.test(text))) return false;
    const values = data.flatMap((row) => {
      const cell = cellAt(row, grid);
      return cell && cell.span === 1 && !cell.continued ? [parseVnNumber(cell.text)] : [];
    });
    return !values.includes("text") && values.filter((value) => typeof value === "object").length >= 2;
  });
}

export interface TableLayoutPlan {
  /** Chỉ số đoạn đầu tiên của bảng, dùng để tìm bảng trong Word. */
  firstParagraph: number;
  headerRows: number;
  /** Đoạn của hàng tiêu đề (đậm, canh giữa) và đoạn của cột số (canh phải). */
  headerParagraphs: number[];
  rightParagraphs: number[];
}

/** Việc cần làm cho từng bảng có viền; bảng không nhận ra hàng tiêu đề thì bỏ qua. */
export function planTableLayout(doc: CheckDocument): { plans: TableLayoutPlan[]; skipped: number } {
  const plans: TableLayoutPlan[] = [];
  let skipped = 0;
  for (const table of tableGrids(doc)) {
    const info = doc.tables?.find((item) => item.index === table.index);
    if (!info || info.bordersNone) continue;
    const headerRows = headerRowCount(table);
    if (headerRows === 0) {
      skipped += 1;
      continue;
    }
    const inCell = (cell: GridCell): number[] => doc.paragraphs.filter((p) => p.table?.index === table.index && p.table.row === cell.first.table?.row && p.table.col === cell.first.table?.col).map((p) => p.index);
    const columns = amountColumns(table, headerRows);
    plans.push({
      firstParagraph: info.firstParagraph,
      headerRows,
      headerParagraphs: table.rows.slice(0, headerRows).flatMap((row) => row.flatMap(inCell)),
      rightParagraphs: table.rows.slice(headerRows).flatMap((row) => columns.flatMap((grid) => {
        const cell = cellAt(row, grid);
        return cell && cell.span === 1 ? inCell(cell) : [];
      })),
    });
  }
  return { plans, skipped };
}

/** Bảng dài chưa đặt lặp hàng tiêu đề: sang trang sau không còn tên cột. */
export function checkRepeatedHeader(doc: CheckDocument): Issue[] {
  const issues: Issue[] = [];
  for (const table of tableGrids(doc)) {
    const info = doc.tables?.find((item) => item.index === table.index);
    if (!info || info.bordersNone || info.repeatedRows || table.rows.length < LONG_TABLE_ROWS) continue;
    const rows = headerRowCount(table);
    const p = doc.paragraphs.find((item) => item.index === info.firstParagraph);
    if (rows === 0 || !p) continue;
    issues.push(
      paragraphIssue(p, {
        ruleId: "table.repeatHeader",
        severity: "warning",
        message: `Bảng ${table.rows.length} hàng chưa đặt lặp lại hàng tiêu đề; bảng sang trang thì trang sau không còn tên cột.`,
        reference: TABLE_PRACTICE,
        fix: { kind: "repeatHeader", index: info.firstParagraph, rows, label: rows === 1 ? "Lặp lại hàng tiêu đề khi sang trang" : `Lặp lại ${rows} hàng tiêu đề khi sang trang` },
      }),
    );
  }
  return issues;
}
