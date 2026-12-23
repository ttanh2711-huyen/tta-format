import { detectRole } from "../office/paragraphRoles";
import type { DocModel } from "../rules/docModel";

/**
 * So bản gốc với bản đang mở, chỉ xét chữ: đoạn nào thêm, sửa, bỏ, chuyển chỗ và trong đoạn sửa thì chữ nào mới. Khác biệt về
 * định dạng và khoảng trắng không tính. Thuần tuý, không gọi Word.
 */

export interface TextParagraph {
  /** Thứ tự đoạn trong thân văn bản, khớp `body.paragraphs` của Word. */
  index: number;
  text: string;
  table?: { index: number; row: number; col: number };
}

export interface TextSpan {
  start: number;
  end: number;
}

export type ChangeKind = "them" | "sua" | "bo" | "chuyen";
export const CHANGE_LABELS: Record<ChangeKind, string> = { them: "Thêm", sua: "Sửa", bo: "Bỏ", chuyen: "Chuyển chỗ" };

export interface Change {
  kind: ChangeKind;
  /** Đoạn trong bản đang mở; đoạn đã bỏ thì không có. */
  index?: number;
  before: string;
  after: string;
  /** Chữ thêm hoặc sửa trong `after`, để tô vàng. Rỗng nếu chỉ bỏ chữ hoặc chuyển chỗ. */
  spans: TextSpan[];
  /** Chữ của bản gốc không còn trong đoạn. */
  removed: string[];
  /** Vị trí ghi bằng chữ, ví dụ "Điều 2", "Bảng 1, hàng 3". */
  where: string;
}

export function textParagraphs(model: DocModel): TextParagraph[] {
  const result: TextParagraph[] = [];
  let tables = 0;
  for (const block of model.blocks) {
    if (block.kind === "paragraph") {
      result.push({ index: result.length, text: block.text });
      continue;
    }
    const table = tables;
    tables += 1;
    block.rows.forEach((row, r) => row.forEach((cell, col) => cell.forEach((p) => result.push({ index: result.length, text: p.text, table: { index: table, row: r, col } }))));
  }
  return result;
}

const MAX_CELLS = 25_000_000;

/** Cặp chỉ số khớp nhau của dãy con chung dài nhất, đã bỏ phần đầu và cuối giống nhau. */
function lcs(a: readonly string[], b: readonly string[]): Array<[number, number]> {
  const pairs: Array<[number, number]> = [];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    pairs.push([start, start]);
    start += 1;
  }
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  const n = endA - start;
  const m = endB - start;
  if (n * m > MAX_CELLS) throw new Error("Hai bản khác nhau quá nhiều nên không so được; hãy kiểm tra đã chọn đúng bản gốc chưa.");
  if (n > 0 && m > 0) {
    const width = m + 1;
    const length = new Uint16Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        length[i * width + j] = a[start + i] === b[start + j] ? length[(i + 1) * width + j + 1] + 1 : Math.max(length[(i + 1) * width + j], length[i * width + j + 1]);
      }
    }
    for (let i = 0, j = 0; i < n && j < m; ) {
      if (a[start + i] === b[start + j]) {
        pairs.push([start + i, start + j]);
        i += 1;
        j += 1;
      } else if (length[(i + 1) * width + j] >= length[i * width + j + 1]) i += 1;
      else j += 1;
    }
  }
  for (let k = 0; endA + k < a.length; k += 1) pairs.push([endA + k, endB + k]);
  return pairs;
}

interface Token extends TextSpan {
  key: string;
}

/** Từ, số ("1.234,5"), số hiệu ("30/2020/NĐ-CP") và từng dấu câu; khoảng trắng bỏ qua. */
const TOKEN = /[\p{L}\p{M}\p{N}]+(?:[.,/\-\u2011][\p{L}\p{M}\p{N}]+)*|[^\s\u00a0]/gu;
const tokens = (text: string): Token[] => [...text.matchAll(TOKEN)].map((m) => ({ key: m[0].normalize("NFC").replace(/\u2011/g, "-"), start: m.index, end: m.index + m[0].length }));
const keyOf = (text: string): string => tokens(text).map((token) => token.key).join(" ");

