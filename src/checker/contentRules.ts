import type { StandardProfile } from "../standards/types";
import { daysInMonth, paragraphIssue } from "./common";
import type { CheckDocument, CheckParagraph, Fix, Issue } from "./types";

/**
 * Soát nội dung trước khi trình: dấu cách thừa, ngày không tồn tại, số thứ tự nhảy cóc, lẫn hai kiểu đặt dấu thanh, nhắc phụ
 * lục mà văn bản không có, tên cơ quan cũ. Đây không phải quy định thể thức nên chỉ cảnh báo; riêng ngày không có trong lịch
 * chắc chắn sai nên là lỗi.
 */

const NOT_STANDARD = "Soát nội dung (không phải quy định thể thức)";
const nonEmpty = (p: CheckParagraph): boolean => p.resolved.text.trim() !== "";
const clip = (text: string, at: number, length: number, around = 12): string => text.slice(Math.max(0, at - around), at + length + around).trim();

/* ---------------------------------------------------------------- Dấu cách */

/** Sau các chữ này, khoảng trắng dài là chỗ chừa để điền tay (ngày    tháng    năm, Số:      /). */
const BLANK_TO_FILL = /(?:ngày|tháng|năm|số|:)$/iu;

/** Đoạn thân: ngoài bảng (khối đầu, khối cuối và bảng số liệu dùng dấu cách để canh chữ). */
export function checkSpaces(doc: CheckDocument): Issue[] {
  const issues: Issue[] = [];
  for (const p of doc.paragraphs) {
    if (p.inTable || !nonEmpty(p)) continue;
    const text = p.resolved.text;
    const edits: Array<{ find: string; replacement: string }> = [];
    let extra = 0;
    let before = 0;
    let sample = "";
    const matches = [...text.matchAll(/ {2,}|[ \u00a0]+(?=[,;:!?)\]](?:\s|$)|\.(?:\s|$))/gu)].filter((m) => text.slice(0, m.index).trim() !== "" && m.index + m[0].length < text.length);
    const blanks = matches.filter((m) => BLANK_TO_FILL.test(text.slice(0, m.index)));
    for (const m of matches) {
      if (blanks.includes(m)) continue;
      const mark = /^(?:[,;:!?)\]]|\.)(?=\s|$)/u.exec(text.slice(m.index + m[0].length))?.[0] ?? "";
      if (mark === "") extra += 1;
      else before += 1;
      sample ||= clip(text, m.index, m[0].length);
      // Chỉ thay đúng khoảng trắng để không đụng định dạng chữ hai bên; đoạn có chỗ chừa điền tay thì kèm chữ đứng trước để
      // Word không tìm nhầm vào chỗ chừa.
      const left = blanks.length > 0 ? text.slice(Math.max(0, m.index - 6), m.index).replace(/^.* {2,}/u, "") : "";
      edits.push({ find: `${left}${m[0]}${mark}`, replacement: `${left}${mark === "" ? " " : mark}` });
    }
    if (edits.length === 0) continue;
    const parts = [extra > 0 ? `${extra} chỗ thừa dấu cách giữa hai chữ` : "", before > 0 ? `${before} chỗ có dấu cách trước dấu câu` : ""].filter(Boolean);
    const fix: Fix = { kind: "edits", index: p.index, edits, label: "Bỏ dấu cách thừa" };
    issues.push(paragraphIssue(p, { ruleId: "text.spaces", severity: "warning", message: `Đoạn có ${parts.join(" và ")}.`, reference: "Quy tắc gõ tiếng Việt thông thường", actual: sample, fix }));
  }
  return issues;
}

/* ---------------------------------------------------------------- Ngày không tồn tại */

const DATE_WORDS = /ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})(?:\s+năm\s+(\d{4}))?/giu;
const DATE_SLASH = /(?<![\d/])(\d{1,2})\/(\d{1,2})\/(\d{4})(?![\d/])/gu;

export function checkImpossibleDates(doc: CheckDocument): Issue[] {
  const issues: Issue[] = [];
  for (const p of doc.paragraphs) {
    // Dòng địa danh, ngày tháng ở khối đầu đã có quy tắc riêng (header.date.*).
    if (/^[^,]{1,60},\s*ngày\b/u.test(p.resolved.text.trim()) && p.inTable) continue;
    for (const pattern of [DATE_WORDS, DATE_SLASH]) {
      for (const m of p.resolved.text.matchAll(pattern)) {
        const day = Number(m[1]);
        const month = Number(m[2]);
        if (month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(month, m[3] === undefined ? undefined : Number(m[3]))) continue;
        issues.push(paragraphIssue(p, { ruleId: "text.date", severity: "error", message: `"${m[0]}" không có trong lịch; hãy đối chiếu lại ngày tháng.`, reference: NOT_STANDARD, actual: m[0] }));
      }
    }
  }
  return issues;
}

