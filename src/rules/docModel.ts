/**
 * Mô hình định dạng của tài liệu, đọc từ OOXML: đủ để so với fixture (T2A) và để bộ kiểm tra (T13) dùng lại.
 * Chỉ đọc định dạng trực tiếp (không giải style) và chỉ các phần tử cấp thân (bảng và đoạn); khối `w:sdt` bị bỏ qua.
 */

import { convertLegacy, legacyKind } from "../checker/legacyEncoding";
import { breakableSoHieu, foldNoBreak, NO_BREAK_HYPHEN } from "../ooxml/noBreak";

export interface RunProps {
  fontName?: string;
  sizePt?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  /** Màu chữ (w:color) dạng RRGGBB viết hoa, hoặc "auto"; không có nếu không khai báo. */
  color?: string;
}

/** Màu nhìn như đen: tự động hoặc rất gần đen (Word gọi "Black, Text 1, Lighter 5%"). */
export function isBlack(color: string | undefined): boolean {
  if (color === undefined || color === "auto") return true;
  const channels = /^([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})$/i.exec(color);
  return channels === null || channels.slice(1).every((hex) => parseInt(hex, 16) <= 0x26);
}

export interface ParagraphModel extends RunProps {
  kind: "paragraph";
  text: string;
  align?: "left" | "center" | "right" | "both";
  spaceBeforePt?: number;
  spaceAfterPt?: number;
  lineMultiple?: number;
  lineExactPt?: number;
  lineAtLeastPt?: number;
  firstLineIndentMm?: number;
  leftIndentMm?: number;
  /** Thụt treo (mm) của dòng gạch đầu dòng. */
  hangingIndentMm?: number;
  /** Mã style của đoạn (w:pStyle); đoạn không khai báo thì dùng style mặc định của tài liệu. */
  styleId?: string;
  /** Độ dài (mm) của các đường thẳng nổi neo trong đoạn. */
  floatingLinesMm?: number[];
  borderBottom?: boolean;
  /** Phần chữ đậm ở đầu đoạn (tính từ đầu đoạn), chỉ ghi khi sau đó còn chữ không đậm; số thứ tự ở trước có thể không đậm. */
  boldLead?: string;
  /** Đoạn mở đầu bằng chữ không đậm nhưng phía sau có chữ đậm. */
  boldInside?: true;
  /** Đoạn vừa có chữ nghiêng vừa có chữ đứng. */
  italicMixed?: true;
  /** Đoạn có xuống dòng bằng Shift+Enter: nhiều dòng chữ nằm chung một đoạn. */
  softBreak?: true;
  /** Chữ của từng dòng khi đoạn có xuống dòng bằng Shift+Enter. */
  breakLines?: string[];
  /** Phông cũ (TCVN3, VNI) đặt trên chữ của đoạn. */
  legacyFonts?: string[];
  /** Chữ của đoạn sau khi chuyển mã sang Unicode (chỉ có khi đoạn dùng phông cũ). */
  unicodeText?: string;
  /** Đoạn mang thứ không được xoá hay gộp: ngắt trang, ảnh, hộp chữ, đối tượng, trường, chú thích. */
  hasObject?: true;
  /** Đoạn đánh số hoặc gạch đầu dòng tự động của Word. */
  numbered?: true;
  /** Đoạn có hình vẽ không đọc được là đường thẳng (ảnh, nhóm hình, hộp chữ…). */
  otherDrawing?: true;
  /** Số hiệu còn dấu gạch nối thường (Word có thể ngắt dòng ở giữa), ví dụ "30/2020/NĐ-CP"; không có nếu không có. */
  breakableSoHieu?: string[];
  /** "Keep with next": đoạn nằm cùng trang với đoạn liền sau (w:keepNext); chỉ ghi khi đoạn khai báo hoặc style có. */
  keepNext?: boolean;
  /** Các màu khác đen đặt trực tiếp trên chữ trong đoạn (kể cả chữ không ở đầu đoạn). */
  textColors?: string[];
  /** Đoạn mang ngắt phần (w:sectPr): phần kết thúc ở đoạn này; `restart` là số trang bắt đầu nếu phần đó đánh số lại. */
  sectionEnd?: { restart?: number };
  /** Đoạn mang nhãn tự đánh số "Phụ lục ..." (số do Word sinh ra nên không nằm trong `text`). */
  autoAppendix?: true;
}