/** Gộp các chữ liền nhau (chỉ cách bằng khoảng trắng) thành một đoạn. */
function spansOf(list: readonly Token[], changed: (i: number) => boolean): TextSpan[] {
  const spans: TextSpan[] = [];
  list.forEach((token, i) => {
    if (!changed(i)) return;
    const last = spans[spans.length - 1];
    if (last && i > 0 && changed(i - 1)) last.end = token.end;
    else spans.push({ start: token.start, end: token.end });
  });
  return spans;
}

/** So từng chữ của một đoạn: phần thêm hoặc sửa trong `after`, phần đã bỏ của `before`. */
export function diffWords(before: string, after: string): { spans: TextSpan[]; removed: string[] } {
  const a = tokens(before);
  const b = tokens(after);
  const pairs = lcs(a.map((t) => t.key), b.map((t) => t.key));
  const keptA = new Set(pairs.map(([i]) => i));
  const keptB = new Set(pairs.map(([, j]) => j));
  return { spans: spansOf(b, (j) => !keptB.has(j)), removed: spansOf(a, (i) => !keptA.has(i)).map(({ start, end }) => before.slice(start, end)) };
}

/** Mức giống nhau của hai đoạn theo số chữ chung (0 đến 1). */
function similarity(a: readonly string[], b: readonly string[]): number {
  const counts = new Map<string, number>();
  for (const word of a) counts.set(word, (counts.get(word) ?? 0) + 1);
  let common = 0;
  for (const word of b) {
    const left = counts.get(word) ?? 0;
    if (left > 0) {
      common += 1;
      counts.set(word, left - 1);
    }
  }
  return (2 * common) / (a.length + b.length);
}

/** Từ mức này trở lên thì coi là cùng một đoạn đã sửa; thấp hơn là một đoạn bỏ, một đoạn thêm. */
const SAME_PARAGRAPH = 0.5;

/** Ghép các đoạn bỏ và đoạn thêm nằm giữa hai đoạn không đổi, giữ thứ tự, sao cho tổng mức giống nhau lớn nhất. */
function pairUp(removed: readonly TextParagraph[], added: readonly TextParagraph[]): Array<[number, number]> {
  if (removed.length === 0 || added.length === 0 || removed.length * added.length > 250_000) return [];
  const words = (list: readonly TextParagraph[]): string[][] => list.map((p) => tokens(p.text).map((t) => t.key.toLowerCase()));
  const a = words(removed);
  const b = words(added);
  const score = (i: number, j: number): number => {
    const x = removed[i].table;
    const y = added[j].table;
    if (Boolean(x) !== Boolean(y)) return 0;
    const same = similarity(a[i], b[j]);
    if (same >= SAME_PARAGRAPH) return same;
    // Ô số liệu "5" sửa thành "7" không có chữ chung: cùng bảng, cùng hàng, cùng cột thì là một ô.
    return x && y && x.index === y.index && x.row === y.row && x.col === y.col ? 0.1 : 0;
  };
  const width = added.length + 1;
  const best = new Float64Array((removed.length + 1) * width);
  const scores = new Float64Array(removed.length * added.length);
  for (let i = removed.length - 1; i >= 0; i -= 1) {
    for (let j = added.length - 1; j >= 0; j -= 1) {
      const s = score(i, j);
      scores[i * added.length + j] = s;
      best[i * width + j] = Math.max(best[(i + 1) * width + j], best[i * width + j + 1], s > 0 ? s + best[(i + 1) * width + j + 1] : 0);
    }
  }
  const pairs: Array<[number, number]> = [];
  for (let i = 0, j = 0; i < removed.length && j < added.length; ) {
    const s = scores[i * added.length + j];
    if (s > 0 && best[i * width + j] === s + best[(i + 1) * width + j + 1]) {
      pairs.push([i, j]);
      i += 1;
      j += 1;
    } else if (best[(i + 1) * width + j] >= best[i * width + j + 1]) i += 1;
    else j += 1;
  }
  return pairs;
}

const HEADINGS = new Set(["chuong", "muc", "dieu", "deMuc", "khoan"]);

