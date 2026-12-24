import { fromRoman, toRoman } from "../ooxml/appendixLabel";
import type { StandardProfile } from "../standards/types";
import { checkCenter, lookProblems } from "./appendixRules";
import { paragraphIssue, replaceFix } from "./common";
import type { CheckDocument, CheckParagraph, Issue } from "./types";

/**
 * Đề mục Phần, Chương, Mục, Tiểu mục, Điều và khoản có tiêu đề, nhận theo chữ gõ trong đoạn nên đúng cả với văn bản gõ tay.
 * Nhãn do Word tự đánh số không nằm trong chữ của đoạn nên không xét số; tên Chương, tên Mục đặt theo style của add-in đã có
 * quy tắc riêng (`structureRules.ts`).
 *
 * Nghị định 30 (Phụ lục I, Phần I, Mục II.6.d, đ): Phần, Chương đánh số La Mã, Mục, Tiểu mục, Điều đánh số Ả Rập; nhãn một dòng riêng,
 * canh giữa, in thường, đậm; phải có tiêu đề ngay dưới, canh giữa, in hoa, đậm; khoản có tiêu đề thì cả dòng đậm.
 * Hướng dẫn 05 (Phần II, Mục I.6.2.4): Phần, Chương ghi số La Mã hoặc bằng chữ ("Phần thứ nhất"); tên phần, chương, mục "nếu có";
 * không quy định kiểu chữ riêng cho khoản có tên. Hai chuẩn không nói rõ số phải liên tục nên nhảy số chỉ là cảnh báo.
 */

export type HeadingKind = "phan" | "chuong" | "muc" | "tieuMuc" | "dieu";

export interface Heading {
  p: CheckParagraph;
  kind: HeadingKind;
  /** Từ và số đúng như người dùng gõ ("CHƯƠNG", "II"). */
  word: string;
  numeral: string;
  form: "roman" | "arabic" | "words";
  value?: number;
  /** Dấu sau số ("." ":" "-" hoặc trống) và chữ viết liền trên cùng dòng. */
  separator: string;
  rest: string;
  /** Lần thứ mấy bắt đầu lại từ đầu: văn bản ban hành kèm theo, phụ lục có số thứ tự riêng. */
  scope: number;
}

