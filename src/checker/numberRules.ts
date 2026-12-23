import { paragraphIssue } from "./common";
import { cellAt, tableGrids, type GridCell, type TableGrid } from "./tableGrid";
import type { CheckDocument, CheckParagraph, Issue } from "./types";

/**
 * Soát số liệu trong bảng: dòng tổng khác tổng các dòng, cột đo lường thiếu đơn vị tính, bảng của báo cáo thiếu mốc thời gian
 * chốt số, tổng ghi trong lời văn khác tổng trong bảng. Chỉ bắt lệch về phép cộng và cách ghi; số đúng thực tế hay không thì
 * add-in không biết. Bảng nào không đọc chắc được (cột lẫn chữ, nhiều đơn vị tính) thì bỏ qua chứ không đoán.
 */

const REFERENCE = "Soát số liệu (không phải quy định thể thức)";

export interface ParsedNumber {
  value: number;
  decimals: number;
}

/** Số ghi kiểu Việt Nam: "1.234", "12,5", "1.234,56", "-5"; trống hoặc "-" là không có số; còn lại là chữ. */
export function parseVnNumber(text: string): ParsedNumber | "none" | "text" {
  const t = text.replace(/[\s\u00a0]+/g, "");
  if (/^[-–—]?$/u.test(t)) return "none";
  if (!/^[-–]?(?:[1-9]\d{0,2}(?:\.\d{3})+|0|[1-9]\d*)(?:,\d+)?$/u.test(t)) return "text";
  const [whole, fraction = ""] = t.replace(/^–/u, "-").replace(/\./g, "").split(",");
  return { value: Number(`${whole}${fraction === "" ? "" : `.${fraction}`}`), decimals: fraction.length };
}

export const formatVn = (value: number, decimals: number): string => {
  const [whole, fraction] = Math.abs(value).toFixed(decimals).split(".");
  return `${value < 0 ? "-" : ""}${whole.replace(/\B(?=(\d{3})+$)/g, ".")}${fraction ? `,${fraction}` : ""}`;
};

export const INDEX_HEADER = /^(?:stt|tt|số tt|số thứ tự)\.?$/iu;
/** Cột không cộng được hoặc không phải số lượng. */
export const NOT_ADDITIVE = /%|tỷ lệ|tỉ lệ|bình quân|trung bình|đơn giá|mật độ|năng suất|năm sinh|^năm$|điện thoại|cccd|cmnd|tài khoản|(?<!\p{L})mã(?!\p{L})|số hiệu|thửa|tờ bản đồ|xếp hạng|độ mặn|mực nước|cao trình|hệ số/iu;
export const UNIT_HEADER = /^(?:đvt|đơn vị tính|đơn vị)$/iu;
/** Chỉ các dòng chắc chắn là dòng tổng; "Tổng số hộ nghèo" là một chỉ tiêu, không phải dòng tổng. */
export const TOTAL = /^(?:tổng|tổng cộng|tổng số|cộng(?:\s+(?:mục|nhóm|phần|cụm)?\s*[\p{L}\d]{1,4})?)(?:\s*\([^)]*\))?\s*:?$/iu;

const isTotalRow = (row: readonly GridCell[]): boolean => row.filter((cell) => cell.text !== "").slice(0, 2).some((cell) => TOTAL.test(cell.text));

/** Dòng ghi số thứ tự cột "(1) (2) (3)" hoặc "A B 1 2 3" dưới tiêu đề. */
export function isColumnIndexRow(row: readonly GridCell[]): boolean {
  const texts = row.map((cell) => cell.text.replace(/[()]/g, "")).filter((text) => text !== "");
  const numbers = texts.filter((text) => /^\d+$/.test(text)).map(Number);
  return numbers.length >= 3 && texts.every((text) => /^(?:\d+|\p{Lu})$/u.test(text) || /^\d+\s*=/.test(text)) && numbers.every((n, i) => n === i + 1);
}

