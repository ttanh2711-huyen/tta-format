import { complianceTable } from "./compliance";
import { summarizeIssues } from "./engine";
import type { ReportHeader } from "./exportReport";
import type { Issue } from "./types";
import { zipStore } from "../ooxml/zipStore";

export { crc32, toBase64 } from "../ooxml/zipStore";

/**
 * Báo cáo kiểm tra dạng .docx (T26): tạo gói OOXML tối thiểu rồi đóng zip kiểu "store" (không nén) nên không cần
 * thư viện; Word mở được. Dùng với `Application.createDocument(base64).open()`.
 */

const escapeXml = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function paragraph(text: string, options: { bold?: boolean; sizeHalfPt?: number; indent?: boolean } = {}): string {
  const rPr = `<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>${options.bold ? "<w:b/>" : ""}<w:sz w:val="${options.sizeHalfPt ?? 26}"/></w:rPr>`;
  const pPr = options.indent ? `<w:pPr><w:ind w:left="567"/></w:pPr>` : "";
  return `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

/** Bảng kẻ ô khổ dọc, dòng đầu đậm và lặp lại ở trang sau; `widths` là phần trăm bề rộng từng cột. */
function gridXml(rows: readonly (readonly string[])[], widths: readonly number[]): string {
  const border = ["top", "left", "bottom", "right", "insideH", "insideV"].map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`).join("");
  const cell = (text: string, col: number, head: boolean): string => `<w:tc><w:tcPr><w:tcW w:w="${widths[col] * 50}" w:type="pct"/></w:tcPr>${paragraph(text, { bold: head, sizeHalfPt: 22 })}</w:tc>`;
  const body = rows.map((row, r) => `<w:tr><w:trPr><w:cantSplit/>${r === 0 ? "<w:tblHeader/>" : ""}</w:trPr>${row.map((text, col) => cell(text, col, r === 0)).join("")}</w:tr>`).join("");
  const grid = widths.map((width) => `<w:gridCol w:w="${Math.round((width * 9922) / 100)}"/>`).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl>`;
}

function documentXml(issues: readonly Issue[], header: ReportHeader): string {
  const counts = summarizeIssues(issues);
  const fixable = issues.filter((issue) => issue.fix).length;
  const body: string[] = [
    paragraph(`BÁO CÁO KIỂM TRA VĂN BẢN THEO CHUẨN ${header.standardName.toUpperCase()}`, { bold: true, sizeHalfPt: 28 }),
    paragraph(`Kiểm tra lúc: ${header.checkedAt.toLocaleString("vi-VN")}`),
    paragraph(`Tổng: ${counts.errors} lỗi, ${counts.warnings} cảnh báo; ${fixable} mục sửa được tự động.`),
  ];
  if (header.compliance) body.push(paragraph("Bảng đối chiếu thể thức", { bold: true }), gridXml(complianceTable(header.compliance), [6, 25, 13, 36, 20]), paragraph("Danh sách lỗi", { bold: true }));
  if (issues.length === 0) body.push(paragraph("Không thấy lỗi."));
  issues.forEach((issue, i) => {
    const where = issue.location.kind === "page" ? `Trang, phần ${issue.location.section}` : `Đoạn "${issue.location.excerpt}"`;
    body.push(paragraph(`${i + 1}. [${issue.severity === "error" ? "Lỗi" : "Cảnh báo"}] ${issue.message}`, { bold: true }));
    body.push(paragraph(`Vị trí: ${where}`, { indent: true }));
    body.push(paragraph(`Căn cứ: ${issue.reference}`, { indent: true }));
    if (issue.actual !== undefined || issue.expected !== undefined) body.push(paragraph(`Hiện có: ${issue.actual ?? "-"} | Cần: ${issue.expected ?? "-"}`, { indent: true }));
    body.push(paragraph(`Cách sửa: ${issue.fix ? issue.fix.label : "cần sửa thủ công"}`, { indent: true }));
  });
  return documentOf(body.join(""), false);
}

/** Thân tài liệu A4 (dọc hoặc ngang). */
function documentOf(bodyXml: string, landscape: boolean): string {
  const size = landscape ? `<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>` : `<w:pgSz w:w="11906" w:h="16838"/>`;
  const sect = `<w:sectPr>${size}<w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${bodyXml}${sect}</w:body></w:document>`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

function packDocx(documentXmlText: string): Uint8Array {
  const encoder = new TextEncoder();
  return zipStore([
    { name: "[Content_Types].xml", data: encoder.encode(CONTENT_TYPES) },
    { name: "_rels/.rels", data: encoder.encode(ROOT_RELS) },
    { name: "word/document.xml", data: encoder.encode(documentXmlText) },
  ]);
}

export function buildReportDocx(issues: readonly Issue[], header: ReportHeader): Uint8Array {
  return packDocx(documentXml(issues, header));
}

export interface TableDocxOptions {
  landscape?: boolean;
  /** Các dòng đứng trên bảng. */
  intro?: readonly string[];
  /** Bề rộng cột theo phần trăm; bỏ trống thì Word tự chia. */
  widths?: readonly number[];
  /** Chiều cao tối thiểu của hàng dữ liệu (chỗ ký tên). */
  minRowMm?: number;
  /** Phần đầu bảng nhiều tầng, thay cho dòng đầu của `rows`; ô gộp `cols` cột, `rows` hàng. */
  head?: ReadonlyArray<ReadonlyArray<HeadCell>>;
  /** Cỡ chữ trong bảng (pt), mặc định 12. */
  sizePt?: number;
}

export interface HeadCell {
  text: string;
  cols?: number;
  rows?: number;
}

/** Đặt ô của phần đầu bảng vào lưới: mỗi hàng là các ô theo thứ tự cột, ô bị gộp dọc từ hàng trên có `cont`. */
export function layoutHead(head: ReadonlyArray<ReadonlyArray<HeadCell>>): Array<Array<{ text: string; col: number; cols: number; merge?: "start" | "cont" }>> {
  const open = new Map<number, { cols: number; left: number }>();
  return head.map((cells) => {
    const row: Array<{ text: string; col: number; cols: number; merge?: "start" | "cont" }> = [];
    const queue = [...cells];
    let col = 0;
    for (;;) {
      const above = open.get(col);
      if (above) {
        row.push({ text: "", col, cols: above.cols, merge: "cont" });
        if (above.left === 1) open.delete(col);
        else open.set(col, { ...above, left: above.left - 1 });
        col += above.cols;
        continue;
      }
      const cell = queue.shift();
      if (!cell) {
        // Hết ô mới nhưng bên phải còn ô gộp dọc thì đi tiếp.
        const next = [...open.keys()].filter((c) => c > col).sort((a, b) => a - b)[0];
        if (next === undefined) return row;
        col = next;
        continue;
      }
      const cols = cell.cols ?? 1;
      const rows = cell.rows ?? 1;
      row.push({ text: cell.text, col, cols, ...(rows > 1 ? { merge: "start" as const } : {}) });
      if (rows > 1) open.set(col, { cols, left: rows - 1 });
      col += cols;
    }
  });
}

/** Tài liệu Word (mặc định khổ ngang) có tiêu đề và một bảng kẻ ô (dòng đầu đậm), ví dụ sổ đăng ký văn bản đi (T27). */
export function buildTableDocx(title: string, rows: readonly (readonly string[])[], options: TableDocxOptions = {}): Uint8Array {
  const { widths, minRowMm } = options;
  const border = ["top", "left", "bottom", "right", "insideH", "insideV"].map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`).join("");
  const widthOf = (col: number, cols: number): number => (widths ?? []).slice(col, col + cols).reduce((sum, width) => sum + width, 0);
  const cell = (text: string, bold: boolean, col: number, head?: { cols: number; merge?: "start" | "cont" }): string =>
    `<w:tc><w:tcPr>${widths ? `<w:tcW w:w="${Math.round(widthOf(col, head?.cols ?? 1) * 50)}" w:type="pct"/>` : '<w:tcW w:w="0" w:type="auto"/>'}${head && head.cols > 1 ? `<w:gridSpan w:val="${head.cols}"/>` : ""}${head?.merge ? `<w:vMerge${head.merge === "start" ? ' w:val="restart"' : ""}/>` : ""}${head ? '<w:vAlign w:val="center"/>' : ""}</w:tcPr><w:p><w:pPr><w:spacing w:before="40" w:after="40"/>${head ? '<w:jc w:val="center"/>' : ""}</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>${bold ? "<w:b/>" : ""}<w:sz w:val="${Math.round((options.sizePt ?? 12) * 2)}"/></w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p></w:tc>`;
  const textTwips = (options.landscape ?? true) ? 14854 : 9922;
  const grid = widths ? `<w:tblGrid>${widths.map((width) => `<w:gridCol w:w="${Math.round((width * textTwips) / 100)}"/>`).join("")}</w:tblGrid>` : "";
  const rowProps = `<w:trPr><w:cantSplit/>${minRowMm === undefined ? "" : `<w:trHeight w:val="${Math.round((minRowMm * 1440) / 25.4)}"/>`}</w:trPr>`;
  const headProps = "<w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>";
  const headXml = options.head ? layoutHead(options.head).map((row) => `<w:tr>${headProps}${row.map((c) => cell(c.text, true, c.col, c)).join("")}</w:tr>`).join("") : "";
  const table = `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="${widths ? "fixed" : "autofit"}"/></w:tblPr>${grid}${headXml}${(options.head ? [] : rows.slice(0, 1)).concat(rows.slice(1)).map((row, r) => `<w:tr>${r === 0 && !options.head ? "<w:trPr><w:tblHeader/></w:trPr>" : rowProps}${row.map((text, col) => cell(text, r === 0 && !options.head, col)).join("")}</w:tr>`).join("")}</w:tbl>`;
  const heading = `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="240"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:b/><w:sz w:val="28"/></w:rPr><w:t xml:space="preserve">${escapeXml(title)}</w:t></w:r></w:p>`;
  return packDocx(documentOf(`${heading}${(options.intro ?? []).map((line) => paragraph(line)).join("")}${table}<w:p/>`, options.landscape ?? true));
}