const WORDS: Record<HeadingKind, string> = { phan: "Phần", chuong: "Chương", muc: "Mục", tieuMuc: "Tiểu mục", dieu: "Điều" };
const ORDINALS: Record<string, number> = { nhất: 1, hai: 2, ba: 3, tư: 4, bốn: 4, năm: 5, sáu: 6, bảy: 7, bẩy: 7, tám: 8, chín: 9, mười: 10 };
const HEADING = /^(Phần|PHẦN|Chương|CHƯƠNG|Mục|MỤC|Tiểu mục|TIỂU MỤC|Điều|ĐIỀU)\s+(?:(?:thứ|THỨ)\s+(\p{L}+)|([IVXLC]+)|(\d{1,3})([a-zđ]?))(?![\p{L}\d/])\s*([.:–-]?)\s*(.*)$/u;
/** Dòng mục lục: có dấu dẫn hoặc số trang sau dấu tab. */
export const CONTENTS_LINE = /\.{4,}|…{2,}|\t\s*\d+\s*$/u;
const ATTACHED = /^\(?\s*(?:ban hành\s+)?(?:kèm|đính kèm)\s+theo(?!\p{L})/iu;
/** Đầu một phụ lục hoặc một biểu mẫu ("Mẫu số 02"). */
const APPENDIX = /^(?:phụ\s+lục(?!\p{L})|mẫu\s+(?:số\s*:?\s*)?\d)/iu;
/** "Điều 5 Luật Đê điều" là viện dẫn, không phải đề mục. */
const CITES = /^(?:của|Luật|Bộ luật|Pháp lệnh|Nghị|Thông tư|Quyết định|Hướng dẫn|Quy|Điều lệ|Hiến pháp)(?!\p{L})/u;
const CLAUSE = /^(\d{1,2})\.\s+(?=\p{Lu})/u;
/** Đề mục, tên khoản dài hơn mức này là câu văn. */
export const TITLE_MAX = 200;
export const CLAUSE_TITLE_MAX = 120;

export const textOf = (p: CheckParagraph): string => p.resolved.text.replace(/\u00a0/g, " ").trim();
export const isUpper = (text: string): boolean => /\p{L}/u.test(text) && text === text.toUpperCase();

function kindOf(word: string): HeadingKind {
  const lower = word.toLowerCase();
  return (Object.keys(WORDS) as HeadingKind[]).find((kind) => WORDS[kind].toLowerCase() === lower)!;
}

function parseHeading(p: CheckParagraph): Omit<Heading, "scope"> | undefined {
  const text = textOf(p);
  if (p.inTable || CONTENTS_LINE.test(text) || /^toc\b|mục lục/iu.test(p.styleName ?? "")) return undefined;
  const m = HEADING.exec(text);
  if (!m) return undefined;
  const [, word, ordinal, roman, arabic, suffix = "", separator, rest] = m;
  const kind = kindOf(word);
  const stands = p.resolved.bold === true || p.resolved.align === "center";
  if (kind === "dieu") {
    // "Điều 5." luôn là đề mục; thiếu dấu chấm thì chỉ nhận khi cả dòng trông như tiêu đề.
    if (separator !== "." && (rest === "" || p.resolved.bold !== true || text.length > TITLE_MAX || !/^\p{Lu}/u.test(rest) || CITES.test(rest))) return undefined;
  } else if (rest !== "" && (text.length > TITLE_MAX || CITES.test(rest) || !(isUpper(rest) || (separator !== "" && stands)))) {
    return undefined;
  }
  const base = { p, kind, word, separator, rest };
  if (ordinal !== undefined) return ORDINALS[ordinal.toLowerCase()] === undefined ? undefined : { ...base, numeral: ordinal, form: "words", value: ORDINALS[ordinal.toLowerCase()] };
  if (roman !== undefined) return { ...base, numeral: roman, form: "roman", value: fromRoman(roman) };
  return { ...base, numeral: `${arabic}${suffix}`, form: "arabic", value: Number(arabic) };
}

/** Đoạn nằm trong phần trích nguyên văn nhiều đoạn (“Điều 5. … ”) của văn bản sửa đổi: đề mục ở đó thuộc văn bản khác. */
export function quotedParagraphs(doc: CheckDocument): Set<number> {
  const inside = new Set<number>();
  const list = doc.paragraphs;
  for (let i = 0; i < list.length; i += 1) {
    const text = list[i].resolved.text;
    if (text.lastIndexOf("“") <= text.lastIndexOf("”")) continue;
    let end = i + 1;
    while (end < list.length && !/[“”]/u.test(list[end].resolved.text)) end += 1;
    // Không thấy dấu đóng thì coi như gõ thiếu, không bỏ qua phần còn lại của văn bản.
    if (end >= list.length || !/^[^“]*”/u.test(list[end].resolved.text)) continue;
    for (let k = i + 1; k <= end; k += 1) inside.add(list[k].index);
  }
  return inside;
}

export function findHeadings(doc: CheckDocument, profile: StandardProfile): Heading[] {
  const quoted = quotedParagraphs(doc);
  const types = new Set(profile.docTypes.map((type) => type.name.toUpperCase()));
  const result: Heading[] = [];
  let scope = 0;
  for (const p of doc.paragraphs) {
    const text = textOf(p);
    // Quốc hiệu hoặc tiêu đề Đảng lần nữa là khối đầu của một văn bản khác (biểu mẫu đính kèm).
    if (p.inTable ? text.startsWith(profile.identifyingTitle) : types.has(text) || ATTACHED.test(text) || APPENDIX.test(text)) scope += 1;
    if (quoted.has(p.index)) continue;
    const heading = parseHeading(p);
    if (heading) result.push({ ...heading, scope });
  }
  return result;
}

const nextFilled = (doc: CheckDocument, at: CheckParagraph): CheckParagraph | undefined => doc.paragraphs.find((p) => p.index > at.index && (p.inTable || textOf(p) !== ""));

/** Tên của Phần, Chương, Mục: dòng ngay dưới nhãn, in hoa hoặc trông như tiêu đề (canh giữa, đậm, không phải câu). */
export function titleOf(doc: CheckDocument, heading: Heading, headings: ReadonlySet<number>): CheckParagraph | undefined {
  const next = nextFilled(doc, heading.p);
  if (!next || next.inTable || headings.has(next.index)) return undefined;
  const text = textOf(next);
  if (text.length > TITLE_MAX || /^(?:\d+|[IVXLC]+)\.\s|^[a-zđ]\)\s/u.test(text)) return undefined;
  const { align, bold } = next.resolved;
  return isUpper(text) || ((align === "center" || bold === true) && !/[.;:]$/u.test(text)) ? next : undefined;
}