/** Cấp của dòng theo cột số thứ tự: số càng lớn càng ở sâu (A, I, 1, 1.1, a, gạch đầu dòng hoặc trống). */
function levelOf(indexText: string, label: string, hasRoman: boolean): number {
  const t = indexText.replace(/[.)]+$/u, "");
  if (hasRoman && /^[IVX]+$/u.test(t)) return 1;
  if (/^\p{Lu}$/u.test(t)) return 0;
  if (/^\d+$/.test(t)) return 2;
  if (/^\d+(?:\.\d+)+$/.test(t)) return 1 + t.split(".").length;
  if (/^\p{Ll}$/u.test(t)) return 8;
  return t === "" && !/^(?:[-+–]|trong đó)/iu.test(label) ? 9 : 10;
}

export interface NumberColumn {
  grid: number;
  /** Chữ của các ô tiêu đề phía trên cột, ô gần dữ liệu nhất đứng cuối. */
  headers: string[];
}

export interface DataTable {
  table: TableGrid;
  headerRows: GridCell[][];
  dataRows: GridCell[][];
  columns: NumberColumn[];
}

/** Bảng số liệu: có ít nhất hai dòng dữ liệu và một cột số (không tính cột số thứ tự). */
export function dataTables(doc: CheckDocument): DataTable[] {
  const result: DataTable[] = [];
  for (const table of tableGrids(doc)) {
    if (doc.tables?.find((info) => info.index === table.index)?.bordersNone) continue;
    const width = Math.max(...table.rows.map((row) => row.reduce((sum, cell) => sum + cell.span, 0)));
    const isIndexColumn = (grid: number): boolean => table.rows.slice(0, 3).some((row) => INDEX_HEADER.test(cellAt(row, grid)?.text ?? ""));
    const grids = Array.from({ length: width }, (_, i) => i).filter((grid) => !isIndexColumn(grid));
    const numeric = (row: readonly GridCell[], grid: number): boolean => {
      const cell = cellAt(row, grid);
      return cell !== undefined && cell.span === 1 && typeof parseVnNumber(cell.text) === "object";
    };
    const start = table.rows.findIndex((row) => !isColumnIndexRow(row) && grids.some((grid) => numeric(row, grid)));
    if (start < 1) continue;
    const dataRows = table.rows.slice(start);
    if (dataRows.length < 2) continue;
    const headerRows = table.rows.slice(0, start).filter((row) => !isColumnIndexRow(row));
    const columns = grids
      .filter((grid) => dataRows.filter((row) => numeric(row, grid)).length >= 2)
      .map((grid) => ({ grid, headers: headerRows.map((row) => cellAt(row, grid)?.text ?? "").filter((text) => text !== "") }))
      .filter((column) => !NOT_ADDITIVE.test(column.headers.join(" ")));
    if (columns.length > 0) result.push({ table, headerRows, dataRows, columns });
  }
  return result;
}

interface ColumnTotal {
  column: NumberColumn;
  cell: GridCell;
  total: ParsedNumber;
  /** Tổng tính lại; không có nếu không đủ dòng để cộng. */
  sum?: { value: number; decimals: number; matches: boolean };
}

