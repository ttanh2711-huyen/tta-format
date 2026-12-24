import { BODY_MARKER, type BodyParagraph } from "../ooxml/documentAssembler";
import { wText } from "../ooxml/noBreak";
import { styleIdFromName } from "../ooxml/styleXml";

/**
 * Khung nội dung của tờ trình, báo cáo, kế hoạch theo bố cục người dùng đang dùng (không phải mẫu của Nghị định 30 hay Hướng
 * dẫn 05, hai văn bản này chỉ quy định thể thức). Chỗ phải điền ghi "[… gợi ý]" nên bộ kiểm tra báo khi còn sót; add-in không
 * tự điền số liệu, căn cứ, tên cơ quan nào.
 */

export type OutlineId = "to-trinh" | "bao-cao" | "ke-hoach" | "ket-luan-hop";

export interface TableSpec {
  headers: readonly string[];
  /** Bề rộng cột, tính theo phần trăm. */
  widths: readonly number[];
  /** Số dòng trống; cột đầu tự đánh số, các ô còn lại ghi "[…]". */
  rows: number;
  /** Cột căn giữa (đếm từ 0). */
  center: readonly number[];
  /** Chữ của từng ô, đủ `rows` hàng; bỏ trống thì cột đầu là số thứ tự, các ô khác ghi "[…]". */
  cells?: readonly (readonly string[])[];
}

export type OutlineLine = { heading: string } | { sub: string } | { text: string; /** Nhãn in đậm đứng trước. */ label?: string } | { table: TableSpec };

export interface Outline {
  id: OutlineId;
  label: string;
  lines: readonly OutlineLine[];
}

export const TASK_HEADERS = ["TT", "Nhiệm vụ", "Chủ trì", "Phối hợp", "Thời hạn", "Sản phẩm"] as const;
export const MAX_TASK_ROWS = 50;

/** Bảng phân công nhiệm vụ: đủ cột chủ trì, phối hợp, thời hạn, sản phẩm. */
export function taskTable(rows: number): TableSpec {
  const count = Number.isFinite(rows) ? Math.min(MAX_TASK_ROWS, Math.max(1, Math.floor(rows))) : 1;
  return { headers: TASK_HEADERS, widths: [7, 29, 15, 15, 18, 16], rows: count, center: [0, 4] };
}

const DATA_TABLE: TableSpec = {
  headers: ["TT", "Chỉ tiêu", "Đơn vị tính", "Kế hoạch", "Thực hiện", "Tỷ lệ (%)", "Ghi chú"],
  widths: [7, 29, 13, 13, 13, 11, 14],
  rows: 3,
  center: [0, 2, 3, 4, 5],
};

