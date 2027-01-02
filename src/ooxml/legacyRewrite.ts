import { convertLegacy, legacyKind, startsWithVniMark } from "../checker/legacyEncoding";
import { parseStyleTable, resolveParagraph } from "./styleResolver";

/**
 * Chuyển mã phông cũ ngay trong gói OOXML của một hay nhiều đoạn: đổi chữ trong từng `<w:t>` của run dùng phông cũ rồi đặt
 * phông Unicode cho run đó; đậm, nghiêng, cỡ chữ, màu giữ nguyên. Run không dùng phông cũ không bị đụng.
 */

const UNICODE_FONT = "Times New Roman";
const RFONTS = `<w:rFonts w:ascii="${UNICODE_FONT}" w:hAnsi="${UNICODE_FONT}" w:eastAsia="${UNICODE_FONT}" w:cs="${UNICODE_FONT}"/>`;

const decode = (s: string): string => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const encode = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fontOf = (rPr: string): string | undefined => /<w:rFonts\b[^>]*?\bw:(?:ascii|hAnsi)="([^"]*)"/.exec(rPr)?.[1];

/** Đặt phông Unicode vào một `<w:rPr>` (w:rStyle phải đứng trước w:rFonts theo lược đồ). */
function withFont(rPr: string): string {
  if (rPr === "") return `<w:rPr>${RFONTS}</w:rPr>`;
  if (/<w:rFonts\b[^>]*\/>/.test(rPr)) return rPr.replace(/<w:rFonts\b[^>]*\/>/, RFONTS);
  return rPr.replace(/^<w:rPr>(<w:rStyle\b[^>]*\/>)?/, (_, style: string | undefined) => `<w:rPr>${style ?? ""}${RFONTS}`);
}

interface Text {
  start: number;
  end: number;
  value: string;
  font: string;
}

function rewriteBody(body: string, styleFont: (pPr: string) => string | undefined): { body: string; changed: number } {
  const edits: Array<{ start: number; end: number; value: string }> = [];
  const texts: Text[] = [];
  let changed = 0;
  // Chạy lần lượt: đầu đoạn (phông của style), đầu run (phông của run), chữ.
  const token = /<w:pPr>[\s\S]*?<\/w:pPr>|<w:p(?=[\s>/])[^>]*>|<w:r(?:\s[^>]*)?>(<w:rPr>[\s\S]*?<\/w:rPr>)?|<\/w:r>|<w:t(?:\s[^>]*)?>[^<]*<\/w:t>|<w:softHyphen\s*\/>/g;
  let inherited: string | undefined = styleFont("");
  const stack: Array<string | undefined> = [];
  let match: RegExpExecArray | null;
  while ((match = token.exec(body)) !== null) {
    const [whole, rPr = ""] = match;
    const start = match.index;
    const end = start + whole.length;
    if (whole.startsWith("<w:pPr>")) {
      inherited = styleFont(whole);
      const mark = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(whole);
      if (mark && legacyKind(fontOf(mark[0]))) edits.push({ start: start + mark.index, end: start + mark.index + mark[0].length, value: withFont(mark[0]) });
    } else if (whole.startsWith("<w:p")) {
      inherited = styleFont("");
    } else if (whole === "</w:r>") {
      stack.pop();
    } else if (whole.startsWith("<w:r")) {
      const font = fontOf(rPr) ?? inherited;
      stack.push(font);
      if (!legacyKind(font)) continue;
      const open = whole.slice(0, whole.length - rPr.length);
      edits.push({ start, end, value: open + withFont(rPr) });
      changed += 1;
    } else {
      const font = stack[stack.length - 1];
      if (!font || !legacyKind(font)) continue;
      if (whole.startsWith("<w:softHyphen")) texts.push({ start, end, value: "\u00ad", font });
      else texts.push({ start, end, value: decode(whole.slice(whole.indexOf(">") + 1, -"</w:t>".length)), font });
    }
  }
  // VNI: dấu phụ bị tách sang run sau thì đưa về run chứa nguyên âm.
  for (let i = 1; i < texts.length; i += 1) {
    const [before, text] = [texts[i - 1], texts[i]];
    if (legacyKind(text.font) === "vni" && before.value !== "" && startsWithVniMark(text.value)) {
      before.value += text.value[0];
      text.value = text.value.slice(1);
    }
  }
  for (const { start, end, value, font } of texts) edits.push({ start, end, value: `<w:t xml:space="preserve">${encode(convertLegacy(value, font))}</w:t>` });
  edits.sort((a, b) => a.start - b.start);
  let out = "";
  let last = 0;
  for (const edit of edits) {
    out += body.slice(last, edit.start) + edit.value;
    last = edit.end;
  }
  return { body: out + body.slice(last), changed };
}

/** `changed` là số run đã đổi phông (0: không có chữ phông cũ). */
export function rewriteLegacy(xml: string): { xml: string; changed: number } {
  const found = /<w:body>([\s\S]*)<\/w:body>/.exec(xml);
  if (!found) return { xml, changed: 0 };
  const styles = parseStyleTable(/<w:styles\b[\s\S]*<\/w:styles>/.exec(xml)?.[0] ?? "");
  const styleFont = (pPr: string): string | undefined => {
    const styleId = /<w:pStyle\b[^>]*w:val="([^"]*)"/.exec(pPr)?.[1];
    return resolveParagraph({ kind: "paragraph", text: "", styleId }, styles).fontName;
  };
  const result = rewriteBody(found[1], styleFont);
  const at = found.index + "<w:body>".length;
  return { xml: xml.slice(0, at) + result.body + xml.slice(at + found[1].length), changed: result.changed };
}