export interface TableModel {
  kind: "table";
  widthMm?: number;
  indentMm?: number;
  columnsMm: number[];
  /** Mọi đường viền của bảng được khai báo rõ là không có. */
  bordersNone: boolean;
  /** hàng → ô → các đoạn trong ô. */
  rows: ParagraphModel[][][];
  /** Chỉ các ô gộp: chiếm nhiều cột (`span`) hoặc là phần nối tiếp của ô gộp dọc (`continued`); không có nếu bảng không gộp ô. */
  merges?: CellMerge[];
  /** Số hàng đầu bảng được đặt lặp lại khi sang trang (w:tblHeader); không có nếu không đặt. */
  repeatedRows?: number;
}

export interface CellMerge {
  row: number;
  col: number;
  span: number;
  continued: boolean;
}

export interface PageModel {
  widthMm: number;
  heightMm: number;
  marginsMm: { top: number; bottom: number; left: number; right: number };
  headerDistanceMm: number;
  footerDistanceMm: number;
  /** Trang đầu khác biệt. */
  titlePg: boolean;
  /** Có trường số trang PAGE trong một header. */
  pageNumberInHeader: boolean;
}

export type Block = ParagraphModel | TableModel;

export interface DocModel {
  page: PageModel;
  blocks: Block[];
  /** Số trang bắt đầu của phần cuối nếu phần đó đánh số lại (w:pgNumType w:start). */
  lastRestart?: number;
}

export interface DocParts {
  documentXml: string;
  headerXmls?: string[];
}

const TWIP_MM = 25.4 / 1440;
const EMU_MM = 1 / 36000;

const round = (value: number, digits: number): number => Math.round(value * 10 ** digits) / 10 ** digits;
const twipsToMm = (twips: number): number => round(twips * TWIP_MM, 1);

function attr(tag: string, name: string): string | undefined {
  return new RegExp(`\\bw:${name}="([^"]*)"`).exec(tag)?.[1];
}

function firstTag(xml: string, name: string): string | undefined {
  return new RegExp(`<w:${name}(?=[\\s>/])[^>]*>`).exec(xml)?.[0];
}

function decode(text: string): string {
  return text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

/** Vị trí kết thúc của phần tử `w:tag` bắt đầu tại `start`, có tính phần tử cùng tên lồng bên trong. */
function elementEnd(xml: string, start: number, tag: string): number {
  const gt = xml.indexOf(">", start);
  if (gt < 0) return xml.length;
  if (xml[gt - 1] === "/") return gt + 1;
  const token = new RegExp(`<(/?)w:${tag}(?=[\\s>/])[^>]*?(/?)>`, "g");
  token.lastIndex = gt + 1;
  let depth = 1;
  let match: RegExpExecArray | null;
  while (depth > 0 && (match = token.exec(xml)) !== null) {
    if (match[1] === "/") depth -= 1;
    else if (match[2] !== "/") depth += 1;
  }
  return depth === 0 ? token.lastIndex : xml.length;
}

/** Các phần tử `w:tag` ở cấp ngoài cùng của `xml`. */
function elements(xml: string, tag: string): string[] {
  const open = new RegExp(`<w:${tag}(?=[\\s>/])`, "g");
  const out: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = open.exec(xml)) !== null) {
    const end = elementEnd(xml, match.index, tag);
    out.push(xml.slice(match.index, end));
    open.lastIndex = end;
  }
  return out;
}

function readRunProps(rPr: string): RunProps {
  const props: RunProps = {};
  const fonts = firstTag(rPr, "rFonts");
  const name = fonts ? (attr(fonts, "ascii") ?? attr(fonts, "hAnsi")) : undefined;
  if (name) props.fontName = name;
  const size = firstTag(rPr, "sz");
  if (size) props.sizePt = Number(attr(size, "val")) / 2;
  const flag = (tagName: string): boolean | undefined => {
    const tag = firstTag(rPr, tagName);
    if (!tag) return undefined;
    const value = attr(tag, "val");
    return value !== "0" && value !== "false" && value !== "none";
  };
  const bold = flag("b");
  if (bold !== undefined) props.bold = bold;
  const italic = flag("i");
  if (italic !== undefined) props.italic = italic;
  const underline = flag("u");
  if (underline !== undefined) props.underline = underline;
  const color = attr(firstTag(rPr, "color") ?? "", "val");
  if (color) props.color = color.toLowerCase() === "auto" ? "auto" : color.toUpperCase();
  return props;
}