export const OUTLINES: readonly Outline[] = [
  {
    id: "to-trinh",
    label: "Tờ trình",
    lines: [
      { heading: "I. Sự cần thiết" },
      { text: "[… thực trạng, vướng mắc cần giải quyết, kèm số liệu có nguồn]" },
      { heading: "II. Căn cứ pháp lý" },
      { text: "[… các căn cứ còn hiệu lực, xếp từ cao xuống thấp; chèn từ tab Soạn, mục Căn cứ]" },
      { heading: "III. Nội dung trình" },
      { text: "1. [… nội dung thứ nhất]" },
      { text: "2. [… nội dung thứ hai]" },
      { heading: "IV. Đánh giá tác động và nguồn lực bảo đảm" },
      { sub: "1. Đánh giá tác động" },
      { text: "[… tác động đến cơ quan thực hiện, người dân, địa phương]" },
      { sub: "2. Nguồn lực bảo đảm" },
      { text: "[… nhân lực, kinh phí, nguồn kinh phí]" },
      { heading: "V. Đề xuất, kiến nghị" },
      { text: "Kính đề nghị [… cấp có thẩm quyền] xem xét, quyết định các nội dung sau: [… từng nội dung cụ thể]" },
      { heading: "VI. Hồ sơ kèm theo" },
      { text: "1. [… tên tài liệu]" },
      { text: "2. [… tên tài liệu]./." },
    ],
  },
  {
    id: "bao-cao",
    label: "Báo cáo",
    lines: [
      { heading: "I. Tình hình chung" },
      { text: "[… bối cảnh, văn bản chỉ đạo, nhiệm vụ được giao trong kỳ báo cáo]" },
      { heading: "II. Kết quả thực hiện" },
      { sub: "1. Kết quả theo chỉ tiêu, nhiệm vụ" },
      { text: "[… kết quả theo từng chỉ tiêu, nhiệm vụ]" },
      { sub: "2. Số liệu thực hiện (tính đến ngày […]; nguồn: [… đơn vị cung cấp số liệu])" },
      { table: DATA_TABLE },
      { heading: "III. Tồn tại, hạn chế và nguyên nhân" },
      { sub: "1. Tồn tại, hạn chế" },
      { text: "[… từng tồn tại, hạn chế]" },
      { sub: "2. Nguyên nhân" },
      { text: "a) Nguyên nhân khách quan: [… nội dung]" },
      { text: "b) Nguyên nhân chủ quan: [… nội dung]" },
      { heading: "IV. Phương hướng" },
      { text: "[… nhiệm vụ, giải pháp kỳ tới, thời hạn]" },
      { heading: "V. Kiến nghị, đề xuất" },
      { text: "1. Đối với [… cấp nhận kiến nghị]: [… nội dung kiến nghị]" },
      { text: "2. Đối với [… cấp nhận kiến nghị]: [… nội dung kiến nghị]./." },
    ],
  },
  {
    id: "ke-hoach",
    label: "Kế hoạch",
    lines: [
      { text: "[… các căn cứ còn hiệu lực, xếp từ cao xuống thấp; chèn từ tab Soạn, mục Căn cứ]" },
      { heading: "I. Mục đích, yêu cầu" },
      { sub: "1. Mục đích" },
      { text: "[… nội dung]" },
      { sub: "2. Yêu cầu" },
      { text: "[… nội dung]" },
      { heading: "II. Nội dung và nhiệm vụ cụ thể" },
      { text: "1. [… nhiệm vụ thứ nhất]" },
      { text: "2. [… nhiệm vụ thứ hai]" },
      { heading: "III. Phân công trách nhiệm" },
      { table: taskTable(3) },
      { heading: "IV. Thời gian, tiến độ" },
      { text: "[… thời gian bắt đầu, kết thúc, các mốc chính]" },
      { heading: "V. Kinh phí và nguồn bảo đảm" },
      { text: "[… dự toán, nguồn kinh phí, cơ sở xác định]" },
      { heading: "VI. Tổ chức thực hiện, chế độ báo cáo" },
      { sub: "1. Theo dõi, đôn đốc" },
      { text: "[… cơ quan chủ trì theo dõi, đôn đốc]" },
      { sub: "2. Chế độ báo cáo" },
      { text: "[… nơi nhận báo cáo, thời hạn gửi]./." },
    ],
  },
];

export const findOutline = (docTypeId: string): Outline | undefined => OUTLINES.find((outline) => outline.id === docTypeId);

const run = (text: string, bold = false): string => (text === "" ? "" : `<w:r>${bold ? "<w:rPr><w:b/><w:bCs/></w:rPr>" : ""}${wText(text)}</w:r>`);