/** Vị trí ghi bằng chữ: đề mục gần nhất phía trên, hoặc bảng và hàng. */
function describePlaces(list: readonly TextParagraph[]): Map<number, string> {
  const places = new Map<number, string>();
  let heading = "";
  for (const p of list) {
    if (p.table) {
      places.set(p.index, `Bảng ${p.table.index + 1}, hàng ${p.table.row + 1}`);
      continue;
    }
    const role = detectRole(p.text);
    if (HEADINGS.has(role)) {
      const text = p.text.trim().replace(/\s+/g, " ");
      const label = role === "dieu" || role === "chuong" || role === "muc" ? (/^\p{L}+\s+[^\s.]+(?:\s+(?:nhất|hai|ba|tư|năm))?/u.exec(text)?.[0] ?? text) : text;
      heading = label.length > 40 ? `${label.slice(0, 40)}…` : label;
    }
    places.set(p.index, heading === "" ? `Đoạn ${p.index + 1}` : heading);
  }
  return places;
}

/** Đoạn giống hệt có ít nhất bấy nhiêu chữ mới coi là chuyển chỗ; ngắn hơn dễ trùng ngẫu nhiên. */
const MOVED_WORDS = 5;

export function compareDocuments(original: readonly TextParagraph[], current: readonly TextParagraph[]): Change[] {
  const filled = (list: readonly TextParagraph[]): TextParagraph[] => list.filter((p) => p.text.trim() !== "");
  const a = filled(original);
  const b = filled(current);
  const placesA = describePlaces(a);
  const placesB = describePlaces(b);
  const keysA = a.map((p) => keyOf(p.text));
  const keysB = b.map((p) => keyOf(p.text));
  const same = [...lcs(keysA, keysB), [a.length, b.length] as [number, number]];
  /** `at`: chỗ của thay đổi trong bản đang mở, để xếp đoạn đã bỏ vào đúng vị trí. */
  const found: Array<{ at: number; change: Change; key?: string }> = [];
  let i = 0;
  let j = 0;
  for (const [nextA, nextB] of same) {
    const removed = a.slice(i, nextA);
    const added = b.slice(j, nextB);
    const pairs = pairUp(removed, added);
    const pairedA = new Map(pairs);
    const pairedB = new Set(pairs.map(([, y]) => y));
    let at = j;
    removed.forEach((p, x) => {
      const y = pairedA.get(x);
      if (y === undefined) {
        found.push({ at: at - 0.5, key: keysA[i + x], change: { kind: "bo", before: p.text, after: "", spans: [], removed: [p.text], where: placesA.get(p.index) ?? "" } });
        return;
      }
      at = j + y + 1;
      const q = added[y];
      found.push({ at: j + y, change: { kind: "sua", index: q.index, before: p.text, after: q.text, ...diffWords(p.text, q.text), where: placesB.get(q.index) ?? "" } });
    });
    added.forEach((q, y) => {
      if (pairedB.has(y)) return;
      const start = q.text.search(/\S/u);
      found.push({ at: j + y, key: keysB[j + y], change: { kind: "them", index: q.index, before: "", after: q.text, spans: [{ start, end: q.text.trimEnd().length }], removed: [], where: placesB.get(q.index) ?? "" } });
    });
    i = nextA + 1;
    j = nextB + 1;
  }

  // Đoạn dài bỏ ở chỗ này và có nguyên văn ở chỗ khác là chuyển chỗ: nội dung không đổi nên không tô.
  const dropped = new Set<unknown>();
  for (const item of found) {
    if (item.change.kind !== "them" || !item.key || item.key.split(" ").length < MOVED_WORDS) continue;
    const from = found.find((other) => other.change.kind === "bo" && other.key === item.key && !dropped.has(other));
    if (!from) continue;
    dropped.add(from);
    item.change = { ...item.change, kind: "chuyen", before: from.change.before, spans: [], where: `${from.change.where} → ${item.change.where}` };
  }
  return found
    .filter((item) => !dropped.has(item))
    .sort((x, y) => x.at - y.at)
    .map((item) => item.change);
}

/** Bảng tóm tắt thay đổi; cột "Lý do sửa" để trống cho người sửa ghi. */
export function changeRows(changes: readonly Change[]): string[][] {
  return [
    ["STT", "Vị trí", "Loại", "Bản gốc", "Bản sửa", "Chữ thêm hoặc sửa", "Chữ đã bỏ", "Lý do sửa"],
    ...changes.map((change, i) => [
      String(i + 1),
      change.where,
      CHANGE_LABELS[change.kind],
      change.before,
      change.after,
      change.kind === "sua" ? change.spans.map(({ start, end }) => change.after.slice(start, end)).join("; ") : "",
      change.kind === "sua" ? change.removed.join("; ") : "",
      "",
    ]),
  ];
}