function stripFallback(xml: string): string {
  return xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, "");
}

function restartOf(sectPr: string): number | undefined {
  const start = attr(firstTag(sectPr, "pgNumType") ?? "", "start");
  return start === undefined ? undefined : Number(start);
}

const VML_UNIT_MM: Record<string, number> = { pt: 25.4 / 72, in: 25.4, cm: 10, mm: 1, px: 25.4 / 96 };

/** Độ dài (mm) của một đường thẳng vẽ bằng Shapes > Line (kiểu mới hoặc kiểu cũ của file .doc); undefined nếu là hình khác. */
function lineLengthMm(drawing: string): number | undefined {
  if (/<(?:wpg:wgp|wpc:wpc|v:group)\b/.test(drawing)) return undefined;
  if (/prst="(?:line|straightConnector1)"/.test(drawing)) return round(Number(/<wp:extent\b[^>]*\bcx="(\d+)"/.exec(drawing)?.[1] ?? 0) * EMU_MM, 1);
  const ends = /<v:line\b/.test(drawing) ? ["from", "to"].map((name) => new RegExp(`\\b${name}="(-?[\\d.]+)(pt|in|cm|mm|px)?,`).exec(drawing)) : [];
  if (ends.length !== 2 || !ends[0] || !ends[1]) return undefined;
  const at = (m: RegExpExecArray): number => Number(m[1]) * VML_UNIT_MM[m[2] ?? "px"];
  return round(Math.abs(at(ends[1]) - at(ends[0])), 1);
}

