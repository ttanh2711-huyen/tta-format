import { parseAppendixLabel, toRoman, type AppendixLabel } from "../ooxml/appendixLabel";
import type { StandardProfile } from "../standards/types";
import { paragraphIssue } from "./common";
import { sectionOf } from "./documentModel";
import type { CheckDocument, CheckParagraph, Fix, Issue } from "./types";

/**
 * Trang phụ lục, nhận theo chữ "Phụ lục ..." đứng riêng một dòng nên đúng cả với phụ lục gõ tay, không cần style.
 *
 * Nghị định 30 (Phụ lục I, Phần I, Mục III.1): nhãn một dòng riêng, canh giữa, in thường, cỡ 14, đứng, đậm; tên phụ lục (nếu có)
 * canh giữa, in hoa, 13–14, đứng, đậm; dòng chỉ dẫn canh giữa, in thường, nghiêng, 13–14; từ hai phụ lục đánh số La Mã; số trang
 * đánh riêng theo từng phụ lục. Hướng dẫn 05 (mục II.1, IV.5.2): nhãn một dòng riêng ở giữa, phải có tiêu đề, có chỉ dẫn, từ hai phụ
 * lục ghi số Ả-rập, số trang ghi riêng; Hướng dẫn 05 không quy định cỡ chữ, kiểu chữ của phụ lục nên không kiểm tra.
 *
 * Phụ lục có nhãn tự đánh số (đoạn không có chữ, do add-in chèn): số do Word sinh ra nên không kiểm tra số và kiểu chữ của nhãn.
 */

interface Appendix {
  p: CheckParagraph;
  /** undefined với nhãn tự đánh số. */
  label?: AppendixLabel;
}

