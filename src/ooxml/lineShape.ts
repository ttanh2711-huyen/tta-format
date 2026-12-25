/**
 * Đường thẳng nổi (Insert > Shapes > Line) neo trong một đoạn, như file mẫu: nằm dưới dòng chữ của đoạn chứa nó,
 * canh giữa theo cột và đi theo đoạn khi di chuyển. Dùng cho đường kẻ dưới cơ quan ban hành, tiêu ngữ và tiêu
 * đề Đảng, trích yếu. Chỉ phần DrawingML (không có phần dự phòng VML), cần Word 2010 trở lên.
 */

const EMU_PER_MM = 36000;
const EMU_PER_TWIP = 635;
const EMU_PER_PT = 12700;
/** Độ dày nét: 0,75 pt, như đường thẳng mặc định của Word. */
const LINE_WIDTH_EMU = 9525;

/** Hệ số chiều cao một dòng đơn của Times New Roman so với cỡ chữ. */
const SINGLE_LINE_FACTOR = 1.15;
/** Khoảng đệm (pt) giữa chân dòng chữ và đường kẻ, theo file mẫu (đường cách đỉnh đoạn 17,9 pt với chữ 13 pt). */
const GAP_BELOW_TEXT_PT = 3;

export interface LineShapeInput {
  /** Độ dài đường kẻ (mm). */
  lengthMm: number;
  /** Bề rộng của cột chứa đoạn (twips), để canh đường kẻ vào giữa. */
  columnTwips: number;
  /** Cỡ chữ của dòng chữ mà đường kẻ nằm dưới (pt). */
  textSizePt: number;
  /** Số dòng mà chữ của đoạn chiếm (mặc định 1); đường kẻ nằm dưới dòng cuối. */
  textLines?: number;
  /** Mã hình, duy nhất trong tài liệu. */
  id: number;
}

const NAMESPACES =
  ' xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"';

/** Mã hình của đường kẻ dưới trích yếu. */
const TITLE_LINE_ID = 104;

/** Khoảng cách (pt) từ đỉnh đoạn tới đường kẻ. */
export function lineOffsetPt(textSizePt: number, textLines = 1): number {
  return textSizePt * SINGLE_LINE_FACTOR * Math.max(1, textLines) + GAP_BELOW_TEXT_PT;
}

/** Run chứa đường thẳng nổi; chèn vào đầu đoạn mà đường kẻ nằm dưới. */
export function lineShapeRun(input: LineShapeInput): string {
  const columnEmu = input.columnTwips * EMU_PER_TWIP;
  const left = Math.max(0, Math.round((columnEmu - Math.round(input.lengthMm * EMU_PER_MM)) / 2));
  const top = Math.round(lineOffsetPt(input.textSizePt, input.textLines) * EMU_PER_PT);
  return shapeRun(input.lengthMm, input.id, `<wp:posOffset>${left}</wp:posOffset>`, "paragraph", top);
}

function shapeRun(lengthMm: number, id: number, horizontal: string, verticalFrom: "paragraph" | "line", topEmu: number, namespaces = ""): string {
  const length = Math.round(lengthMm * EMU_PER_MM);
  const name = `Straight Connector ${id}`;
  return (
    `<w:r><w:rPr><w:noProof/></w:rPr><mc:AlternateContent${namespaces}><mc:Choice Requires="wps"><w:drawing>` +
    `<wp:anchor distT="0" distB="0" distL="114300" distR="114300" simplePos="0" relativeHeight="${251658240 + id}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">` +
    `<wp:simplePos x="0" y="0"/>` +
    `<wp:positionH relativeFrom="column">${horizontal}</wp:positionH>` +
    `<wp:positionV relativeFrom="${verticalFrom}"><wp:posOffset>${topEmu}</wp:posOffset></wp:positionV>` +
    `<wp:extent cx="${length}" cy="0"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/>` +
    `<wp:docPr id="${id}" name="${name}"/><wp:cNvGraphicFramePr/>` +
    `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">` +
    `<wps:wsp><wps:cNvCnPr/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${length}" cy="0"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom>` +
    `<a:ln w="${LINE_WIDTH_EMU}"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln></wps:spPr><wps:bodyPr/></wps:wsp>` +
    `</a:graphicData></a:graphic></wp:anchor></w:drawing></mc:Choice></mc:AlternateContent></w:r>`
  );
}

/**
 * Đường kẻ dưới trích yếu, canh giữa vùng chữ. Neo trong đoạn trống ngay dưới trích yếu thì đo từ đỉnh đoạn đó; neo ở cuối đoạn trích yếu
 * (`belowLinePt` là cỡ chữ) thì đo từ dòng chứa điểm neo, tức dòng cuối cùng, nên trích yếu mấy dòng cũng đúng chỗ.
 */
export function titleLineRun(lengthMm: number, belowLinePt?: number): string {
  const top = belowLinePt === undefined ? GAP_BELOW_TEXT_PT : lineOffsetPt(belowLinePt);
  return shapeRun(lengthMm, TITLE_LINE_ID, "<wp:align>center</wp:align>", belowLinePt === undefined ? "paragraph" : "line", Math.round(top * EMU_PER_PT), NAMESPACES);
}

/** Đoạn trống cao 6 pt dưới trích yếu, chứa đường thẳng (Insert > Shapes > Line) dài `lengthMm`, canh giữa vùng chữ. */
export function titleLineParagraph(lengthMm: number): string {
  return `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="120" w:lineRule="exact"/><w:jc w:val="center"/></w:pPr>${titleLineRun(lengthMm)}</w:p>`;
}

const RUN = /<w:r(?:\s[^>]*)?>(?:(?!<w:r[\s>])[\s\S])*?<\/w:r>/g;

/**
 * Vẽ (hoặc vẽ lại) đường kẻ dưới trích yếu trong gói OOXML lấy từ `getOoxml()` của một đoạn: bỏ các đường thẳng cũ trong đoạn, thêm đường mới
 * ở cuối đoạn. `changed` là 0 khi không đọc được đoạn hoặc đoạn có hình vẽ khác, để không làm mất hình của người dùng.
 */
export function rewriteTitleLine(xml: string, lengthMm: number, sizePt: number): { xml: string; changed: number } {
  const body = /<w:body>([\s\S]*)<\/w:body>/.exec(xml);
  const p = body && /<w:p(?:\s[^>]*)?>(?:(?!<w:p[\s>])[\s\S])*?<\/w:p>/.exec(body[1]);
  if (!body || !p) return { xml, changed: 0 };
  const stripped = p[0].replace(RUN, (run) => (/<w:(?:drawing|pict)\b/.test(run) && !/<w:t[\s>]|<(?:wpg:wgp|wpc:wpc|v:group)\b/.test(run) && /prst="(?:line|straightConnector1)"|<v:line\b/.test(run) ? "" : run));
  if (/<w:(?:drawing|pict|object)\b/.test(stripped)) return { xml, changed: 0 };
  const hasText = /<w:t(?:\s[^>]*)?>[^<]*\S[^<]*<\/w:t>/.test(stripped);
  const next = `${stripped.slice(0, -"</w:p>".length)}${titleLineRun(lengthMm, hasText ? sizePt : undefined)}</w:p>`;
  const start = body.index + "<w:body>".length + p.index;
  return { xml: xml.slice(0, start) + next + xml.slice(start + p[0].length), changed: 1 };
}

/** Đổi độ dài đường kẻ cho cột rộng `columnTwips` (mm); không vượt bề rộng cột. */
export function clampLineMm(lengthMm: number, columnTwips: number): number {
  return Math.min(lengthMm, (columnTwips * 25.4) / 1440);
}