/** Các ô tổng đọc được của bảng, kèm tổng tính lại từ các dòng. */
export function columnTotals(data: DataTable): ColumnTotal[] {
  const { dataRows, headerRows, columns } = data;
  // Mỗi dòng một đơn vị tính khác nhau (bảng chỉ tiêu) thì không cộng được.
  const unitCell = headerRows.flat().find((cell) => UNIT_HEADER.test(cell.text));
  if (unitCell && new Set(dataRows.map((row) => cellAt(row, unitCell.grid)?.text.toLowerCase() ?? "").filter((text) => text !== "")).size > 1) return [];
  const indexCell = headerRows.flat().find((cell) => INDEX_HEADER.test(cell.text));
  const indexOf = (row: readonly GridCell[]): string => (indexCell ? (cellAt(row, indexCell.grid)?.text ?? "") : "");
  const labelOf = (row: readonly GridCell[]): string => row.find((cell) => cell.text !== "" && cell !== (indexCell && cellAt(row, indexCell.grid)))?.text ?? "";
  const hasRoman = dataRows.some((row) => /^(?:II|III|IV|VI|I)[.)]?$/u.test(indexOf(row)));
  const rows = dataRows.map((row) => ({ row, total: isTotalRow(row), level: levelOf(indexOf(row), labelOf(row), hasRoman) }));

  const result: ColumnTotal[] = [];
  for (const column of columns) {
    const values = rows.map(({ row }) => {
      const cell = cellAt(row, column.grid);
      return cell === undefined || cell.span > 1 ? "none" : parseVnNumber(cell.text);
    });
    if (values.includes("text")) continue;
    const number = (i: number): number => (typeof values[i] === "object" ? (values[i] as ParsedNumber).value : 0);
    const decimals = Math.max(...values.map((v) => (typeof v === "object" ? v.decimals : 0)));
    rows.forEach(({ row, total }, at) => {
      const value = values[at];
      const cell = cellAt(row, column.grid);
      if (!total || typeof value !== "object" || !cell) return;
      const above = rows.map((_, i) => i).filter((i) => i < at);
      const below = rows.map((_, i) => i).filter((i) => i > at);
      const onTop = !above.some((i) => !rows[i].total);
      const scope = onTop ? below : above;
      const data = scope.filter((i) => !rows[i].total);
      const lastTotal = Math.max(-1, ...above.filter((i) => rows[i].total));
      const sections = onTop ? [data] : [data, data.filter((i) => i > lastTotal)];
      const candidates: number[][] = [];
      const add = (part: readonly number[]): number => part.reduce((sum, i) => sum + number(i), 0);
      // Số lẻ đã làm tròn từng dòng nên tổng được lệch nửa đơn vị cuối mỗi dòng.
      const close = (a: number, b: number, count: number): boolean => Math.abs(a - b) <= (decimals === 0 ? 0 : 0.5 * 10 ** -decimals * count) + 1e-9;
      for (const part of sections) {
        if (part.length === 0) continue;
        const top = Math.min(...part.map((i) => rows[i].level));
        // Ưu tiên cộng các dòng cấp cao nhất; dòng con ("Trong đó", 1.1) đã nằm trong dòng mẹ.
        const parents = part.filter((i) => rows[i].level === top);
        const leaves = part.filter((i, k) => k === part.length - 1 || rows[part[k + 1]].level <= rows[i].level);
        candidates.push(parents, leaves);
        // Dòng mẹ đúng bằng tổng các dòng con thì cộng tất cả là đếm hai lần; không rõ quan hệ mẹ con mới chấp nhận.
        if (parents.length === part.length || !close(add(parents), add(leaves), part.length)) candidates.push(part);
      }
      const subtotals = scope.filter((i) => rows[i].total);
      if (subtotals.length > 0) candidates.push(subtotals, [...subtotals, ...data.filter((i) => i > lastTotal)]);
      const usable = candidates.filter((part) => part.filter((i) => typeof values[i] === "object").length >= 2);
      const found: ColumnTotal = { column, cell, total: value };
      if (usable.length > 0) {
        const main = subtotals.length > 0 && !onTop ? candidates[candidates.length - 2] : usable[0];
        found.sum = { value: add(main.length > 0 ? main : usable[0]), decimals, matches: usable.some((part) => close(add(part), value.value, part.length)) };
      }
      result.push(found);
    });
  }
  return result;
}

const columnName = (column: NumberColumn): string => column.headers.join(", ") || `thứ ${column.grid + 1}`;