export function readParagraph(raw: string): ParagraphModel {
  const xml = stripFallback(raw);
  const model: ParagraphModel = { kind: "paragraph", text: "" };
  const pPr = /<w:pPr>([\s\S]*?)<\/w:pPr>/.exec(xml)?.[1] ?? "";
  // Phần dấu đoạn (rPr trong pPr) tách riêng để không lẫn với thuộc tính của run.
  const markRPr = /<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(pPr)?.[1] ?? "";
  const pPrOnly = pPr.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/, "");

  const sectPr = /<w:sectPr\b[\s\S]*?<\/w:sectPr>/.exec(pPrOnly)?.[0];
  if (sectPr) {
    const restart = restartOf(sectPr);
    model.sectionEnd = restart === undefined ? {} : { restart };
  }

  const styleTag = firstTag(pPrOnly, "pStyle");
  const styleId = styleTag ? attr(styleTag, "val") : undefined;
  if (styleId) model.styleId = styleId;

  const jc = firstTag(pPrOnly, "jc");
  const align = jc ? attr(jc, "val") : undefined;
  if (align === "left" || align === "center" || align === "right" || align === "both") model.align = align;

  const spacing = firstTag(pPrOnly, "spacing");
  if (spacing) {
    const before = attr(spacing, "before");
    const after = attr(spacing, "after");
    const line = attr(spacing, "line");
    const rule = attr(spacing, "lineRule") ?? "auto";
    if (before !== undefined) model.spaceBeforePt = Number(before) / 20;
    if (after !== undefined) model.spaceAfterPt = Number(after) / 20;
    if (line !== undefined) {
      if (rule === "exact") model.lineExactPt = Number(line) / 20;
      else if (rule === "atLeast") model.lineAtLeastPt = Number(line) / 20;
      else model.lineMultiple = round(Number(line) / 240, 2);
    }
  }

  const ind = firstTag(pPrOnly, "ind");
  if (ind) {
    const first = attr(ind, "firstLine");
    const left = attr(ind, "left") ?? attr(ind, "start");
    if (first !== undefined) model.firstLineIndentMm = twipsToMm(Number(first));
    if (left !== undefined) model.leftIndentMm = twipsToMm(Number(left));
    const hanging = attr(ind, "hanging");
    if (hanging !== undefined) model.hangingIndentMm = twipsToMm(Number(hanging));
  }

  const keepNext = firstTag(pPrOnly, "keepNext");
  if (keepNext) model.keepNext = attr(keepNext, "val") !== "0" && attr(keepNext, "val") !== "false";

  if (/<w:pBdr>[\s\S]*?<w:bottom\b(?![^>]*w:val="(?:none|nil)")[^>]*>/.test(pPrOnly)) model.borderBottom = true;

  const drawings = [...xml.matchAll(/<w:(drawing|pict|object)\b[\s\S]*?<\/w:\1>/g)].map((m) => lineLengthMm(m[0]));
  const lines = drawings.filter((length): length is number => length !== undefined);
  if (lines.length > 0) model.floatingLinesMm = lines;
  if (lines.length < drawings.length) model.otherDrawing = true;

  const runs = elements(xml.replace(/<w:pPr>[\s\S]*?<\/w:pPr>/, ""), "r");
  let text = "";
  let runProps: string | undefined;
  const pieces: Array<{ text: string; bold: boolean; italic: boolean }> = [];
  const colors = new Set<string>();
  const legacy = new Set<string>();
  const rows: string[] = [""];
  let unicode = "";
  for (const run of runs) {
    const own = /<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(run)?.[1] ?? "";
    const font = readRunProps(own).fontName;
    const old = legacyKind(font) !== undefined;
    let piece = "";
    for (const m of run.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\s*\/>|<w:noBreakHyphen\s*\/>|<w:softHyphen\s*\/>|<w:br(?![^>]*w:type="(?:page|column)")[^>]*>/g)) {
      if (m[0].startsWith("<w:br")) {
        rows.push("");
        continue;
      }
      // Trong phông TCVN3, byte của chữ "ư" trùng mã gạch nối tùy chọn nên Word ghi thành <w:softHyphen/>.
      if (m[0].startsWith("<w:softHyphen") && !old) continue;
      const part = m[1] !== undefined ? decode(m[1]) : m[0].startsWith("<w:tab") ? "\t" : m[0].startsWith("<w:softHyphen") ? "\u00ad" : NO_BREAK_HYPHEN;
      piece += part;
      rows[rows.length - 1] += part;
    }
    if (old && piece.trim() !== "") legacy.add(font!);
    unicode += convertLegacy(piece, font);
    const rPr = piece === "" ? "" : own;
    if (piece !== "" && runProps === undefined) runProps = rPr;
    const color = piece.trim() === "" ? undefined : readRunProps(rPr).color;
    if (color !== undefined && !isBlack(color)) colors.add(color);
    if (piece !== "") pieces.push({ text: piece, bold: readRunProps(rPr).bold === true, italic: readRunProps(rPr).italic === true });
    text += piece;
  }
  // Gạch nối không ngắt đọc thành U+2011 để biết số hiệu nào còn gạch nối thường; các quy tắc khác đọc "-" như cũ.
  const breakable = breakableSoHieu(text);
  if (breakable.length > 0) model.breakableSoHieu = breakable;
  model.text = foldNoBreak(text);
  const lead = boldLeadOf(pieces);
  if (lead !== undefined) model.boldLead = foldNoBreak(lead);
  const words = pieces.filter((piece) => /\p{L}/u.test(piece.text));
  if (words.length > 0 && !words[0].bold && words.some((piece) => piece.bold)) model.boldInside = true;
  if (words.some((piece) => piece.italic) && words.some((piece) => !piece.italic)) model.italicMixed = true;
  if (/<w:(?:br\b[^>]*w:type="(?:page|column)"|drawing\b|pict\b|object\b|instrText\b|fldSimple\b|fldChar\b|footnoteReference\b|endnoteReference\b|commentReference\b|sym\b|bookmarkStart\b(?![^>]*w:name="_))/.test(xml)) model.hasObject = true;
  if (/<w:numPr>/.test(xml)) model.numbered = true;
  if (rows.length > 1) {
    model.softBreak = true;
    model.breakLines = rows.map(foldNoBreak);
  }
  if (legacy.size > 0) {
    model.legacyFonts = [...legacy];
    model.unicodeText = foldNoBreak(unicode);
  }
  Object.assign(model, readRunProps(runProps ?? markRPr));
  if (colors.size > 0) model.textColors = [...colors];
  return model;
}

function boldLeadOf(pieces: ReadonlyArray<{ text: string; bold: boolean }>): string | undefined {
  let lead = "";
  let seen = false;
  for (const { text, bold } of pieces) {
    if (bold) seen = true;
    else if (text.trim() !== "" && (seen || !/^\s*(?:(?:\d{1,2}\.)+|[IVXLC]+[.-])\s*$/u.test(lead + text))) return seen ? lead : undefined;
    lead += text;
  }
  return undefined;
}

function readTable(xml: string): TableModel {
  const tblPr = /<w:tblPr>([\s\S]*?)<\/w:tblPr>/.exec(xml)?.[1] ?? "";
  const width = firstTag(tblPr, "tblW");
  const indent = firstTag(tblPr, "tblInd");
  const borders = /<w:tblBorders>([\s\S]*?)<\/w:tblBorders>/.exec(tblPr)?.[1];
  const sides = borders ? [...borders.matchAll(/<w:(?:top|left|bottom|right|insideH|insideV)\b[^>]*>/g)].map((m) => attr(m[0], "val")) : [];
  const grid = [...(/<w:tblGrid>([\s\S]*?)<\/w:tblGrid>/.exec(xml)?.[1] ?? "").matchAll(/<w:gridCol\b[^>]*>/g)].map((m) => twipsToMm(Number(attr(m[0], "w"))));
  const rowElements = elements(xml.replace(/<w:tblPr>[\s\S]*?<\/w:tblPr>/, ""), "tr");
  const rowsXml = rowElements.map((row) => elements(row, "tc"));
  const rowFlag = (row: string, name: string): boolean => {
    const tag = firstTag(/^<w:tr(?:\s[^>]*)?>[\s\S]*?<w:trPr>([\s\S]*?)<\/w:trPr>/.exec(row.split("<w:tc>")[0])?.[1] ?? "", name);
    return tag !== undefined && attr(tag, "val") !== "0" && attr(tag, "val") !== "false";
  };
  const repeats = rowElements.map((row) => rowFlag(row, "tblHeader"));
  const repeatedRows = repeats.includes(false) ? repeats.indexOf(false) : repeats.length;
  const merges: CellMerge[] = [];
  rowsXml.forEach((cells, row) =>
    cells.forEach((cell, col) => {
      const tcPr = /^<w:tc(?:\s[^>]*)?>\s*<w:tcPr>([\s\S]*?)<\/w:tcPr>/.exec(cell)?.[1] ?? "";
      const span = Number(attr(firstTag(tcPr, "gridSpan") ?? "", "val") ?? 1);
      const vMerge = firstTag(tcPr, "vMerge");
      const continued = vMerge !== undefined && attr(vMerge, "val") !== "restart";
      if (span > 1 || continued) merges.push({ row, col, span, continued });
    }),
  );
  const table: TableModel = {
    kind: "table",
    columnsMm: grid,
    bordersNone: sides.length > 0 && sides.every((value) => value === "none" || value === "nil"),
    rows: rowsXml.map((cells) => cells.map((cell) => elements(cell.replace(/<w:tcPr>[\s\S]*?<\/w:tcPr>/, ""), "p").map(readParagraph))),
  };
  if (merges.length > 0) table.merges = merges;
  if (repeatedRows > 0) table.repeatedRows = repeatedRows;
  if (width && attr(width, "type") === "dxa") table.widthMm = twipsToMm(Number(attr(width, "w")));
  if (indent) table.indentMm = twipsToMm(Number(attr(indent, "w")));
  return table;
}

function readBlocks(body: string, appendix: ReadonlySet<string>): Block[] {
  const blocks: Block[] = [];
  const open = /<w:(tbl|p)(?=[\s>/])/g;
  let match: RegExpExecArray | null;
  while ((match = open.exec(body)) !== null) {
    const end = elementEnd(body, match.index, match[1]);
    const xml = body.slice(match.index, end);
    const block = match[1] === "tbl" ? readTable(xml) : readParagraph(xml);
    if (block.kind === "paragraph" && appendix.size > 0) {
      const numPr = /<w:numPr>([\s\S]*?)<\/w:numPr>/.exec(xml)?.[1] ?? "";
      if (appendix.has(`${attr(firstTag(numPr, "numId") ?? "", "val")}/${attr(firstTag(numPr, "ilvl") ?? "", "val") ?? "0"}`)) block.autoAppendix = true;
    }
    blocks.push(block);
    open.lastIndex = end;
  }
  return blocks;
}

function readPage(documentXml: string, headerXmls: readonly string[]): PageModel {
  const sections = [...documentXml.matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)];
  const sect = sections.length > 0 ? sections[sections.length - 1][0] : "";
  const size = firstTag(sect, "pgSize") ?? firstTag(sect, "pgSz") ?? "";
  const mar = firstTag(sect, "pgMar") ?? "";
  const mm = (tag: string, name: string): number => twipsToMm(Number(attr(tag, name) ?? 0));
  return {
    widthMm: mm(size, "w"),
    heightMm: mm(size, "h"),
    marginsMm: { top: mm(mar, "top"), bottom: mm(mar, "bottom"), left: mm(mar, "left"), right: mm(mar, "right") },
    headerDistanceMm: mm(mar, "header"),
    footerDistanceMm: mm(mar, "footer"),
    titlePg: /<w:titlePg\b(?![^>]*w:val="(?:0|false)")/.test(sect),
    pageNumberInHeader: headerXmls.some((xml) => /<w:instrText\b[^>]*>[^<]*\bPAGE\b/.test(xml) || /<w:fldSimple\b[^>]*w:instr="[^"]*\bPAGE\b/.test(xml)),
  };
}

