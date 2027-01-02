import type { CleanupBlock } from "../checker/cleanup";

/**
 * Sửa bố cục trong gói OOXML của một khối đoạn: thay dấu Shift+Enter bằng dấu cách, bỏ dấu cách đầu dòng và đặt thụt đầu
 * dòng, gộp các đoạn thành một. Định dạng của từng chữ giữ nguyên; định dạng đoạn lấy theo đoạn đầu khối.
 */

/** Thụt đầu dòng đặt thay cho dấu cách, dấu tab: 10 mm (nằm trong khoảng cho phép của cả hai chuẩn). */
const FIRST_LINE_TWIPS = 567;

const SPACE_TEXT = '<w:t xml:space="preserve"> </w:t>';
const LINE_BREAK = /<w:br(?![^>]*w:type="(?:page|column)")[^>]*\/>/g;
/** Phần tử sau w:ind trong w:pPr theo lược đồ. */
const AFTER_IND = /<w:(contextualSpacing|mirrorIndents|suppressOverlap|jc|textDirection|textAlignment|textboxTightWrap|outlineLvl|divId|cnfStyle|rPr|sectPr|pPrChange)\b/;

const splitPPr = (paragraph: string): { open: string; pPr: string; content: string } => {
  const open = /^<w:p(?:\s[^>]*)?>/.exec(paragraph)![0];
  const rest = paragraph.slice(open.length, -"</w:p>".length);
  const pPr = /^<w:pPr>[\s\S]*?<\/w:pPr>|^<w:pPr\/>/.exec(rest)?.[0] ?? "";
  return { open, pPr, content: rest.slice(pPr.length) };
};

function dropBreaks(content: string, drop: readonly number[]): string {
  let n = -1;
  return content.replace(LINE_BREAK, (br) => {
    n += 1;
    return drop.includes(n) ? SPACE_TEXT : br;
  });
}

/** Bỏ dấu cách, dấu tab đứng trước chữ đầu tiên. */
function trimStart(content: string): string {
  let done = false;
  return content.replace(/<w:tab\/>|<w:t(\s[^>]*)?>([^<]*)<\/w:t>/g, (whole, attrs: string | undefined, text: string | undefined) => {
    if (done) return whole;
    if (text === undefined) return "";
    const trimmed = text.replace(/^(?:\s|&#160;|&#xA0;)+/u, "");
    if (trimmed !== "") done = true;
    return trimmed === text ? whole : `<w:t xml:space="preserve">${trimmed}</w:t>`;
  });
}

function indented(pPr: string): string {
  const inner = pPr === "" || pPr === "<w:pPr/>" ? "" : pPr.slice("<w:pPr>".length, -"</w:pPr>".length);
  const existing = /<w:ind\b([^>]*?)\/>/.exec(inner);
  if (existing && /w:(firstLine|hanging)="(?!0")/.test(existing[1])) return pPr;
  const element = `<w:ind${existing ? existing[1].replace(/\s*w:(firstLine|hanging|firstLineChars|hangingChars)="[^"]*"/g, "") : ""} w:firstLine="${FIRST_LINE_TWIPS}"/>`;
  if (existing) return `<w:pPr>${inner.replace(existing[0], element)}</w:pPr>`;
  const next = AFTER_IND.exec(inner);
  return `<w:pPr>${next ? inner.slice(0, next.index) + element + inner.slice(next.index) : inner + element}</w:pPr>`;
}

const lastRunProps = (content: string): string => [...content.matchAll(/<w:r(?:\s[^>]*)?>(<w:rPr>[\s\S]*?<\/w:rPr>)?/g)].pop()?.[1] ?? "";

/** `changed` là 0 khi gói không có đủ số đoạn của khối (văn bản đã khác lúc rà). */
export function rewriteCleanup(xml: string, block: CleanupBlock): { xml: string; changed: number } {
  const body = /<w:body>([\s\S]*)<\/w:body>/.exec(xml);
  if (!body) return { xml, changed: 0 };
  const count = block.end - block.index + 1;
  const paragraphs = [...body[1].matchAll(/<w:p(?:\s[^>]*)?\/>|<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)];
  if (paragraphs.length < count || /<w:tbl>/.test(body[1])) return { xml, changed: 0 };
  const parts = paragraphs.slice(0, count).map((m, i) => {
    const part = splitPPr(m[0].endsWith("/>") ? `${m[0].slice(0, -2)}></w:p>` : m[0]);
    return { ...part, content: dropBreaks(part.content, block.breaks[i] ?? []) };
  });
  let pPr = parts[0].pPr;
  if (block.indent) {
    parts[0].content = trimStart(parts[0].content);
    pPr = indented(pPr);
  }
  let content = parts[0].content;
  for (const part of parts.slice(1)) {
    const next = trimStart(part.content);
    content = `${content}<w:r>${lastRunProps(content)}${SPACE_TEXT}</w:r>${next}`;
  }
  const first = paragraphs[0];
  const last = paragraphs[count - 1];
  const merged = `${parts[0].open}${pPr}${content}</w:p>`;
  const inner = body[1].slice(0, first.index) + merged + body[1].slice(last.index! + last[0].length);
  const at = body.index + "<w:body>".length;
  return { xml: xml.slice(0, at) + inner + xml.slice(at + body[1].length), changed: 1 };
}
