/**
 * Gạch nối không ngắt dòng trong số hiệu văn bản ("30/2020/NĐ-CP", "12/QĐ-UBND", "05-HD/VPTW").
 *
 * Word cho phép ngắt dòng sau dấu gạch nối thường, nên số hiệu có thể bị bẻ đôi ("NĐ-" cuối dòng, "CP" dòng dưới).
 * Phụ lục I, II.3.c yêu cầu ký hiệu viết liền, không cách chữ; cách giữ liền một khối là dùng Nonbreaking Hyphen
 * (Ctrl+Shift+-; trong Hộp Tìm và Thay thế là "^~"). Trong OOXML đó là phần tử `<w:noBreakHyphen/>`.
 *
 * Trong mô hình kiểm tra, `docModel` đọc `<w:noBreakHyphen/>` thành `NO_BREAK_HYPHEN` (U+2011) để phân biệt với dấu "-"
 * thường, rồi đổi về "-" cho các quy tắc khác, chỉ ghi lại các số hiệu còn dấu "-" thường.
 */

/** Ký tự đại diện cho `<w:noBreakHyphen/>` khi đọc OOXML thành chữ. */
export const NO_BREAK_HYPHEN = "\u2011";

/** Phần tử OOXML của gạch nối không ngắt. */
export const NO_BREAK_HYPHEN_XML = "<w:noBreakHyphen/>";

const ABBR = "\\p{Lu}[\\p{L}\\d]*";
const DASH = "[-\u2011]";

/**
 * Số hiệu văn bản: "30/2020/NĐ-CP" (số/năm/ký hiệu), "12/QĐ-UBND" hoặc "/QĐ-UBND" (số còn trống), "05-HD/VPTW"
 * (số-ký hiệu/cơ quan của văn bản Đảng). Các nhóm chữ viết tắt nối bằng dấu gạch nối, bắt đầu bằng chữ hoa
 * ("TTr", "QyĐ" vẫn đúng). Không dùng `\b`: chữ có dấu không được coi là ký tự chữ trong JavaScript.
 */
const SO_HIEU = new RegExp(`(?<![\\p{L}\\d/\u2011-])(?:\\d+/\\d+|\\d+-${ABBR}|\\d*)/${ABBR}(?:${DASH}${ABBR})*(?![\\p{L}\\d])`, "gu");

/** Vị trí các số hiệu trong chữ (chỉ số của ký tự đầu), kể cả số hiệu đã dùng gạch nối không ngắt. */
export function findSoHieu(text: string): Array<{ token: string; index: number }> {
  return [...text.matchAll(SO_HIEU)].map((m) => ({ token: m[0], index: m.index ?? 0 }));
}

/** Mọi số hiệu trong chữ, kể cả số hiệu đã dùng gạch nối không ngắt. */
export function soHieuTokens(text: string): string[] {
  return [...text.matchAll(SO_HIEU)].map((m) => m[0]);
}

/** Dòng nơi lưu: "- Lưu: VT, ĐĐPCTT-TTA." */
const LUU = /^\s*(?:[-–]\s*Lưu(?!\s+ý)|Lưu\s*:)/iu;
/** Chữ viết tắt đơn vị, người soạn thảo nối bằng gạch nối: "ĐĐPCTT-TTA". */
const KY_HIEU = new RegExp(`[\\p{L}\\d/]+(?:${DASH}[\\p{Lu}\\d][\\p{L}\\d]*)+`, "gu");

/** Dòng này là dòng nơi lưu, nơi ghi chữ viết tắt đơn vị và người soạn thảo. */
export const isLuuLine = (text: string): boolean => LUU.test(text);

/** Các cụm phải liền một khối: số hiệu văn bản; ở dòng nơi lưu thì thêm chữ viết tắt đơn vị, người soạn thảo. */
const joined = (text: string, symbols = isLuuLine(text)): RegExpMatchArray[] => [...text.matchAll(symbols ? KY_HIEU : SO_HIEU)];

/** Các cụm còn dấu gạch nối thường ("-"), tức Word có thể ngắt dòng ở giữa. */
export function breakableSoHieu(text: string): string[] {
  return joined(text).map((m) => m[0]).filter((token) => token.includes("-"));
}

/** Đổi dấu gạch nối không ngắt (U+2011) về "-" để các quy tắc khác đọc như cũ. */
export function foldNoBreak(text: string): string {
  return text.split(NO_BREAK_HYPHEN).join("-");
}

function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const T_OPEN = '<w:t xml:space="preserve">';

/**
 * Nội dung chữ của một run, dùng thay cho `<w:t xml:space="preserve">${escapeXml(text)}</w:t>` khi dựng OOXML: dấu "-" trong
 * số hiệu và ở chữ viết tắt của dòng "Lưu: ..." được ghi thành `<w:noBreakHyphen/>`; phần chữ còn lại giữ nguyên. `symbols` là true khi cả
 * chuỗi là ký hiệu người soạn thảo.
 */
export function wText(text: string, symbols?: boolean): string {
  // U+001E là cách Word ghi gạch nối không ngắt trong chữ của đoạn; quy về U+2011 như phần còn lại của add-in.
  text = text.split("\u001E").join(NO_BREAK_HYPHEN);
  let out = "";
  let buffer = "";
  const flush = (): void => {
    if (buffer !== "") out += `${T_OPEN}${escapeXml(buffer)}</w:t>`;
    buffer = "";
  };
  let last = 0;
  for (const match of joined(text, symbols)) {
    if (!/[-\u2011]/.test(match[0])) continue;
    const start = match.index ?? 0;
    buffer += text.slice(last, start);
    match[0].split(/[-\u2011]/).forEach((part, i) => {
      if (i > 0) {
        flush();
        out += NO_BREAK_HYPHEN_XML;
      }
      buffer += part;
    });
    last = start + match[0].length;
  }
  buffer += text.slice(last);
  if (out === "") return `${T_OPEN}${escapeXml(text)}</w:t>`;
  flush();
  return out;
}

export interface NoBreakRewrite {
  xml: string;
  /** Số dấu gạch nối đã đổi sang gạch nối không ngắt. */
  changed: number;
}

/**
 * Sửa OOXML có sẵn (gói lấy từ `getOoxml()` của một đoạn): trong từng thẻ `<w:t>`, dấu "-" của số hiệu thành
 * `<w:noBreakHyphen/>`. Số hiệu bị chia qua nhiều run (Word hay tách run ở chỗ gõ lại, kiểm lỗi chính tả) thì không sửa
 * được bằng cách này và không được tính vào `changed`.
 */
export function rewriteNoBreak(xml: string): NoBreakRewrite {
  let changed = 0;
  const out = xml.replace(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g, (whole, content: string) => {
    const dashes = breakableSoHieu(content).reduce((sum, token) => sum + token.split("-").length - 1, 0);
    if (dashes === 0) return whole;
    changed += dashes;
    // `content` đã là chữ thoát XML; số hiệu không chứa ký tự cần thoát nên thay trực tiếp trên chuỗi thoát là an toàn.
    const decoded = content.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    return wText(decoded);
  });
  return { xml: out, changed };
}