/* ---------------------------------------------------------------- Số thứ tự nhảy cóc */

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"];
const HEADING = /^(?:Phần|Chương|Mục|Tiểu mục|Điều)\s+(?:thứ\s+)?[\dIVXLA-Z]/u;

/**
 * Số thứ tự gõ tay "I.", "1.", "1.1." phải liên tục trong cùng một cấp. Chỉ báo khi dãy đã bắt đầu từ 1 ngay trong mục đó, nên
 * đoạn bắt đầu bằng số khác (trích dẫn, số tự động của Word xen giữa) không bị báo nhầm. Số tự động không nằm trong chữ.
 */
export function checkNumberSequence(doc: CheckDocument): Issue[] {
  const issues: Issue[] = [];
  const last = new Map<string, number>();
  let roman = 0;
  const report = (p: CheckParagraph, actual: string, expected: string): void => {
    issues.push(paragraphIssue(p, { ruleId: "list.number.order", severity: "warning", message: `Số thứ tự "${actual}" không nối tiếp; mục trước đó cho thấy ở đây phải là "${expected}".`, reference: NOT_STANDARD, actual, expected }));
  };
  for (const p of doc.paragraphs) {
    if (p.inTable) continue;
    const text = p.resolved.text.trim();
    if (HEADING.test(text) || /^[A-H]\.\s/u.test(text)) {
      last.clear();
      if (!/^Điều/u.test(text)) roman = 0;
      continue;
    }
    const r = /^([IVX]+)\.\s/u.exec(text);
    if (r) {
      const n = ROMAN.indexOf(r[1]) + 1;
      if (n === 0) continue;
      if (n !== 1 && roman > 0 && n !== roman + 1) report(p, `${r[1]}.`, `${ROMAN[roman] ?? "?"}.`);
      if (n === 1 || roman > 0) roman = n;
      last.clear();
      continue;
    }
    const m = /^(\d{1,2}(?:\.\d{1,2}){0,3})\.?\s+(?=\p{L}|["“(])/u.exec(text);
    // "15 xã…" (một số không có dấu chấm) là câu thường, không phải số thứ tự.
    if (!m || !/\./u.test(text.slice(0, m[1].length + 1))) continue;
    const parts = m[1].split(".").map(Number);
    const n = parts[parts.length - 1];
    const parent = parts.slice(0, -1).join(".");
    const previous = last.get(parent);
    if (n !== 1 && previous !== undefined && n !== previous + 1) report(p, `${m[1]}.`, `${parent === "" ? "" : `${parent}.`}${previous + 1}.`);
    if (n === 1 || previous !== undefined) last.set(parent, n);
    if (n === 1 && parent === "") for (const key of [...last.keys()]) if (key !== "") last.delete(key);
  }
  return issues;
}

/* ---------------------------------------------------------------- Hai kiểu đặt dấu thanh */

/** Kiểu đặt dấu ở nguyên âm đầu ("hòa", "ủy") và kiểu đặt ở nguyên âm sau ("hoà", "uỷ"). */
const OLD_TONE = ["òa", "óa", "ỏa", "õa", "ọa", "òe", "óe", "ỏe", "õe", "ọe", "ùy", "úy", "ủy", "ũy", "ụy"];
const NEW_TONE = ["oà", "oá", "oả", "oã", "oạ", "oè", "oé", "oẻ", "oẽ", "oẹ", "uỳ", "uý", "uỷ", "uỹ", "uỵ"];
const TONE = new RegExp(`(?<=\\p{L})(?:${[...OLD_TONE, ...NEW_TONE].join("|")})(?!\\p{L})|(?<!\\p{L})(?:ủy|uỷ|úy|uý)(?!\\p{L})`, "giu");
/** Chữ viết hoa có thể là tên người ("Thuỷ", "Hoà"): chỉ xét khi nằm trong các cụm từ hành chính quen thuộc. */
const KNOWN_PHRASE = /^(?:ủy ban|uỷ ban|ủy viên|uỷ viên|ủy quyền|uỷ quyền|thủy lợi|thuỷ lợi|thủy sản|thuỷ sản|thủy văn|thuỷ văn|cộng hòa|cộng hoà)$/iu;

interface ToneUse {
  p: CheckParagraph;
  word: string;
  old: boolean;
}

function toneUses(doc: CheckDocument): ToneUse[] {
  const uses: ToneUse[] = [];
  for (const p of doc.paragraphs) {
    const text = p.resolved.text;
    for (const m of text.matchAll(TONE)) {
      const start = text.slice(0, m.index).search(/\p{L}*$/u);
      const word = text.slice(start, m.index + m[0].length);
      const lower = word.toLowerCase();
      // "quý", "quỳ", "quỷ": u thuộc phụ âm "qu" nên chỉ có một cách viết.
      if (/^qu/u.test(lower)) continue;
      const after = /^\s+(\p{L}+)/u.exec(text.slice(m.index + m[0].length))?.[1] ?? "";
      const beforeWord = /(\p{L}+)\s+$/u.exec(text.slice(0, start))?.[1] ?? "";
      if (word !== lower && !KNOWN_PHRASE.test(`${word} ${after}`) && !KNOWN_PHRASE.test(`${beforeWord} ${word}`)) continue;
      uses.push({ p, word, old: OLD_TONE.includes(m[0].toLowerCase()) });
    }
  }
  return uses;
}

/** Đổi một chữ sang kiểu kia, giữ chữ hoa, chữ thường. */
function switchTone(word: string, toOld: boolean): string {
  const [from, to] = toOld ? [NEW_TONE, OLD_TONE] : [OLD_TONE, NEW_TONE];
  const tail = word.slice(-2);
  const at = from.indexOf(tail.toLowerCase());
  if (at < 0) return word;
  const next = [...to[at]].map((letter, i) => (tail[i] === tail[i].toUpperCase() && tail[i] !== tail[i].toLowerCase() ? letter.toUpperCase() : letter)).join("");
  return word.slice(0, -2) + next;
}

/**
 * Một văn bản chỉ nên dùng một kiểu đặt dấu. Không chọn kiểu thì báo các đoạn dùng kiểu ít gặp hơn; đã chọn ("old": hòa, ủy;
 * "new": hoà, uỷ) thì báo mọi chỗ khác kiểu đã chọn, kể cả khi cả văn bản cùng một kiểu.
 */
export function checkToneStyle(doc: CheckDocument, _profile?: StandardProfile, style?: "old" | "new"): Issue[] {
  const uses = toneUses(doc);
  const oldCount = uses.filter((use) => use.old).length;
  if (!style && (oldCount === 0 || oldCount === uses.length)) return [];
  const keepOld = style ? style === "old" : oldCount * 2 >= uses.length;
  const byParagraph = new Map<CheckParagraph, string[]>();
  for (const use of uses) if (use.old !== keepOld) byParagraph.set(use.p, [...(byParagraph.get(use.p) ?? []), use.word]);
  const sample = uses.find((use) => use.old === keepOld)?.word ?? "";
  return [...byParagraph].map(([p, words]) => {
    const edits = words.map((word) => ({ find: word, replacement: switchTone(word, keepOld) }));
    return paragraphIssue(p, {
      ruleId: "text.tone",
      severity: "warning",
      message: style
        ? `Đã chọn kiểu đặt dấu "${keepOld ? "hòa, ủy" : "hoà, uỷ"}": ở đây viết ${[...new Set(words)].map((word) => `"${word}"`).join(", ")}.`
        : `Văn bản dùng lẫn hai kiểu đặt dấu thanh: ở đây viết ${[...new Set(words)].map((word) => `"${word}"`).join(", ")}, phần lớn chỗ khác viết như "${sample}".`,
      reference: NOT_STANDARD,
      actual: edits[0].find,
      expected: edits[0].replacement,
      fix: { kind: "edits", index: p.index, edits, label: "Thống nhất cách đặt dấu thanh" },
    });
  });
}

/* ---------------------------------------------------------------- Phụ lục được nhắc mà không có */

const APPENDIX = /Phụ lục(?:\s+(?:số\s+)?([IVX]+|\d{1,2}))?(?!\p{L})/giu;
/** Cho biết phụ lục là của chính văn bản này, không phải của nghị định, thông tư được viện dẫn. */
const OWN_APPENDIX = /(?:kèm theo|đính kèm|gửi kèm|của)\s+(?:\p{L}+\s+){0,3}này(?!\p{L})|\(?(?:kèm theo|đính kèm|gửi kèm)\)?\s*[.;,)]?\s*$/iu;

export function checkMissingAppendix(doc: CheckDocument): Issue[] {
  const label = (text: string): string => text.toUpperCase().replace(/\s+/g, " ").replace("PHỤ LỤC SỐ ", "PHỤ LỤC ").trim();
  // Nhãn phụ lục: đoạn riêng chỉ có "Phụ lục", "Phụ lục I"; nhãn tự đánh số (đoạn không có chữ) nhận qua tên style.
  const headings = doc.paragraphs.filter((p) => !p.inTable && /^PHỤ LỤC(?:\s+(?:SỐ\s+)?(?:[IVX]+|\d{1,2}))?[.:]?$/iu.test(p.resolved.text.trim())).map((p) => label(p.resolved.text.replace(/[.:]\s*$/u, "")));
  if (doc.paragraphs.some((p) => /PhuLuc/u.test(p.styleName ?? ""))) return [];
  const issues: Issue[] = [];
  const seen = new Set<string>();
  for (const p of doc.paragraphs) {
    const text = p.resolved.text;
    if (/^PHỤ LỤC/iu.test(text.trim())) continue;
    for (const m of text.matchAll(APPENDIX)) {
      // Xét từ chỗ nhắc tới hết câu; dấu chấm trong số hiệu không theo sau bởi khoảng trắng nên không cắt câu.
      const rest = text.slice(m.index + m[0].length).split(/\.\s|;/u)[0];
      if (!OWN_APPENDIX.test(rest) || /Nghị định|Thông tư|Luật|Nghị quyết số|Quyết định số/u.test(rest)) continue;
      const name = label(m[0]);
      if (seen.has(name) || (m[1] === undefined ? headings.length > 0 : headings.includes(name))) continue;
      seen.add(name);
      issues.push(
        paragraphIssue(p, {
          ruleId: "text.appendix",
          severity: "warning",
          message: `Văn bản nhắc "${m[0]}" kèm theo nhưng trong tệp không thấy phụ lục này. Nếu phụ lục để ở tệp riêng thì bỏ qua.`,
          reference: NOT_STANDARD,
          actual: clip(text, m.index, m[0].length),
        }),
      );
    }
  }
  return issues;
}

/* ---------------------------------------------------------------- Tên cơ quan cũ */

/** Cặp tên cũ, tên mới do người dùng tự nhập; tên mới trống thì chỉ nhắc, không sửa. */
export interface OldName {
  from: string;
  to: string;
}

const CITATION_NEAR = /\d+(?:\/\d{4})?\/[\p{Lu}Đ][\p{Lu}\d]*(?:[-‑][\p{Lu}\d]+)*[^.;]{0,120}$/u;

export function oldNamesRule(names: readonly OldName[]): (doc: CheckDocument, profile: StandardProfile) => Issue[] {
  const wanted = names.map((name) => ({ from: name.from.trim(), to: name.to.trim() })).filter((name) => name.from !== "");
  return (doc) => {
    const issues: Issue[] = [];
    for (const p of doc.paragraphs) {
      const text = p.resolved.text;
      const lower = text.toLowerCase();
      for (const { from, to } of wanted) {
        // Tên mới có thể chứa tên cũ (thêm chữ "thành phố"…): chỗ đã viết đúng tên mới thì bỏ qua.
        const inNew = to.toLowerCase().indexOf(from.toLowerCase());
        for (let at = lower.indexOf(from.toLowerCase()); at >= 0; at = lower.indexOf(from.toLowerCase(), at + from.length)) {
          if (/\p{L}/u.test(text[at - 1] ?? "") || /\p{L}/u.test(text[at + from.length] ?? "")) continue;
          if (inNew >= 0 && lower.slice(at - inNew, at - inNew + to.length) === to.toLowerCase()) continue;
          const actual = text.slice(at, at + from.length);
          const cited = CITATION_NEAR.test(text.slice(0, at));
          const replacement = actual === actual.toUpperCase() ? to.toUpperCase() : to;
          issues.push(
            paragraphIssue(p, {
              ruleId: "text.oldName",
              severity: "warning",
              message: cited
                ? `"${actual}" nằm trong danh sách tên cũ. Chỗ này đang viện dẫn văn bản; nếu là tên cơ quan đã ban hành văn bản đó thì giữ nguyên.`
                : `"${actual}" nằm trong danh sách tên cũ${to === "" ? "" : `; tên hiện nay: "${to}"`}.`,
              reference: "Danh sách tên cũ do bạn nhập ở tab Kiểm tra, mục Tên cũ",
              actual,
              expected: to === "" ? undefined : replacement,
              fix: cited || to === "" ? undefined : { kind: "edits", index: p.index, edits: [{ find: actual, replacement }], label: `Đổi thành "${replacement}"` },
            }),
          );
        }
      }
    }
    return issues;
  };
}
