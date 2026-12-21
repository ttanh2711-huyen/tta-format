/**
 * Đặt "Keep with next" (`<w:keepNext/>`) cho đoạn trong gói OOXML lấy từ `getOoxml()` của một đoạn. API Word không đặt được
 * thuộc tính này trực tiếp cho một đoạn (chỉ có ở style), nên đi qua OOXML như giãn dòng Exactly.
 */

export interface KeepNextRewrite {
  xml: string;
  /** 1 nếu đã đặt, 0 nếu đoạn đã có sẵn hoặc không tìm thấy đoạn. */
  changed: number;
}

/** Phần tử sau w:keepNext trong w:pPr theo lược đồ; w:keepNext đứng sau w:pStyle và trước phần tử đầu tiên trong số này. */
const AFTER_KEEP_NEXT = /<w:(keepLines|pageBreakBefore|framePr|widowControl|numPr|suppressLineNumbers|pBdr|shd|tabs|suppressAutoHyphens|kinsoku|wordWrap|overflowPunct|topLinePunct|autoSpaceDE|autoSpaceDN|bidi|adjustRightInd|snapToGrid|spacing|ind|contextualSpacing|mirrorIndents|suppressOverlap|jc|textDirection|textAlignment|textboxTightWrap|outlineLvl|divId|cnfStyle|rPr|sectPr|pPrChange)\b/;

function inPPr(inner: string): string {
  const existing = /<w:keepNext\b[^>]*\/>/.exec(inner);
  if (existing) return /w:val="(?:0|false)"/.test(existing[0]) ? inner.replace(existing[0], "<w:keepNext/>") : inner;
  const style = /<w:pStyle\b[^>]*\/>/.exec(inner);
  if (style) return inner.slice(0, style.index + style[0].length) + "<w:keepNext/>" + inner.slice(style.index + style[0].length);
  const next = AFTER_KEEP_NEXT.exec(inner);
  return next ? inner.slice(0, next.index) + "<w:keepNext/>" + inner.slice(next.index) : inner + "<w:keepNext/>";
}

/** Đặt `<w:keepNext/>` cho đoạn đầu tiên của phần thân trong gói OOXML; các đoạn khác và phần styles giữ nguyên. */
export function rewriteKeepNext(xml: string): KeepNextRewrite {
  const body = /<w:body>([\s\S]*)<\/w:body>/.exec(xml);
  if (!body) return { xml, changed: 0 };
  const start = body.index + "<w:body>".length;
  const inner = body[1];
  const open = /<w:p(?:\s[^>]*)?>/.exec(inner);
  if (!open) return { xml, changed: 0 };
  const afterOpen = open.index + open[0].length;
  const rest = inner.slice(afterOpen);
  let rewritten: string;
  const pPr = /^<w:pPr>([\s\S]*?)<\/w:pPr>/.exec(rest);
  if (pPr) {
    const next = inPPr(pPr[1]);
    if (next === pPr[1]) return { xml, changed: 0 };
    rewritten = `${inner.slice(0, afterOpen)}<w:pPr>${next}</w:pPr>${rest.slice(pPr[0].length)}`;
  } else if (rest.startsWith("<w:pPr/>")) {
    rewritten = `${inner.slice(0, afterOpen)}<w:pPr><w:keepNext/></w:pPr>${rest.slice("<w:pPr/>".length)}`;
  } else {
    rewritten = `${inner.slice(0, afterOpen)}<w:pPr><w:keepNext/></w:pPr>${rest}`;
  }
  return { xml: xml.slice(0, start) + rewritten + xml.slice(start + inner.length), changed: 1 };
}