export function checkTotals(doc: CheckDocument): Issue[] {
  return dataTables(doc).flatMap((data) =>
    columnTotals(data)
      .filter(({ sum }) => sum !== undefined && !sum.matches)
      .map(({ column, cell, total, sum }) => {
        const wrote = formatVn(total.value, total.decimals);
        const added = formatVn(sum!.value, sum!.decimals);
        return paragraphIssue(cell.first, {
          ruleId: "number.total",
          severity: "warning",
          message: `Cột "${columnName(column)}": dòng tổng ghi ${wrote}, cộng các dòng được ${added}. Hãy đối chiếu lại số tổng và từng dòng.`,
          reference: REFERENCE,
          actual: wrote,
          expected: added,
        });
      }),
  );
}

/* ---------------------------------------------------------------- Đơn vị tính, mốc chốt số */

/** Đại lượng không tự nói lên đơn vị (khác với "Số hộ", "Số người"). */
const MEASURE = /diện tích|kinh phí|khối lượng|sản lượng|chiều (?:dài|cao|rộng)|giá trị|thiệt hại|số tiền|thành tiền|mức (?:thu|chi|hỗ trợ|đóng)|dự toán|quyết toán|doanh thu|lượng mưa|vốn/iu;
const UNIT = /\([^)]+\)|(?<![\p{L}\d])(?:ha|m|m2|m²|m3|m³|km|mm|cm|tấn|tạ|kg|lít|đồng|triệu|tỷ|nghìn|người|hộ|căn|cái)(?![\p{L}\d])/iu;
const UNIT_NOTE = /đvt|đơn vị(?: tính)?\s*:/iu;
const TIME = /(?:tính\s+)?đến\s+(?:hết\s+)?(?:ngày|tháng|năm|\d)|chốt số|ngày\s+\d|tháng\s+(?:\d|đầu|cuối)|quý\s+[IVX\d]|năm\s+\d{4}|\d{1,2}\/\d{4}|giai đoạn\s+\d{4}/iu;

/** Chữ của các đoạn có nội dung đứng ngay trước và ngay sau bảng. */
function around(doc: CheckDocument, index: number, before: number, after: number): string[] {
  const cells = doc.paragraphs.filter((p) => p.table?.index === index);
  const filled = (list: CheckParagraph[]): CheckParagraph[] => list.filter((p) => !p.inTable && p.resolved.text.trim() !== "");
  const head = filled(doc.paragraphs.slice(0, doc.paragraphs.indexOf(cells[0]))).slice(-before);
  const tail = filled(doc.paragraphs.slice(doc.paragraphs.indexOf(cells[cells.length - 1]) + 1)).slice(0, after);
  return [...head, ...tail].map((p) => p.resolved.text);
}

export function checkUnits(doc: CheckDocument): Issue[] {
  const issues: Issue[] = [];
  for (const { table, headerRows, columns } of dataTables(doc)) {
    if (headerRows.flat().some((cell) => UNIT_HEADER.test(cell.text) || UNIT_NOTE.test(cell.text))) continue;
    if (around(doc, table.index, 2, 1).some((text) => UNIT_NOTE.test(text))) continue;
    const missing = columns.filter(({ headers }) => MEASURE.test(headers.join(" ")) && !UNIT.test(headers.join(" ")));
    if (missing.length === 0) continue;
    issues.push(
      paragraphIssue(table.rows[0][0].first, {
        ruleId: "number.unit",
        severity: "warning",
        message: `Bảng chưa ghi đơn vị tính của cột ${missing.map((column) => `"${columnName(column)}"`).join(", ")}. Ghi trong tên cột, ví dụ "(ha)", hoặc dòng "Đơn vị tính: …" trên bảng.`,
        reference: REFERENCE,
      }),
    );
  }
  return issues;
}