export function extractDocModel(parts: DocParts): DocModel {
  const body = /<w:body>([\s\S]*)<\/w:body>/.exec(parts.documentXml)?.[1] ?? "";
  const last = /<w:sectPr\b(?:(?!<w:sectPr\b)[\s\S])*?<\/w:sectPr>\s*$/.exec(body)?.[0];
  const lastRestart = last === undefined ? undefined : restartOf(last);
  // Chỉ bỏ sectPr cấp thân ở cuối; các sectPr nằm trong đoạn là ngắt phần và được giữ.
  return { page: readPage(parts.documentXml, parts.headerXmls ?? []), blocks: readBlocks(last === undefined ? body : body.slice(0, body.length - last.length), appendixLevels(parts.documentXml)), ...(lastRestart === undefined ? {} : { lastRestart }) };
}

/** Các cấp danh sách có nhãn "Phụ lục %1", dạng "numId/ilvl"; đọc từ phần numbering nằm trong gói OOXML của thân. */
function appendixLevels(packageXml: string): Set<string> {
  const numbering = /<w:numbering\b[\s\S]*?<\/w:numbering>/.exec(packageXml)?.[0] ?? "";
  const levels = new Map<string, string[]>();
  for (const [, id, inner] of numbering.matchAll(/<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g)) {
    levels.set(id, [...inner.matchAll(/<w:lvl\b[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g)].filter((m) => /<w:lvlText\b[^>]*w:val="Phụ lục/iu.test(m[2])).map((m) => m[1]));
  }
  const out = new Set<string>();
  for (const [, num, inner] of numbering.matchAll(/<w:num\b[^>]*w:numId="(\d+)"[^>]*>([\s\S]*?)<\/w:num>/g)) {
    for (const level of levels.get(/<w:abstractNumId\b[^>]*w:val="(\d+)"/.exec(inner)?.[1] ?? "") ?? []) out.add(`${num}/${level}`);
  }
  return out;
}

/** Chuỗi công khai của thể thức, giữ nguyên khi ẩn danh. */
const PUBLIC_TEXTS: ReadonlySet<string> = new Set(["CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", "Độc lập - Tự do - Hạnh phúc", "ĐẢNG CỘNG SẢN VIỆT NAM", "Nơi nhận:", "STT"]);
/** Nhãn đầu dòng được giữ, phần sau bị thay. */
const LABELS: readonly string[] = ["Kính gửi:", "Kính trình:", "Số:", "V/v", "Lưu:", "Căn cứ"];

function anonymizeText(text: string): string {
  const trimmed = text.trim();
  if (trimmed === "") return text;
  if (PUBLIC_TEXTS.has(trimmed)) return trimmed;
  const label = LABELS.find((candidate) => trimmed.startsWith(candidate));
  return label ? `${label} […]` : "[…]";
}

function anonymizeParagraph(p: ParagraphModel): ParagraphModel {
  // Số hiệu là nội dung của người dùng: chỉ giữ số lượng, không giữ chữ.
  return { ...p, text: anonymizeText(p.text), ...(p.breakLines ? { breakLines: p.breakLines.map(anonymizeText) } : {}), ...(p.unicodeText !== undefined ? { unicodeText: anonymizeText(p.unicodeText) } : {}), ...(p.breakableSoHieu ? { breakableSoHieu: p.breakableSoHieu.map(() => "[…]") } : {}) };
}

/** Bản sao đã ẩn danh: giữ nguyên toàn bộ định dạng, chỉ chữ thể thức công khai và nhãn đầu dòng còn lại. */
export function anonymizeModel(model: DocModel): DocModel {
  return {
    page: model.page,
    blocks: model.blocks.map((block) =>
      block.kind === "paragraph" ? anonymizeParagraph(block) : { ...block, rows: block.rows.map((row) => row.map((cell) => cell.map(anonymizeParagraph))) },
    ),
  };
}
