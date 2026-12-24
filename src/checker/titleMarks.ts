import type { StandardProfile } from "../standards/types";
import { paragraphIssue } from "./common";
import { CLAUSE_TITLE_MAX, CONTENTS_LINE, findHeadings, isUpper, quotedParagraphs, textOf, TITLE_MAX, titleOf } from "./headingRules";
import type { CheckDocument, CheckParagraph, Fix, Issue } from "./types";

/**
 * Tiêu đề của phần, chương, mục, điều, khoản đứng một dòng riêng và không có dấu ở cuối dòng.
 *
 * Căn cứ: Nghị định 30 (Phụ lục I, Phần I, Mục II.6.đ) quy định khoản có tiêu đề thì số thứ tự và tiêu đề ở một dòng riêng. Hai chuẩn
 * không nói về dấu cuối dòng; các ví dụ minh hoạ và đề mục của chính hai văn bản đều không có dấu. Hướng dẫn 05 (Phần II, Mục
 * I.6.2.4.d) không buộc tên khoản xuống dòng riêng. Vì vậy cả hai quy tắc chỉ là cảnh báo và cần người dùng xem trước khi sửa.
 */

/** "I. ", "I- ", "1. ", "1.1. " ở đầu dòng, sau đó là chữ hoa. */
const ROMAN = /^[IVXLC]+[.-]\s*(?=\p{Lu})/u;
const NUMBER = /^(?:\d{1,2}\.)+\s*(?=\p{Lu})/u;
/** Câu dẫn vào phần liệt kê ("… như sau:", "… gồm:") phải giữ dấu hai chấm. */
const LEAD_IN = /(?<!\p{L})(?:sau|sau đây|gồm|gồm có|như|là|rằng|cụ thể|trong đó|(?:có|chịu) trách nhiệm)\s*:$/iu;
const LIST_ITEM = /^(?:[-–+•*]\s*|[a-zđ](?:\)\s*|\.\s+))/u;
/** Nhãn điền thông tin ("1. Thời gian: 8 giờ …") không phải tiêu đề của khoản. */
const FIELD_LABEL = /^(?:thời gian|địa điểm|thành phần|chủ trì|chủ tọa|thư ký|họ và tên|ngày sinh|chức vụ|đơn vị|địa chỉ|số điện thoại|điện thoại|kính gửi)(?!\p{L})/iu;
/** Dấu hiệu của một câu văn hoàn chỉnh, khác với cụm từ làm tiêu đề. */
const SENTENCE = /(?<!\p{L})(?:đã|đang|sẽ|phải|không|được|có|là|đề nghị|yêu cầu|giao|căn cứ)(?!\p{L})/iu;
const EFFECT = /(?:có hiệu lực|chịu trách nhiệm)/iu;
const SENTENCE_MIN = 60;

/** Câu văn in đậm cả đoạn: kết thúc bằng dấu chấm, dài và có vị ngữ. */
export function isBoldSentence(p: CheckParagraph): boolean {
  const text = textOf(p);
  if (p.resolved.bold !== true || p.resolved.boldLead !== undefined || !/[.;]$/u.test(text)) return false;
  return EFFECT.test(text) || (text.length >= SENTENCE_MIN && SENTENCE.test(text));
}
/** Nội dung ngắn hơn mức này sau tiêu đề coi như giá trị của một nhãn, không phải lời văn của khoản. */
const CONTENT_MIN = 40;

const EXAMPLES = "suy từ các ví dụ minh hoạ, không có câu quy định về dấu cuối dòng";

function reference(state: boolean, line: boolean): string {
  if (state) return line ? "Phụ lục I, Phần I, Mục II.6.đ" : `Phụ lục I, Phần I, Mục II.6.đ và Mục V (${EXAMPLES})`;
  return line ? "HD 05, Phần II, Mục I.6.2.4.d (không buộc xuống dòng riêng; đây là cách trình bày thống nhất của add-in)" : `HD 05, Phần II, Mục I.6.2.4 và mẫu chữ minh hoạ (${EXAMPLES})`;
}

