import { paragraphIssue } from "./common";
import { CAN_THO_COMMUNES, CAN_THO_WARDS, FORMER_PROVINCES } from "./diaGioi";
import type { CheckDocument, CheckParagraph, Issue } from "./types";

/**
 * Soát chỗ gõ nhầm. Chỉ dùng các dấu hiệu chắc: từ nối bị lặp, dính chữ sau dấu câu, thiếu một vế ngoặc, âm tiết trái quy
 * tắc chính tả, tên tỉnh đã sáp nhập, tên phường, xã của Cần Thơ thiếu dấu. Không phải bộ từ điển: lỗi dùng sai từ mà vẫn là
 * âm tiết đúng ("sử lý", "bổ xung") add-in không phát hiện được. Đây không phải quy định thể thức nên chỉ cảnh báo.
 */

const REFERENCE = "Soát chính tả (không phải quy định thể thức)";

interface Found {
  find: string;
  replacement?: string;
}

function issue(p: CheckParagraph, ruleId: string, message: string, found: readonly Found[], reference = REFERENCE): Issue {
  const edits = found.filter((f): f is Required<Found> => f.replacement !== undefined);
  return paragraphIssue(p, {
    ruleId,
    severity: "warning",
    message,
    reference,
    actual: found[0].find,
    ...(found[0].replacement === undefined ? {} : { expected: found[0].replacement }),
    ...(edits.length === found.length ? { fix: { kind: "edits" as const, index: p.index, edits, label: "Sửa chỗ gõ nhầm" } } : {}),
  });
}

const quoted = (found: readonly Found[]): string => [...new Set(found.map((f) => `"${f.find}"`))].slice(0, 4).join(", ");

/* ---------------------------------------------------------------- Từ nối bị lặp */

// Không gồm chữ mà lặp vẫn có thể đúng: "từ từ", "để để dành", "cấp trên trên địa bàn".
const DUPLICATE = /(?<![\p{L}\p{N}])(của|các|những|và|được|trong|cho|về|theo|với|đã|sẽ|đang|tại|việc|đến|do|bị|vào|khi|nhằm|có)[ \u00a0]+\1(?![\p{L}\p{N}])/giu;

function duplicates(text: string): Found[] {
  return [...text.matchAll(DUPLICATE)].map((m) => ({ find: m[0], replacement: m[1] }));
}

/* ---------------------------------------------------------------- Dính chữ sau dấu câu */

const ADDRESS = /\S*(?::\/\/|@|www\.)\S*/giu;

function gluedMarks(text: string): Found[] {
  const plain = text.replace(ADDRESS, (address) => " ".repeat(address.length));
  return [...plain.matchAll(/(\p{L}{2,}[,;:])(\p{L}+)|(\p{Ll}{2,}\.)(\p{Lu}\p{Ll}+)/gu)].map((m) => ({ find: m[0], replacement: `${m[1] ?? m[3]} ${m[2] ?? m[4]}` }));
}

/* ---------------------------------------------------------------- Ngoặc lẻ vế */

/** "a)", "1)", "đ)": số thứ tự, không phải vế đóng ngoặc. */
const LABEL_END = /(?:^|[\s;:,.])(?:[a-zđ]|\d{1,2}|[ivx]{1,4})$/iu;

function loneBrackets(text: string): string[] {
  const open: string[] = [];
  const lone: string[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === "(" || char === "[") open.push(char);
    else if (char === ")" || char === "]") {
      if (open[open.length - 1] === (char === ")" ? "(" : "[")) open.pop();
      else if (!(char === ")" && LABEL_END.test(text.slice(0, i)))) lone.push(char);
    }
  }
  return [...lone, ...open];
}

/* ---------------------------------------------------------------- Âm tiết trái quy tắc */

const TONES = /[\u0300\u0301\u0303\u0309\u0323]/gu;
const VIETNAMESE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/u;
/** Âm tiết bỏ dấu thanh, giữ dấu mũ, dấu móc. */
const toneless = (word: string): string => word.normalize("NFD").replace(TONES, "").normalize("NFC");

/** Cách viết đúng theo quy tắc âm đầu (ng, ngh, g, gh, c, k); undefined nếu không trái quy tắc. */
function spellingFix(word: string): string | undefined {
  const base = toneless(word);
  const rest = (from: number): string => word.slice(from);
  if (/^ngh(?![ieê])/u.test(base)) return `ng${rest(3)}`;
  if (/^ng[ieê]/u.test(base)) return `ngh${rest(2)}`;
  if (/^gh(?![ieê])/u.test(base)) return `g${rest(2)}`;
  if (/^g[eê]/u.test(base)) return `gh${rest(1)}`;
  if (/^c[ieêy]/u.test(base)) return `k${rest(1)}`;
  if (/^k(?![hieêy])/u.test(base)) return `c${rest(1)}`;
  return undefined;
}

/** Âm tiết kết thúc bằng c, ch, p, t chỉ mang thanh sắc hoặc nặng. */
const wrongStopTone = (word: string): boolean => /(?:ch|[cpt])$/u.test(word) && !/[\u0301\u0323]/u.test(word.normalize("NFD"));