/** Bảng kẻ ô rộng bằng vùng chữ, dòng tiêu đề lặp lại khi sang trang, chữ theo style bảng của chuẩn. */
export function buildTableXml(spec: TableSpec, stylePrefix: string): string {
  const style = styleIdFromName(`${stylePrefix}BangDuLieu`);
  const borders = ["top", "left", "bottom", "right", "insideH", "insideV"].map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`).join("");
  const cell = (text: string, col: number, header: boolean): string =>
    `<w:tc><w:tcPr><w:tcW w:w="${spec.widths[col] * 50}" w:type="pct"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:pStyle w:val="${style}"/>${header || spec.center.includes(col) ? '<w:jc w:val="center"/>' : ""}</w:pPr>${run(text, header)}</w:p></w:tc>`;
  const row = (texts: readonly string[], header: boolean): string => `<w:tr><w:trPr><w:cantSplit/>${header ? "<w:tblHeader/>" : ""}</w:trPr>${texts.map((text, col) => cell(text, col, header)).join("")}</w:tr>`;
  const total = 9000;
  const grid = spec.widths.map((width) => `<w:gridCol w:w="${Math.round((width * total) / 100)}"/>`).join("");
  const rows = Array.from({ length: spec.rows }, (_, i) => row(spec.cells?.[i] ?? spec.headers.map((_header, col) => (col === 0 ? String(i + 1) : "[…]")), false)).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${row(spec.headers, true)}${rows}</w:tbl>`;
}

export interface OutlineOptions {
  stylePrefix: string;
  /** Giãn dòng Exactly đặt trực tiếp trên đoạn (chuẩn Đảng). */
  exactPt?: number;
  /** Đặt chữ đánh dấu ở chỗ điền đầu tiên để trình tạo văn bản đưa con trỏ tới đó. */
  marker?: boolean;
  /** Dòng cuối giữ cùng trang với khối ký đứng ngay sau. */
  keepLast?: boolean;
}

/** Mục đánh số La Mã theo Nghị định 30 in hoa ("I. NHỮNG KẾT QUẢ…", Mục V.6.b); Hướng dẫn 05 không quy định nên giữ chữ thường. */
export const headingText = (heading: string, stylePrefix: string): string => (stylePrefix === "ND30_" && /^[IVX]+\./u.test(heading) ? heading.toUpperCase() : heading);

export function buildOutlineXml(outline: Pick<Outline, "lines">, options: OutlineOptions): string {
  const style = styleIdFromName(`${options.stylePrefix}NoiDung`);
  const spacing = options.exactPt === undefined ? "" : `<w:spacing w:line="${Math.round(options.exactPt * 20)}" w:lineRule="exact"/>`;
  const paragraph = (content: string, keepNext = false): string => `<w:p><w:pPr><w:pStyle w:val="${style}"/>${keepNext ? "<w:keepNext/>" : ""}${spacing}</w:pPr>${content}</w:p>`;
  // Con trỏ đặt ở chỗ điền đầu tiên; không còn chỗ nào phải điền thì ở dòng chữ cuối.
  const texts = outline.lines.flatMap((line, i) => ("text" in line ? [{ i, text: line.text }] : []));
  const markAt = options.marker ? (texts.find(({ text }) => text.includes("[")) ?? texts[texts.length - 1])?.i : undefined;
  return outline.lines
    .map((line, i) => {
      if ("table" in line) return buildTableXml(line.table, options.stylePrefix);
      if ("heading" in line) return paragraph(run(headingText(line.heading, options.stylePrefix), true), true);
      if ("sub" in line) return paragraph(run(line.sub, true), true);
      // Dấu "./." kết thúc nội dung chỉ có ở văn bản theo Nghị định 30.
      const text = options.stylePrefix === "ND30_" ? line.text : line.text.replace(/\.\/\.$/u, ".");
      const lead = line.label === undefined ? "" : run(`${line.label} `, true);
      return paragraph(`${lead}${run(text)}${i === markAt ? `<w:r><w:t>${BODY_MARKER}</w:t></w:r>` : ""}`, options.keepLast === true && i === outline.lines.length - 1);
    })
    .join("");
}

/** Khung nội dung thay cho đoạn chỗ nội dung khi tạo văn bản mới. */
export const outlineForNewDocument = (outline: Pick<Outline, "lines">, stylePrefix: string, body: BodyParagraph): string => buildOutlineXml(outline, { stylePrefix, exactPt: body.exactPt, marker: true, keepLast: true });
