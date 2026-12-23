import type { TextSpan } from "./soSanh";

/**
 * Tìm lại một đoạn chữ trong Word. API tìm kiếm chỉ nhận tối đa 255 ký tự và trả mọi chỗ trùng, nên phải biết chỗ cần tô là lần
 * xuất hiện thứ mấy; số lần Word tìm thấy khác số lần đếm được thì coi là không chắc và không tô.
 */

export interface SearchPiece {
  text: string;
  /** Lần xuất hiện thứ mấy trong đoạn (đếm từ 0). */
  occurrence: number;
  /** Tổng số lần xuất hiện trong đoạn. */
  total: number;
}

export interface SpanSearch {
  first: SearchPiece;
  /** Mảnh cuối, khi đoạn chữ dài hoặc có ký tự không tìm được bằng ô tìm kiếm; tô từ mảnh đầu tới mảnh cuối. */
  last?: SearchPiece;
}

const MAX_PIECE = 200;
/** Ký tự điều khiển, khoảng trắng đặc biệt, gạch nối mềm và "^" (ký hiệu đặc biệt của ô tìm kiếm). */
// eslint-disable-next-line no-control-regex
const SPECIAL = /[\u0000-\u001f\u00a0\u00ad\u2011^]/u;
/** Ký tự Word trả về mà cách đọc OOXML của add-in bỏ qua (ngắt dòng, neo hình, dấu ô). */
// eslint-disable-next-line no-control-regex
const SKIPPED = /[\u0000-\u0008\u000a-\u001d\u001f\u00ad\ufffc]/u;

/** Vị trí trong chữ của Word ứng với từng ký tự của chữ đã đọc; `undefined` nếu hai bên không cùng nội dung. */
export function alignText(word: string, read: string): number[] | undefined {
  const fold = (ch: string): string => (ch === "\u001e" || ch === "\u2011" ? "-" : ch);
  const map: number[] = [];
  let at = 0;
  for (const ch of read) {
    while (at < word.length && SKIPPED.test(word[at])) at += 1;
    for (let k = 0; k < ch.length; k += 1) {
      if (at >= word.length || fold(word[at]) !== fold(ch[k])) return undefined;
      map.push(at);
      at += 1;
    }
  }
  while (at < word.length && SKIPPED.test(word[at])) at += 1;
  return at === word.length ? map : undefined;
}

function occurrences(text: string, piece: string, start: number): SearchPiece | undefined {
  let occurrence = -1;
  let total = 0;
  for (let at = text.indexOf(piece); at >= 0; at = text.indexOf(piece, at + piece.length)) {
    if (at === start) occurrence = total;
    total += 1;
  }
  return occurrence < 0 ? undefined : { text: piece, occurrence, total };
}

/** Cách tìm đoạn chữ `span` (tính theo `read`) trong đoạn Word có chữ `word`; `undefined` nếu không chắc. */
export function planSearch(word: string, read: string, span: TextSpan): SpanSearch | undefined {
  const map = alignText(word, read);
  if (!map || span.end <= span.start || span.end > map.length) return undefined;
  const start = map[span.start];
  const end = map[span.end - 1] + 1;
  const pieces: Array<{ text: string; start: number }> = [];
  let from = start;
  for (let at = start; at <= end; at += 1) {
    if (at < end && !SPECIAL.test(word[at]) && at - from < MAX_PIECE) continue;
    if (at > from) pieces.push({ text: word.slice(from, at), start: from });
    from = at < end && SPECIAL.test(word[at]) ? at + 1 : at;
  }
  const usable = pieces.filter((piece) => piece.text.trim() !== "");
  if (usable.length === 0) return undefined;
  const first = occurrences(word, usable[0].text, usable[0].start);
  if (!first) return undefined;
  if (usable.length === 1) return { first };
  const tail = usable[usable.length - 1];
  const last = occurrences(word, tail.text, tail.start);
  return last && { first, last };
}