function syllables(text: string): { spelled: Found[]; toned: Found[] } {
  const spelled: Found[] = [];
  const toned: Found[] = [];
  for (const [word] of text.matchAll(/(?<![\p{L}\p{N}])\p{L}{2,7}(?![\p{L}\p{N}])/gu)) {
    // Chỉ xét chữ thường có dấu tiếng Việt: bỏ tên riêng, chữ viết tắt, tiếng nước ngoài.
    if (word !== word.toLowerCase() || !VIETNAMESE.test(word)) continue;
    const fix = spellingFix(word);
    if (fix !== undefined) spelled.push({ find: word, replacement: fix });
    else if (wrongStopTone(word)) toned.push({ find: word });
  }
  return { spelled, toned };
}

/* ---------------------------------------------------------------- Tên đơn vị hành chính */

const OLD_PROVINCE = new RegExp(`(?<!\\p{L})[Tt]ỉnh\\s+(?:${FORMER_PROVINCES.join("|")})(?!\\p{L})`, "gu");
/** Đã ghi rõ là tên cũ, hoặc đang viện dẫn văn bản đã ban hành. */
const MARKED_OLD = /(?:\(cũ\)|cũ\)|trước đây|trước sắp xếp|trước sáp nhập|trước hợp nhất)/iu;
const CITATION = /(?:số\s+)?\d+\/(?:\d{4}\/)?[\p{Lu}\d]+(?:-[\p{Lu}\d]+)*/u;

function formerProvinces(text: string): Found[] {
  return [...text.matchAll(OLD_PROVINCE)].flatMap((m) => {
    const around = text.slice(Math.max(0, m.index - 80), m.index + m[0].length + 30);
    return MARKED_OLD.test(around) || CITATION.test(around) ? [] : [{ find: m[0] }];
  });
}

const NEW_TONE_MARKS: ReadonlyArray<readonly [RegExp, string]> = [["oà", "òa"], ["oá", "óa"], ["oả", "ỏa"], ["oã", "õa"], ["oạ", "ọa"], ["uỳ", "ùy"], ["uý", "úy"], ["uỷ", "ủy"], ["uỹ", "ũy"], ["uỵ", "ụy"]].map(([from, to]) => [new RegExp(from, "gu"), to]);
/** Cùng một tên dù đặt dấu kiểu nào. */
const sameTone = (name: string): string => NEW_TONE_MARKS.reduce((text, [from, to]) => text.replace(from, to), name.normalize("NFC").toLowerCase());
const folded = (name: string): string => name.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/giu, "d").toLowerCase();

const NAMES = new Map<string, readonly string[]>([["phường", CAN_THO_WARDS], ["xã", CAN_THO_COMMUNES]]);

/** "phường Ninh Kiêu": bỏ dấu thì trùng một tên trong nghị quyết nhưng viết khác. */
function misspelledPlaces(text: string): Found[] {
  return [...text.matchAll(/(?<!\p{L})([Pp]hường|[Xx]ã)\s+((?:\p{Lu}\p{Ll}*)(?:\s+\p{Lu}\p{Ll}*){0,3})/gu)].flatMap((m) => {
    const names = NAMES.get(m[1].toLowerCase())!;
    const words = m[2].split(/\s+/u);
    for (let count = words.length; count >= 2; count -= 1) {
      const typed = words.slice(0, count).join(" ");
      if (names.some((name) => sameTone(name) === sameTone(typed))) return [];
      const near = names.find((name) => folded(name) === folded(typed));
      if (near) return [{ find: typed, replacement: near }];
    }
    return [];
  });
}

/* ---------------------------------------------------------------- Gộp */

export function checkSpelling(doc: CheckDocument): Issue[] {
  return doc.paragraphs.flatMap((p) => {
    const text = p.resolved.text.normalize("NFC");
    if (text.trim() === "") return [];
    const issues: Issue[] = [];
    const add = (ruleId: string, found: readonly Found[], message: (list: string) => string, reference?: string): void => {
      if (found.length > 0) issues.push(issue(p, ruleId, message(quoted(found)), found, reference));
    };
    add("spell.duplicate", duplicates(text), (list) => `Có từ bị lặp: ${list}.`);
    add("spell.punctSpace", gluedMarks(text), (list) => `Thiếu dấu cách sau dấu câu: ${list}.`);
    const lone = loneBrackets(text);
    add("spell.brackets", lone.map((find) => ({ find })), () => "Dấu ngoặc thiếu một vế (mở mà không đóng, hoặc đóng mà không mở).");
    const { spelled, toned } = syllables(text);
    add("spell.syllable", spelled, (list) => `Viết trái quy tắc chính tả: ${list}.`);
    add("spell.tone", toned, (list) => `Âm tiết kết thúc bằng c, ch, p, t phải mang dấu sắc hoặc nặng: ${list}.`);
    add("spell.province", formerProvinces(text), (list) => `${list} không còn là đơn vị hành chính cấp tỉnh. Nếu đang nói về trước đây thì ghi rõ "(cũ)".`, "Nghị quyết 202/2025/QH15");
    add("spell.place", misspelledPlaces(text), (list) => `Tên phường, xã ${list} gần giống một tên của thành phố Cần Thơ: kiểm tra lại dấu.`, "Nghị quyết 1668/NQ-UBTVQH15");
    return issues;
  });
}
