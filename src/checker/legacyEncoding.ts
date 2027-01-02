/**
 * Chuyển mã phông cũ sang Unicode: TCVN3 (họ phông ".Vn…", ví dụ .VnTime) và VNI Windows (họ phông "VNI-…").
 *
 * Chữ gõ bằng hai bộ mã này chỉ hiện đúng khi dùng đúng phông: đổi phông sang Times New Roman mà không chuyển mã sẽ hỏng chữ.
 * Chỉ chuyển phần chữ mang phông cũ; chữ đã có ký tự Unicode tiếng Việt thì giữ nguyên.
 */

export type LegacyKind = "tcvn3" | "vni";

/** Bộ mã suy ra từ tên phông; undefined nếu không phải phông cũ. */
export function legacyKind(font: string | undefined): LegacyKind | undefined {
  if (!font) return undefined;
  if (/^\.vn/iu.test(font)) return "tcvn3";
  return /^vni[- ]/iu.test(font) ? "vni" : undefined;
}

/** Phông TCVN3 có đuôi "H" (.VnTimeH, .VnArialH) hiện mọi chữ thành chữ in hoa. */
const isUpperFont = (font: string): boolean => /^\.vn.*h$/iu.test(font);

/** Byte TCVN3 (đọc theo Windows-1252) và chữ Unicode tương ứng. */
const TCVN3_CODES = "¡¢£¤¥¦§¨©ª«¬\u00ad®µ¶·¸¹»¼½¾ÆÇÈÉÊËÌÎÏÐÑÒÓÔÕÖ×ØÜÝÞßáâãäåæçèéêëìíîïñòóôõö÷øùúûüýþ";
const TCVN3_CHARS = "ĂÂÊÔƠƯĐăâêôơưđàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ";
const TCVN3 = new Map([...TCVN3_CODES].map((code, i) => [code, [...TCVN3_CHARS][i]]));

/** Dấu phụ của VNI: ký tự đứng sau nguyên âm, và các dấu Unicode kết hợp tương ứng. */
const SAC = "\u0301";
const HUYEN = "\u0300";
const HOI = "\u0309";
const NGA = "\u0303";
const NANG = "\u0323";
const MU = "\u0302";
const TRANG = "\u0306";
const VNI_MARKS: Record<string, { marks: string; bases: string }> = {};
const addMarks = (codes: string, shape: string, bases: string): void => {
  const tones = ["", SAC, HUYEN, HOI, NGA, NANG];
  [...codes].forEach((code, i) => {
    if (code !== " ") VNI_MARKS[code] = { marks: shape + tones[i], bases };
  });
};
// Thứ tự: không dấu thanh, sắc, huyền, hỏi, ngã, nặng.
addMarks(" ùøûõï", "", "aeouyôö");
addMarks("âáàåãä", MU, "aeo");
addMarks("êéèúüë", TRANG, "a");

/** Chữ VNI một ký tự. */
const VNI_SINGLE: Record<string, string> = { ñ: "đ", ô: "ơ", ö: "ư", ó: "ĩ", ò: "ị", æ: "ỉ", î: "ỵ" };

const sameCase = (model: string, value: string): string => (model !== model.toLowerCase() ? value.toUpperCase() : value);

function fromVni(text: string): string {
  const chars = [...text];
  let out = "";
  for (let i = 0; i < chars.length; i += 1) {
    const char = chars[i];
    const lower = char.toLowerCase();
    const mark = VNI_MARKS[(chars[i + 1] ?? "").toLowerCase()];
    if (mark && mark.bases.includes(lower)) {
      out += sameCase(char, ((VNI_SINGLE[lower] ?? lower) + mark.marks).normalize("NFC"));
      i += 1;
    } else {
      const single = VNI_SINGLE[lower];
      out += single === undefined ? char : sameCase(char, single);
    }
  }
  return out;
}

/** Ký tự chỉ có trong chữ Unicode (không thể là mã TCVN3 hay VNI). */
const UNICODE_ONLY = /[\u0100-\u01ff\u1e00-\u1eff]|\p{M}/u;

/** Ký tự VNI có thể bị Word tách sang đoạn chữ sau, rời khỏi nguyên âm của nó. */
export const startsWithVniMark = (text: string): boolean => VNI_MARKS[(text[0] ?? "").toLowerCase()] !== undefined;

/** Chữ Unicode của `text` gõ bằng phông `font`; phông không cũ hoặc chữ đã là Unicode thì trả nguyên. */
export function convertLegacy(text: string, font: string | undefined): string {
  const kind = legacyKind(font);
  if (kind === undefined || UNICODE_ONLY.test(text)) return text;
  // Một số file giữ mã trong vùng ký tự riêng U+F0xx.
  const plain = text.replace(/[\uf020-\uf0ff]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 0xf000));
  if (kind === "vni") return fromVni(plain);
  const out = [...plain].map((char) => TCVN3.get(char) ?? char).join("");
  return isUpperFont(font!) ? out.toUpperCase() : out;
}