const REFERENCE_LINE = /^\(?\s*(?:ban hành\s+)?(?:kèm|đính kèm)\s+theo(?!\p{L})/iu;
/** Số dòng có chữ tối đa đọc sau nhãn để tìm tên phụ lục và dòng chỉ dẫn. */
const HEAD_LINES = 5;

/** Nhãn phụ lục tự đánh số: đoạn trống mang style nhãn phụ lục của add-in, hoặc danh sách có nhãn "Phụ lục ...". */
const isAutoAppendix = (p: CheckParagraph, prefix: string): boolean => p.resolved.text.trim() === "" && (p.resolved.autoAppendix === true || p.styleName === `${prefix}PhuLucSo`);

function findAppendices(doc: CheckDocument, profile: StandardProfile): Appendix[] {
  return doc.paragraphs.flatMap((p): Appendix[] => {
    if (p.inTable) return [];
    if (isAutoAppendix(p, profile.styles.prefix)) return [{ p }];
    const label = parseAppendixLabel(p.resolved.text);
    if (!label) return [];
    // "Phụ lục I - ..." viết liền chỉ là nhãn khi được canh giữa; không thì là câu văn hoặc dòng danh mục.
    return label.inline && p.resolved.align !== "center" ? [] : [{ p, label }];
  });
}

/** Các dòng có chữ ngay sau nhãn, dừng ở bảng hoặc ở phụ lục sau. */
function headOf(doc: CheckDocument, at: number, until: number): CheckParagraph[] {
  const lines: CheckParagraph[] = [];
  for (const p of doc.paragraphs) {
    if (p.index <= at) continue;
    if (p.index >= until || p.inTable || lines.length >= HEAD_LINES) break;
    if (p.resolved.text.trim() !== "") lines.push(p);
  }
  return lines;
}

interface Look {
  size: { min: number; max: number };
  bold: boolean;
  italic: boolean;
}

/** So canh giữa, đậm, nghiêng, cỡ chữ của một dòng; trả về các điểm sai và cách sửa định dạng. */
export function lookProblems(p: CheckParagraph, look: Look): { problems: string[]; font?: Fix } {
  const { bold, italic, sizePt } = p.resolved;
  const problems: string[] = [];
  const font: { bold?: boolean; italic?: boolean; sizePt?: number } = {};
  if ((bold === true) !== look.bold) {
    problems.push(look.bold ? "in đậm" : "không đậm");
    font.bold = look.bold;
  }
  if ((italic === true) !== look.italic) {
    problems.push(look.italic ? "in nghiêng" : "chữ đứng");
    font.italic = look.italic;
  }
  if (sizePt !== undefined && (sizePt < look.size.min || sizePt > look.size.max)) {
    problems.push(`cỡ ${look.size.min === look.size.max ? look.size.max : `${look.size.min} đến ${look.size.max}`} pt`);
    font.sizePt = Math.min(look.size.max, Math.max(look.size.min, sizePt));
  }
  return problems.length === 0 ? { problems } : { problems, font: { kind: "font", index: p.index, ...font, label: `Đặt ${problems.join(", ")}` } };
}

const centered = (p: CheckParagraph): boolean => p.resolved.align === "center";
const centerFix = (p: CheckParagraph): Fix => ({ kind: "paragraph", index: p.index, align: "center", firstLineIndentMm: 0, label: "Canh giữa" });

export function checkCenter(p: CheckParagraph, ruleId: string, what: string, reference: string): Issue[] {
  const indent = p.resolved.firstLineIndentMm ?? 0;
  if (centered(p)) {
    // Dòng canh giữa mà còn thụt dòng đầu thì chữ lệch sang phải một nửa khoảng thụt, không thẳng với đường kẻ bên dưới.
    if (indent < 1) return [];
    const actual = `thụt dòng đầu ${String(Math.round(indent * 10) / 10).replace(".", ",")} mm`;
    return [paragraphIssue(p, { ruleId, severity: "error", message: `${what} đã canh giữa nhưng còn thụt dòng đầu nên lệch sang phải.`, reference, actual, expected: "không thụt dòng đầu", fix: { ...centerFix(p), label: "Bỏ thụt dòng đầu" } as Fix })];
  }
  return [paragraphIssue(p, { ruleId, severity: "error", message: `${what} phải canh giữa.`, reference, expected: "canh giữa", fix: centerFix(p) })];
}

function checkLook(p: CheckParagraph, ruleId: string, what: string, look: Look, reference: string): Issue[] {
  const { problems, font } = lookProblems(p, look);
  return problems.length === 0 ? [] : [paragraphIssue(p, { ruleId, severity: "error", message: `${what} phải ${problems.join(", ")}.`, reference, fix: font })];
}

export function checkAppendices(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const found = findAppendices(doc, profile);
  if (found.length === 0) return checkOrphanPageNumber(doc, profile);
  const state = profile.headerKind === "quocHieu";
  const roman = state;
  const elements = profile.elements;
  const refs = state
    ? { rule: elements.phuLucSo?.source ?? "", note: elements.phuLucChiDan?.source ?? "", number: `${(elements.phuLucSo?.source ?? "").replace(/III\.1\.b/, "III.1.a")}` }
    : { rule: "HD 05, Phần II, Mục II.1.2", note: "HD 05, Phần II, Mục II.1.2", number: "HD 05, Phần II, Mục II.1.1" };
  const issues: Issue[] = [];
  const numeral = (value: number): string => (roman ? toRoman(value) : String(value));

  // Phần thân phải có chỉ dẫn về phụ lục.
  const before = doc.paragraphs.filter((p) => p.index < found[0].p.index);
  if (before.some((p) => p.resolved.text.trim().length > 0) && !before.some((p) => /phụ\s+lục/iu.test(p.resolved.text))) {
    issues.push(paragraphIssue(found[0].p, { ruleId: "appendix.mention", severity: "warning", message: "Văn bản có phụ lục nhưng phần nội dung chưa nhắc tới; phải có chỉ dẫn về phụ lục (ví dụ \"tại Phụ lục kèm theo\").", reference: refs.number }));
  }

  // Số thứ tự.
  found.forEach(({ p, label }, i) => {
    if (!label) return;
    const want = numeral(i + 1);
    const shown = p.resolved.text.trim();
    const renumber = (value: string): Fix | undefined => {
      const next = label.numeral === undefined ? shown.replace(/^(phụ\s+lục)/iu, `$1 ${value}`) : shown.replace(label.numeral, value);
      return next === shown || shown.length > 200 ? undefined : { kind: "replace", index: p.index, find: shown, replacement: next, label: `Ghi "${label.inline ? next.split(/[.:–-]/u)[0].trim() : next}"` };
    };
    if (label.numeral === undefined) {
      if (found.length > 1) issues.push(paragraphIssue(p, { ruleId: "appendix.number", severity: "error", message: `Văn bản có ${found.length} phụ lục nên phải ghi số thứ tự bằng chữ số ${roman ? "La Mã" : "Ả-rập"}: Phụ lục ${want}.`, reference: refs.number, expected: `Phụ lục ${want}`, fix: renumber(want) }));
      return;
    }
    if (label.kind !== (roman ? "roman" : "arabic") || label.value === undefined) {
      const right = label.value === undefined ? want : numeral(label.value);
      issues.push(paragraphIssue(p, { ruleId: "appendix.number", severity: "error", message: `Số thứ tự phụ lục phải là chữ số ${roman ? "La Mã" : "Ả-rập"}: Phụ lục ${right}. Sửa xong hãy đổi cả chỗ nhắc phụ lục này trong nội dung.`, reference: refs.number, actual: label.numeral, expected: right, fix: renumber(right) }));
      return;
    }
    if (label.value !== i + 1) issues.push(paragraphIssue(p, { ruleId: "appendix.order", severity: "warning", message: `Phụ lục đứng thứ ${i + 1} trong văn bản nhưng ghi số ${label.numeral}; kiểm tra lại thứ tự, số bị trùng hoặc bỏ sót.`, reference: refs.number, actual: label.numeral, expected: want }));
  });

  found.forEach(({ p, label }, i) => {
    const until = found[i + 1]?.p.index ?? Number.POSITIVE_INFINITY;
    const text = p.resolved.text.trim();
    if (label) {
      if (label.inline) issues.push(paragraphIssue(p, { ruleId: "appendix.label.line", severity: "error", message: "Từ \"Phụ lục\" và số thứ tự phải là một dòng riêng; tên phụ lục xuống dòng dưới.", reference: refs.rule }));
      else {
        issues.push(...checkCenter(p, "appendix.label.center", "Từ \"Phụ lục\" và số thứ tự", refs.rule));
        const rule = elements.phuLucSo;
        if (rule) {
          if (/^PHỤ\s+LỤC/u.test(text)) {
            const lower = text.replace(/^PHỤ\s+LỤC/u, "Phụ lục").replace(/^Phụ lục SỐ /u, "Phụ lục số ");
            issues.push(paragraphIssue(p, { ruleId: "appendix.label.case", severity: "error", message: "Từ \"Phụ lục\" phải in thường.", reference: refs.rule, actual: text, expected: lower, fix: { kind: "replace", index: p.index, find: text, replacement: lower, label: `Ghi "${lower}"` } }));
          }
          issues.push(...checkLook(p, "appendix.label.format", "Từ \"Phụ lục\" và số thứ tự", { size: rule.sizePt, bold: true, italic: false }, refs.rule));
        }
      }
    }

    const head = headOf(doc, p.index, until);
    const note = head.find((line) => REFERENCE_LINE.test(line.resolved.text.trim()));
    const title = label?.inline ? undefined : head[0] !== undefined && head[0] !== note ? head[0] : undefined;
    // Hướng dẫn 05 bắt buộc có tiêu đề; Nghị định 30 ghi "tên Phụ lục (nếu có)".
    if (!title && !label?.inline && !state) issues.push(paragraphIssue(p, { ruleId: "appendix.title", severity: "error", message: "Phụ lục phải có tiêu đề, đặt dưới từ \"Phụ lục\" và số thứ tự.", reference: "HD 05, Phần II, Mục II.1.1" }));
    // Tên phụ lục đặt theo style của add-in đã có quy tắc riêng (structure.phuLuc.*).
    const titled = elements.phuLucTieuDe;
    if (title && titled && title.styleName !== `${profile.styles.prefix}PhuLucTieuDe` && (note !== undefined || centered(title))) {
      const name = title.resolved.text.trim();
      issues.push(...checkCenter(title, "appendix.title.center", "Tên phụ lục", titled.source));
      if (name !== name.toUpperCase()) issues.push(paragraphIssue(title, { ruleId: "appendix.title.upper", severity: "error", message: "Tên phụ lục phải in hoa.", reference: titled.source, actual: name.slice(0, 60), ...(name.length <= 200 ? { fix: { kind: "replace" as const, index: title.index, find: name, replacement: name.toUpperCase(), label: "In hoa tên phụ lục" } } : {}) }));
      issues.push(...checkLook(title, "appendix.title.format", "Tên phụ lục", { size: titled.sizePt, bold: true, italic: false }, titled.source));
    }
    if (!note) {
      issues.push(
        paragraphIssue(p, {
          ruleId: "appendix.note",
          severity: "warning",
          message: state
            ? "Dưới tên phụ lục chưa có dòng chỉ dẫn \"(Kèm theo văn bản số ... ngày ... tháng ... năm ... của ...)\". Văn bản điện tử vẫn có dòng này nhưng không phải điền số, ngày."
            : "Dưới tiêu đề phụ lục chưa có chỉ dẫn kèm theo văn bản (số, ký hiệu; ngày, tháng, năm; tên cơ quan ban hành).",
          reference: refs.note,
        }),
      );
      return;
    }
    const noted = elements.phuLucChiDan;
    if (noted) {
      issues.push(...checkCenter(note, "appendix.note.center", "Dòng chỉ dẫn kèm theo văn bản", noted.source));
      issues.push(...checkLook(note, "appendix.note.format", "Dòng chỉ dẫn kèm theo văn bản", { size: noted.sizePt, bold: false, italic: true }, noted.source));
    }
  });

  issues.push(...checkAppendixPages(doc, profile, found));
  return issues;
}

/** Văn bản không còn phụ lục nào nhưng số trang vẫn tính theo dấu trang phụ lục: Word in ra "Error! Bookmark not defined.". */
function checkOrphanPageNumber(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const section = doc.pageNumbers?.findIndex((info) => (info.appendices ?? 0) > 0) ?? -1;
  if (section < 0) return [];
  return [
    {
      ruleId: "page.number.appendix",
      severity: "error",
      message: "Số trang đang tính theo phụ lục đã bị xoá nên có thể in ra dòng báo lỗi; bấm Sửa để đánh lại.",
      reference: profile.pageNumber.source,
      location: { kind: "page", section: section + 1 },
      fix: { kind: "pageNumber", sizePt: profile.pageNumber.sizePt.max, label: "Đánh lại số trang" },
    },
  ];
}

/**
 * Số trang đánh riêng theo từng phụ lục: đúng khi số trang ở lề trên đã tính theo phụ lục (`appendices` đọc từ header), hoặc phần
 * chứa phụ lục được đặt "Bắt đầu từ 1" trong Word. Văn bản chưa có số trang thì để quy tắc số trang chung nhắc.
 */
function checkAppendixPages(doc: CheckDocument, profile: StandardProfile, found: readonly Appendix[]): Issue[] {
  const numbers = doc.pageNumbers;
  if (!numbers || !numbers.some((info) => info.inHeader)) return [];
  const marked = Math.max(...numbers.map((info) => info.appendices ?? 0));
  if (marked === found.length) return [];
  const byRestart = found.every(({ p }) => {
    const at = sectionOf(doc, p.index);
    const range = at === undefined ? undefined : doc.sections?.[at];
    return range?.restart === 1 && !doc.paragraphs.some((q) => q.index >= range.first && q.index < p.index && q.resolved.text.trim() !== "");
  });
  if (byRestart) return [];
  const { p } = found[Math.min(marked, found.length - 1)];
  return [
    paragraphIssue(p, {
      ruleId: "page.number.appendix",
      severity: "error",
      message: marked > found.length
        ? "Số trang đang tính theo phụ lục đã bị xoá nên có thể in ra dòng báo lỗi; bấm Sửa để đánh lại."
        : "Số trang phải đánh riêng theo từng phụ lục (mỗi phụ lục bắt đầu lại từ trang 1).",
      reference: profile.headerKind === "quocHieu" ? "Phụ lục I, Phần I, Mục III.1.đ" : "HD 05, Phần II, Mục IV.5.2",
      fix: { kind: "pageNumber", sizePt: profile.pageNumber.sizePt.max, appendices: true, label: "Đánh số trang riêng cho từng phụ lục" },
    }),
  ];
}
