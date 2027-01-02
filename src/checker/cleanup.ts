import { assignRoles } from "../office/paragraphRoles";
import type { StandardProfile } from "../standards/types";
import { locateComponents } from "./componentMap";
import { CONTENTS_LINE } from "./headingRules";
import { checkSpaces } from "./contentRules";
import { checkLegacyFonts, isLegacy } from "./legacyRules";
import type { CheckDocument, CheckParagraph, Fix } from "./types";

/**
 * Rà văn bản dán từ nơi khác (PDF, web, bản cũ) và lập danh sách chỗ nên dọn. Chỉ đề xuất: người dùng xem từng chỗ, bỏ chọn
 * chỗ không đúng rồi mới áp dụng. Khối đầu, khối cuối, bảng và dòng canh giữa không bị đụng, trừ việc chuyển mã phông cũ
 * và bỏ dấu cách thừa.
 */

export type CleanupKind = "legacy" | "softBreak" | "merge" | "blank" | "indent" | "spaces";

export const CLEANUP_LABEL: Record<CleanupKind, string> = {
  legacy: "Chuyển mã phông cũ sang Unicode",
  softBreak: "Xuống dòng Shift+Enter giữa câu",
  merge: "Câu bị ngắt thành nhiều đoạn",
  blank: "Dòng trống thừa",
  indent: "Thụt đầu dòng bằng dấu cách, dấu tab",
  spaces: "Dấu cách thừa",
};

export interface CleanupItem {
  id: string;
  kind: CleanupKind;
  /** Đoạn đầu tiên bị sửa. */
  index: number;
  /** Đoạn cuối cùng bị sửa (khác `index` khi gộp đoạn). */
  end: number;
  before: string;
  after: string;
  /** Vị trí (từ 0) các dấu xuống dòng Shift+Enter cần thay bằng dấu cách. */
  breaks?: number[];
  /** Cách sửa dùng chung với bộ kiểm tra (chuyển mã, dấu cách). */
  fix?: Fix;
}

const clip = (text: string): string => {
  const line = text.replace(/\t/g, "→").replace(/\u00a0/g, " ");
  return line.length > 90 ? `${line.slice(0, 44)} … ${line.slice(-44)}` : line;
};

const ENDS_SENTENCE = /[.!?:;…]["”’»)\]]*\s*$/u;
const STARTS_LOWER = /^\s*\p{Ll}/u;
const POINT_LABEL = /^\s*(?:[a-zđ]{1,2}[).]\s|[-–—+•*]\s)/u;
/** Đoạn ngắn hơn mức này không phải dòng bị ngắt giữa chừng khi dán. */
const WRAPPED_MIN = 40;

const isUpperLine = (text: string): boolean => /\p{L}/u.test(text) && text === text.toUpperCase();
const textOf = (p: CheckParagraph): string => p.resolved.text;
const filled = (p: CheckParagraph): boolean => textOf(p).trim() !== "";
const positioned = (p: CheckParagraph): boolean => p.resolved.align === "center" || p.resolved.align === "right";

/** Vùng nội dung: sau khối đầu (kể cả "Kính gửi") và trước khối "Nơi nhận" gõ ngoài bảng. */
export function bodyRange(doc: CheckDocument, profile: StandardProfile): { start: number; end: number } {
  const found = locateComponents(doc, profile);
  const head = [found.title, found.tieuNgu, found.so, found.date, found.typeTitle, found.kinhGui, ...found.letterSubject, ...found.subject, ...found.kinhGuiNames];
  const last = doc.paragraphs.length === 0 ? 0 : doc.paragraphs[doc.paragraphs.length - 1].index;
  const end = found.noiNhan && !found.noiNhan.inTable ? found.noiNhan.index : last + 1;
  const start = Math.max(-1, ...head.filter((p): p is CheckParagraph => p !== undefined && p.index < end).map((p) => p.index)) + 1;
  return { start, end };
}

const plainBody = (p: CheckParagraph): boolean => !p.inTable && !isLegacy(p) && !positioned(p) && !CONTENTS_LINE.test(textOf(p)) && !/^toc\b|mục lục/iu.test(p.styleName ?? "");

/** Đoạn `b` có phải phần nối tiếp của câu đang dở ở đoạn `a` không. */
function continues(a: CheckParagraph, b: CheckParagraph): boolean {
  const first = textOf(a).trim();
  const next = textOf(b);
  return (
    b.index === a.index + 1 &&
    first.length >= WRAPPED_MIN &&
    !isUpperLine(first) &&
    !ENDS_SENTENCE.test(first) &&
    STARTS_LOWER.test(next) &&
    !POINT_LABEL.test(next) &&
    !b.resolved.numbered &&
    !a.resolved.hasObject &&
    !b.resolved.hasObject &&
    !a.resolved.sectionEnd &&
    !b.resolved.sectionEnd &&
    assignRoles([next.trim()])[0] === "noiDung"
  );
}

/** Các dấu Shift+Enter nằm giữa câu: dòng trước chưa hết câu, dòng sau mở đầu bằng chữ thường. */
function midSentenceBreaks(lines: readonly string[]): number[] {
  return lines.slice(1).flatMap((line, i) => {
    const previous = lines[i].trim();
    return previous !== "" && !ENDS_SENTENCE.test(previous) && STARTS_LOWER.test(line) && !POINT_LABEL.test(line) ? [i] : [];
  });
}

const joinLines = (lines: readonly string[], breaks: readonly number[]): string => lines.reduce((text, line, i) => (i === 0 ? line : breaks.includes(i - 1) ? `${text.trimEnd()} ${line.trimStart()}` : `${text} ↵ ${line}`), "");