/**
 * Khoản có tiêu đề: dòng "1. Phạm vi" ngắn, không có dấu kết câu, ngay dưới là nội dung của khoản. Dòng nối liền sau một khoản khác
 * mà không có nội dung ở giữa là danh sách ("1. Ông A", "2. Ông B"), không phải tiêu đề.
 */
export function clauseTitles(doc: CheckDocument): CheckParagraph[] {
  const filled = doc.paragraphs.filter((p) => p.inTable || textOf(p) !== "");
  const quoted = quotedParagraphs(doc);
  return filled.filter((p, i) => {
    const text = textOf(p);
    if (p.inTable || quoted.has(p.index) || !CLAUSE.test(text) || text.length > CLAUSE_TITLE_MAX || CONTENTS_LINE.test(text) || !/[\p{L}\p{N})”"]$/u.test(text)) return false;
    const next = filled[i + 1];
    const previous = filled[i - 1];
    if (!next || (previous !== undefined && !previous.inTable && CLAUSE.test(textOf(previous)))) return false;
    if (next.inTable) return !doc.tables?.find((table) => table.index === next.table?.index)?.bordersNone;
    const after = textOf(next);
    return !CLAUSE.test(after) && !HEADING.test(after) && !/^[IVXLC]+[.-]\s/u.test(after) && !isUpper(after);
  });
}

/** Vai trò của các đoạn là đề mục, để quy tắc đoạn văn không đòi canh đều hai bên ("center") hay dấu chấm cuối ("title"). */
export function headingRoles(doc: CheckDocument, profile: StandardProfile): Map<number, "center" | "title"> {
  const headings = findHeadings(doc, profile);
  const indexes = new Set(headings.map(({ p }) => p.index));
  const roles = new Map<number, "center" | "title">();
  for (const p of clauseTitles(doc)) roles.set(p.index, "title");
  for (const heading of headings) {
    if (heading.kind === "dieu") {
      if (textOf(heading.p).length <= CLAUSE_TITLE_MAX) roles.set(heading.p.index, "title");
      continue;
    }
    roles.set(heading.p.index, "center");
    const title = heading.rest === "" ? titleOf(doc, heading, indexes) : undefined;
    if (title) roles.set(title.index, "center");
  }
  return roles;
}

export function checkHeadings(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const state = profile.headerKind === "quocHieu";
  const { elements, styles } = profile;
  const labelRule = (kind: HeadingKind) => (kind === "phan" || kind === "chuong" ? elements.phanChuong : (elements.mucTieuMuc ?? elements.mucSo));
  const titleRule = (kind: HeadingKind) => (kind === "phan" || kind === "chuong" ? (elements.tieuDePhanChuong ?? elements.tenPhanChuong) : (elements.tieuDeMucTieuMuc ?? elements.tenMuc));
  /** Cỡ chữ của đoạn canh trái hoặc mang style của chuẩn đã do quy tắc đoạn văn xét. */
  const sizeFor = (p: CheckParagraph, size: { min: number; max: number }) => (p.resolved.align === "center" && !(p.styleName ?? "").startsWith(styles.prefix) ? size : { min: 0, max: 999 });
  const headings = findHeadings(doc, profile);
  const indexes = new Set(headings.map(({ p }) => p.index));
  const issues: Issue[] = [...checkOrder(headings, state ? "Phụ lục I, Phần I, Mục II.6.đ" : "HD 05, Phần II, Mục I.6.2.4")];

  for (const heading of headings) {
    const { p, kind, word, numeral, form, value, separator, rest } = heading;
    const text = textOf(p);
    const name = WORDS[kind];
    const reference = kind === "dieu" ? elements.dieu.source : labelRule(kind).source;
    const wantRoman = kind === "phan" || kind === "chuong";

    const wrongForm = wantRoman ? form === "arabic" || (form === "words" && state) : form !== "arabic";
    if (wrongForm || value === undefined) {
      const right = value === undefined ? undefined : wantRoman ? toRoman(value) : String(value);
      const shown = form === "words" ? /(?:thứ|THỨ)\s+\p{L}+/u.exec(text)![0] : numeral;
      issues.push(
        paragraphIssue(p, {
          ruleId: "structure.heading.number",
          severity: "error",
          message: `Số thứ tự của ${name} phải là chữ số ${wantRoman ? "La Mã" : "Ả Rập"}${wantRoman && !state ? " hoặc ghi bằng chữ (\"thứ nhất\")" : ""}${right ? `: ${name} ${right}` : `; "${numeral}" không phải số đúng`}. Sửa xong hãy đổi cả chỗ nhắc tới ${name} này trong nội dung.`,
          reference,
          actual: shown,
          expected: right,
          ...(right ? { fix: { kind: "edits" as const, index: p.index, edits: [{ find: `${word}${text.slice(word.length, text.indexOf(shown, word.length))}${shown}`, replacement: `${word} ${right}` }], label: `Ghi "${name} ${right}"` } } : {}),
        }),
      );
    }

    if (word === word.toUpperCase()) {
      const label = text.slice(0, text.length - rest.length).trim();
      const lower = form === "words" ? label.charAt(0) + label.slice(1).toLowerCase() : `${name}${label.slice(word.length)}`;
      issues.push(paragraphIssue(p, { ruleId: "structure.heading.case", severity: "error", message: `Từ "${name}" phải in thường.`, reference, actual: label, expected: lower, fix: { kind: "edits", index: p.index, edits: [{ find: label, replacement: lower }], label: `Ghi "${lower}"` } }));
    }

    if (kind === "dieu") {
      if (separator !== ".") {
        const label = text.slice(0, text.length - rest.length);
        issues.push(paragraphIssue(p, { ruleId: "structure.dieu.dot", severity: "error", message: "Sau số thứ tự của Điều phải có dấu chấm.", reference, actual: label.trim(), expected: `${word} ${numeral}.`, fix: { kind: "edits", index: p.index, edits: [{ find: label, replacement: `${word} ${numeral}. ` }], label: `Ghi "${word} ${numeral}."` } }));
      }
      // Điều mang style của chuẩn đã có quy tắc riêng.
      if (p.styleName !== `${styles.prefix}Dieu` && p.resolved.bold !== true) {
        const short = text.length <= CLAUSE_TITLE_MAX && !/[.;:]$/u.test(rest);
        issues.push(paragraphIssue(p, { ruleId: "structure.dieu.bold", severity: "error", message: `Từ "Điều", số thứ tự và tiêu đề của Điều phải in đậm.${short ? "" : " Nội dung viết liền sau số thì để chữ thường: bôi đen riêng phần đề mục rồi bấm Ctrl+B."}`, reference, ...(short ? { fix: { kind: "font" as const, index: p.index, bold: true, label: "In đậm Điều" } } : {}) }));
      }
      continue;
    }

    if (rest !== "") {
      issues.push(paragraphIssue(p, { ruleId: "structure.heading.line", severity: "error", message: `Từ "${name}" và số thứ tự phải là một dòng riêng; tên ${name} xuống dòng dưới (đặt con trỏ sau số rồi bấm Enter).`, reference }));
      continue;
    }
    const what = `Từ "${name}" và số thứ tự`;
    issues.push(...checkCenter(p, "structure.heading.center", what, reference));
    const label = lookProblems(p, { size: sizeFor(p, labelRule(kind).sizePt), bold: true, italic: false });
    if (label.font) issues.push(paragraphIssue(p, { ruleId: "structure.heading.format", severity: "error", message: `${what} phải ${label.problems.join(", ")}.`, reference, fix: label.font }));

    const rule = titleRule(kind);
    const title = titleOf(doc, heading, indexes);
    if (!title) {
      if (state) issues.push(paragraphIssue(p, { ruleId: "structure.heading.title", severity: "error", message: `${name} ${numeral} chưa có tiêu đề; ${name} phải có tiêu đề ở dòng ngay dưới (in hoa, đậm, canh giữa).`, reference: "Phụ lục I, Phần I, Mục II.6.d" }));
      continue;
    }
    const titleWhat = `Tên ${name}`;
    issues.push(...checkCenter(title, "structure.title.center", titleWhat, rule.source));
    // Tên Chương, tên Mục mang style của chuẩn: in hoa, in đậm đã do `checkStructureTitles` xét.
    if (/(?:TieuDe|Ten)(?:PhanChuong|Muc)/u.test((title.styleName ?? "").startsWith(styles.prefix) ? title.styleName! : "")) continue;
    const titleText = textOf(title);
    if (!isUpper(titleText)) issues.push(paragraphIssue(title, { ruleId: "structure.title.upper", severity: "error", message: `${titleWhat} phải in hoa.`, reference: rule.source, actual: titleText, expected: titleText.toUpperCase(), fix: replaceFix(title, titleText.toUpperCase(), `In hoa tên ${name}`) }));
    const look = lookProblems(title, { size: sizeFor(title, rule.sizePt), bold: true, italic: false });
    if (look.font) issues.push(paragraphIssue(title, { ruleId: "structure.title.format", severity: "error", message: `${titleWhat} phải ${look.problems.join(", ")}.`, reference: rule.source, fix: look.font }));
  }

  if (state) {
    for (const p of clauseTitles(doc)) {
      const { problems, font } = lookProblems(p, { size: { min: 0, max: 999 }, bold: true, italic: false });
      if (font) issues.push(paragraphIssue(p, { ruleId: "structure.khoan.title", severity: "warning", message: `Dòng này giống khoản có tiêu đề (một dòng riêng, nội dung ở dưới): số thứ tự và tiêu đề của khoản phải ${problems.join(", ")}. Nếu đây là câu văn thì thêm dấu kết câu.`, reference: elements.khoanCoTieuDe.source, fix: font }));
    }
  }
  return issues;
}

/** Cấp cha: khi sang cấp cha mới, số của cấp con bắt đầu lại từ 1. */
const PARENTS: Record<HeadingKind, readonly HeadingKind[]> = { phan: [], chuong: ["phan"], muc: ["phan", "chuong"], tieuMuc: ["phan", "chuong", "muc"], dieu: [] };

/** Số thứ tự liên tục. Chương sang Phần mới được chạy tiếp hoặc bắt đầu lại; Mục, Tiểu mục bắt đầu lại; Điều chạy suốt văn bản. */
function checkOrder(headings: readonly Heading[], reference: string): Issue[] {
  const issues: Issue[] = [];
  let last = new Map<HeadingKind, number>();
  const fresh = new Set<HeadingKind>();
  let scope = -1;
  for (const { p, kind, value, numeral, form, scope: own } of headings) {
    if (own !== scope) {
      last = new Map();
      fresh.clear();
      scope = own;
    }
    for (const child of Object.keys(PARENTS) as HeadingKind[]) if (PARENTS[child].includes(kind)) fresh.add(child);
    if (value === undefined) continue;
    const previous = last.get(kind);
    const restarted = fresh.has(kind);
    const allowed = new Set<number>();
    if (restarted) allowed.add(1);
    if (previous !== undefined && (!restarted || kind === "chuong")) allowed.add(previous + 1);
    // Điều bổ sung (Điều 5a) đi sau Điều 5.
    if (previous !== undefined && /[a-zđ]$/u.test(numeral) && form === "arabic") allowed.add(previous);
    if (allowed.size > 0 && !allowed.has(value)) {
      const show = (n: number): string => (form === "roman" ? toRoman(n) : String(n));
      const want = previous !== undefined && !(restarted && kind !== "chuong") ? previous + 1 : 1;
      const name = WORDS[kind];
      const why = previous !== undefined && want !== 1 ? `đứng sau ${name} ${show(previous)}` : "là mục đầu tiên ở đây";
      issues.push(
        paragraphIssue(p, {
          ruleId: kind === "dieu" ? "structure.dieu.sequence" : "structure.heading.order",
          severity: "warning",
          message: `${name} ${form === "words" ? `thứ ${numeral}` : numeral} ${why}; kiểm tra lại số bị trùng, bỏ sót hoặc đảo thứ tự.${kind === "dieu" && value === 1 ? " Số Điều chạy suốt văn bản, không bắt đầu lại ở mỗi Chương." : ""} Sửa số thì sửa cả chỗ viện dẫn trong nội dung.`,
          reference: `${reference} (chuẩn không nói rõ số phải liên tục)`,
          actual: `${name} ${numeral}`,
          expected: `${name} ${show(want)}`,
        }),
      );
    }
    last.set(kind, value);
    fresh.delete(kind);
  }
  return issues;
}