/** Tiêu đề đứng riêng một dòng nhưng còn dấu ở cuối. */
function titlesWithMark(doc: CheckDocument, profile: StandardProfile): CheckParagraph[] {
  const quoted = quotedParagraphs(doc);
  const headings = findHeadings(doc, profile);
  const indexes = new Set(headings.map(({ p }) => p.index));
  // "Điều 2." chưa có tên: dấu chấm thuộc về số thứ tự.
  const dieu = new Set(headings.filter(({ kind, rest }) => kind === "dieu" && /\p{L}/u.test(rest)).map(({ p }) => p.index));
  const names = new Set(headings.filter(({ kind, rest }) => kind !== "dieu" && rest === "").map((heading) => titleOf(doc, heading, indexes)?.index));
  const filled = doc.paragraphs.filter((p) => p.inTable || textOf(p) !== "");

  return filled.filter((p, i) => {
    const text = textOf(p);
    if (p.inTable || quoted.has(p.index) || !/[\p{L}\p{N})”"]\s*[.:;,]$/u.test(text) || CONTENTS_LINE.test(text)) return false;
    if (names.has(p.index)) return true;
    if (isBoldSentence(p)) return false;
    // Chỉ đậm phần đầu, sau đó còn chữ thường: không phải cả dòng là tiêu đề, xem `runInTitles`.
    if (p.resolved.boldLead !== undefined && /[\p{L}\p{N}]/u.test(p.resolved.text.slice(p.resolved.boldLead.length))) return false;
    const roman = ROMAN.test(text);
    if (!(roman || NUMBER.test(text) || dieu.has(p.index)) || text.length > (roman ? TITLE_MAX : CLAUSE_TITLE_MAX) || LEAD_IN.test(text)) return false;

    // Tiêu đề phải có nội dung ở dưới; không có thì là câu văn, hoặc nhãn của một biểu mẫu chưa điền.
    const next = filled[i + 1];
    if (!next || indexes.has(next.index)) return false;
    const after = textOf(next);
    if (!next.inTable && (ROMAN.test(after) || (!roman && sameLevel(text, after)))) return false;
    if (next.inTable && doc.tables?.find((table) => table.index === next.table?.index)?.bordersNone) return false;

    if (p.resolved.bold === true || (roman && isUpper(text))) return true;
    // Chữ thường: dấu chấm là của câu văn; dấu hai chấm trước bảng, danh sách có thể là của câu dẫn.
    return text.endsWith(":") && (roman || (!next.inTable && !LIST_ITEM.test(after) && !NUMBER.test(after)));
  });
}

const depth = (text: string): number => (NUMBER.exec(text)?.[0].match(/\d+/g) ?? []).length;
const sameLevel = (text: string, after: string): boolean => depth(after) > 0 && depth(after) <= depth(text);

interface RunIn {
  p: CheckParagraph;
  title: string;
  fix?: Fix;
}

/** Khoản, mục có tiêu đề in đậm nhưng nội dung viết liền sau trên cùng một dòng: "1. **Công tác chỉ đạo:** Trong tháng, …". */
function runInTitles(doc: CheckDocument): RunIn[] {
  const quoted = quotedParagraphs(doc);
  const found: RunIn[] = [];
  for (const p of doc.paragraphs) {
    const raw = p.resolved.text;
    const lead = p.resolved.boldLead;
    if (lead === undefined || p.inTable || quoted.has(p.index) || !raw.startsWith(lead)) continue;
    // Dấu ngăn có thể nằm ngoài phần chữ đậm.
    const mark = /[.:]\s*$/u.exec(lead)?.[0] ?? /^\s*[.:]\s*/u.exec(raw.slice(lead.length))?.[0];
    if (mark === undefined) continue;
    const inside = /[.:]\s*$/u.test(lead);
    const end = inside ? lead.length - mark.length : lead.length;
    let start = end + mark.length;
    start += /^\s*/u.exec(raw.slice(start))![0].length;
    const title = raw.slice(0, end).trim();
    const name = title.replace(ROMAN, "").replace(NUMBER, "");
    if (name === title || name === "" || title.length > CLAUSE_TITLE_MAX || FIELD_LABEL.test(name) || LEAD_IN.test(`${title}:`)) continue;
    if (raw.slice(start).trim().length < CONTENT_MIN) continue;

    const from = Math.max(0, end - 25);
    const find = raw.slice(from, start);
    // Word tìm theo lần xuất hiện đầu tiên, và hiểu "^" cùng dấu tab theo cách riêng.
    const safe = raw.indexOf(find) === from && !/[\^\t]/u.test(find);
    found.push({ p, title, ...(safe ? { fix: { kind: "split", index: p.index, find, replacement: raw.slice(from, end).trimEnd(), label: "Đưa nội dung xuống dòng dưới, bỏ dấu sau tiêu đề" } } : {}) });
  }
  return found;
}

export function checkTitleMarks(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const state = profile.headerKind === "quocHieu";
  const issues: Issue[] = titlesWithMark(doc, profile).map((p) => {
    const text = p.resolved.text.trim();
    const tail = text.slice(-30);
    const bare = tail.replace(/\s*[.:;,]$/u, "");
    return paragraphIssue(p, {
      ruleId: "structure.title.mark",
      severity: "warning",
      message: `Tiêu đề đứng riêng một dòng thì không đặt dấu "${text.slice(-1)}" ở cuối. Nếu đây là câu văn hoặc câu dẫn vào phần liệt kê thì giữ nguyên.`,
      reference: reference(state, false),
      actual: text.slice(-12),
      expected: text.replace(/\s*[.:;,]$/u, "").slice(-12),
      fix: { kind: "edits", index: p.index, edits: [{ find: tail, replacement: bare }], label: "Bỏ dấu ở cuối tiêu đề" },
    });
  });
  for (const { p, title, fix } of runInTitles(doc)) {
    issues.push(
      paragraphIssue(p, {
        ruleId: "structure.title.line",
        severity: "warning",
        message: `Tiêu đề "${title.length > 60 ? `${title.slice(0, 60)}…` : title}" phải đứng riêng một dòng, không có dấu ở cuối; nội dung xuống dòng dưới.${fix ? "" : " Đặt con trỏ trước nội dung rồi bấm Enter, xoá dấu sau tiêu đề."}`,
        reference: reference(state, true),
        expected: title,
        fix,
      }),
    );
  }
  return issues;
}