/** Khoảng trắng đầu dòng dùng để thụt đầu đoạn; dài hơn là canh vị trí chữ nên giữ. */
function indentOf(text: string): string | undefined {
  const lead = /^[ \u00a0\t]+/u.exec(text)?.[0];
  if (!lead || lead.split("\t").length > 2 || lead.length > 8) return undefined;
  const rest = text.slice(lead.length);
  return rest.trim() === "" || isUpperLine(rest) || /\t| {3,}/u.test(rest) ? undefined : lead;
}

export function planCleanup(doc: CheckDocument, profile: StandardProfile): CleanupItem[] {
  const items: CleanupItem[] = [];
  for (const issue of checkLegacyFonts(doc, profile)) {
    if (issue.location.kind !== "paragraph" || !issue.fix) continue;
    const { index } = issue.location;
    items.push({ id: `legacy:${index}`, kind: "legacy", index, end: index, before: issue.actual ?? "", after: issue.expected ?? "", fix: issue.fix });
  }

  const { start, end } = bodyRange(doc, profile);
  const body = doc.paragraphs.filter((p) => p.index >= start && p.index < end);
  const at = new Map(doc.paragraphs.map((p) => [p.index, p]));

  for (const p of body) {
    if (!plainBody(p)) continue;
    if (filled(p)) {
      const lines = p.resolved.breakLines;
      const breaks = lines ? midSentenceBreaks(lines) : [];
      if (lines && breaks.length > 0) items.push({ id: `softBreak:${p.index}`, kind: "softBreak", index: p.index, end: p.index, before: clip(lines.join(" ↵ ")), after: clip(joinLines(lines, breaks)), breaks });
      const lead = indentOf(textOf(p));
      if (lead) items.push({ id: `indent:${p.index}`, kind: "indent", index: p.index, end: p.index, before: clip(textOf(p)), after: clip(textOf(p).slice(lead.length)) });
      continue;
    }
    // Dòng trống: không đụng dòng kề bảng (Word cần), ngắt trang, ngắt phần, hình, đường kẻ.
    const r = p.resolved;
    const around = [at.get(p.index - 1), at.get(p.index + 1)];
    if (r.hasObject || r.numbered || r.sectionEnd || r.floatingLinesMm || r.otherDrawing || r.borderBottom || around.some((n) => n === undefined || n.inTable)) continue;
    items.push({ id: `blank:${p.index}`, kind: "blank", index: p.index, end: p.index, before: "(dòng trống)", after: "(xoá)" });
  }

  // Gộp đoạn: các đoạn nối tiếp nhau thành một chỗ sửa.
  for (let i = 0; i < body.length; i += 1) {
    if (!plainBody(body[i]) || !filled(body[i])) continue;
    let last = i;
    while (last + 1 < body.length && plainBody(body[last + 1]) && continues(body[last], body[last + 1])) last += 1;
    if (last === i) continue;
    const parts = body.slice(i, last + 1).map((p) => textOf(p).trim());
    items.push({ id: `merge:${body[i].index}`, kind: "merge", index: body[i].index, end: body[last].index, before: clip(parts.join(" ¶ ")), after: clip(parts.join(" ")) });
    i = last;
  }

  for (const issue of checkSpaces(doc)) {
    if (issue.location.kind !== "paragraph" || !issue.fix) continue;
    const { index } = issue.location;
    const p = at.get(index);
    if (!p || isLegacy(p)) continue;
    const after = issue.fix.kind === "edits" ? issue.fix.edits.reduce((text, edit) => text.replace(edit.find, edit.replacement), textOf(p)) : textOf(p);
    items.push({ id: `spaces:${index}`, kind: "spaces", index, end: index, before: clip(textOf(p)), after: clip(after), fix: issue.fix });
  }

  const order = Object.keys(CLEANUP_LABEL);
  return items.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.index - b.index);
}

/** Một lượt ghi lại đoạn: gộp `index`…`end`, hoặc sửa một đoạn, hoặc xoá dòng trống. */
export interface CleanupBlock {
  index: number;
  end: number;
  remove?: true;
  /** Dấu Shift+Enter cần bỏ, theo thứ tự đoạn trong khối (0 là đoạn `index`). */
  breaks: number[][];
  indent: boolean;
}

/** Gom các chỗ sửa bố cục đã chọn thành các khối không chồng nhau, xếp từ cuối văn bản lên để chỉ số không lệch. */
export function cleanupBlocks(items: readonly CleanupItem[]): CleanupBlock[] {
  const blocks: CleanupBlock[] = [];
  const blockOf = (index: number): CleanupBlock | undefined => blocks.find((b) => index >= b.index && index <= b.end);
  const make = (index: number, end: number): CleanupBlock => {
    const block: CleanupBlock = { index, end, breaks: Array.from({ length: end - index + 1 }, () => []), indent: false };
    blocks.push(block);
    return block;
  };
  for (const item of items) if (item.kind === "merge") make(item.index, item.end);
  for (const item of items) {
    if (item.kind === "blank") {
      if (!blockOf(item.index)) make(item.index, item.index).remove = true;
    } else if (item.kind === "softBreak" || item.kind === "indent") {
      const block = blockOf(item.index) ?? make(item.index, item.index);
      if (item.kind === "softBreak") block.breaks[item.index - block.index] = item.breaks ?? [];
      // Gộp đoạn đã bỏ khoảng trắng đầu các đoạn sau; chỉ đoạn đầu khối cần thụt lại.
      else if (item.index === block.index) block.indent = true;
    }
  }
  return blocks.sort((a, b) => b.index - a.index);
}