/** Chỉ xét báo cáo: bảng dự kiến của kế hoạch, tờ trình không có mốc chốt số. */
export function checkCutoff(doc: CheckDocument): Issue[] {
  if (!doc.paragraphs.some((p) => !p.inTable && /^BÁO CÁO(?!\p{L})/u.test(p.resolved.text.trim()))) return [];
  return dataTables(doc)
    .filter(({ table }) => !TIME.test([...around(doc, table.index, 3, 2), ...table.rows.flat().map((cell) => cell.text)].join("\n")))
    .map(({ table }) =>
      paragraphIssue(table.rows[0][0].first, {
        ruleId: "number.cutoff",
        severity: "warning",
        message: 'Bảng số liệu chưa thấy mốc thời gian chốt số ở tên bảng, trong bảng hoặc ngay dưới bảng. Nên ghi "Số liệu tính đến ngày …" kèm nguồn.',
        reference: REFERENCE,
      }),
    );
}

/* ---------------------------------------------------------------- Lời văn khác bảng */

const NUMBER = "(\\d[\\d.]*(?:,\\d+)?)";
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
/** Sau tên đại lượng phải là dấu câu, hết câu hoặc một trong các chữ này; "125 hộ nghèo" không phải "125 hộ". */
const ENDS = "(?=\\s*(?:[,.;:)]|$)|\\s+(?:bị|được|của|trên|tại|ở|trong|với|và|đã|thuộc)(?!\\p{L}))";

/** Mẫu tìm "tổng số 125 hộ" (cột "Số hộ") hoặc "tổng diện tích 12,5 ha" (cột "Diện tích (ha)") trong lời văn. */
function prosePattern(column: NumberColumn): { key: string; pattern: RegExp } | undefined {
  const header = (column.headers[column.headers.length - 1] ?? "").toLowerCase();
  const unit = /\(([^)]+)\)/u.exec(header)?.[1].trim();
  const name = header.replace(/\([^)]*\)/gu, "").replace(/\s+/g, " ").trim();
  const count = /^(?:tổng\s+)?số\s+(.+)$/u.exec(name)?.[1];
  if (count) return { key: `số ${count}`, pattern: new RegExp(`tổng(?:\\s+(?:số|cộng))?[^.;\\d]{0,60}?${NUMBER}\\s+${escape(count)}${ENDS}`, "giu") };
  if (unit && name !== "") return { key: name, pattern: new RegExp(`tổng\\s+(?:số\\s+|cộng\\s+)?${escape(name)}[^.;\\d]{0,40}?${NUMBER}\\s*${escape(unit)}(?!\\p{L})`, "giu") };
  return undefined;
}

export function checkProseTotals(doc: CheckDocument): Issue[] {
  const found: Array<{ key: string; pattern: RegExp; total: ParsedNumber; known: Set<number> }> = [];
  for (const data of dataTables(doc)) {
    for (const { column, total } of columnTotals(data)) {
      const prose = prosePattern(column);
      if (!prose) continue;
      const numbers = data.dataRows.map((row) => parseVnNumber(cellAt(row, column.grid)?.text ?? "")).filter((v): v is ParsedNumber => typeof v === "object");
      found.push({ ...prose, total, known: new Set(numbers.map((n) => n.value)) });
    }
  }
  const issues: Issue[] = [];
  // Cùng một đại lượng có ở nhiều dòng tổng, nhiều bảng thì không biết lời văn nói về bảng nào.
  for (const { key, pattern, total, known } of found.filter((item) => found.filter((other) => other.key === item.key).length === 1)) {
    for (const p of doc.paragraphs) {
      if (p.inTable) continue;
      for (const m of p.resolved.text.matchAll(pattern)) {
        const value = parseVnNumber(m[1].replace(/\.$/u, ""));
        if (typeof value !== "object" || known.has(value.value)) continue;
        const inTable = formatVn(total.value, total.decimals);
        issues.push(paragraphIssue(p, { ruleId: "number.prose", severity: "warning", message: `Lời văn ghi "${m[0].trim()}" nhưng dòng tổng của bảng, cột "${key}", ghi ${inTable}.`, reference: REFERENCE, actual: m[1], expected: inTable }));
      }
    }
  }
  return issues;
}
