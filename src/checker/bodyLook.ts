import type { StandardProfile } from "../standards/types";
import { lookProblems } from "./appendixRules";
import { findBasisBlocks, BASIS_LINE } from "./basisRules";
import { paragraphIssue } from "./common";
import { locateComponents } from "./componentMap";
import { CONTENTS_LINE, isUpper, quotedParagraphs, textOf, TITLE_MAX } from "./headingRules";
import { isBodyParagraph, PROSE_MIN_CHARS } from "./paragraphRules";
import { isBoldSentence } from "./titleMarks";
import type { CheckDocument, CheckParagraph, Fix, Issue } from "./types";

/**
 * Kiểu chữ của phần nội dung: mục số La Mã (in hoa, đậm), lời văn (chữ đứng, không đậm), nhãn điểm "a)", phông chữ trong bảng.
 *
 * Căn cứ: Nghị định 30, Phụ lục I, Phần I, Mục I.4 (phông), II.6.đ, II.6.e, bảng mẫu chữ Mục V.6; Hướng dẫn 05, Phần II, Mục I.6.2 và mẫu
 * chữ minh hoạ. Cỡ chữ trong bảng số liệu không chuẩn nào quy định nên không xét. Mục số La Mã chỉ có trong Nghị định 30.
 */

const ROMAN_ITEM = /^[IVX]+\.\s*(?=\p{L})/u;
const VERDICT = /^QUYẾT\s+(?:ĐỊNH|NGHỊ)\s*:?$/u;
/** Dòng thường in nghiêng: chú thích, nguồn, đơn vị tính, lời trong ngoặc, trích dẫn. */
const NOTE_LINE = /^(?:[(“"[*]|ghi chú|chú thích|nguồn|đơn vị tính|đvt|lưu ý|kèm theo)/iu;

/** Mục "I. NHỮNG KẾT QUẢ…": in hoa, đậm, đứng, cỡ 13 đến 14. */
function checkRomanItems(doc: CheckDocument, profile: StandardProfile, quoted: ReadonlySet<number>): Issue[] {
  const items = doc.paragraphs.filter((p) => !p.inTable && !quoted.has(p.index) && ROMAN_ITEM.test(textOf(p)) && textOf(p).length <= TITLE_MAX && !CONTENTS_LINE.test(textOf(p)));
  // Phải có mục "I." thì "V. " hay "X. " mới chắc là số thứ tự, không phải chữ viết tắt.
  if (!items.some((p) => /^I\./u.test(textOf(p)))) return [];
  const reference = "Phụ lục I, Phần I, Mục V.6.b (số thứ tự và tiêu đề của mục)";
  return items.flatMap((p) => {
    const issues: Issue[] = [];
    const text = p.resolved.text.trim();
    const whole = p.resolved.boldLead === undefined;
    // Tiêu đề đậm viết liền với nội dung: quy tắc `structure.title.line` tách dòng trước.
    if (!whole) return issues;
    const { problems, font } = lookProblems(p, { size: { min: 0, max: Infinity }, bold: true, italic: false });
    if (problems.length > 0) issues.push(paragraphIssue(p, { ruleId: "structure.muc.format", severity: "error", message: `Mục đánh số La Mã phải ${problems.join(", ")}.`, reference, fix: font }));
    if (!isUpper(text)) {
      const expected = text.toUpperCase();
      issues.push(paragraphIssue(p, { ruleId: "structure.muc.upper", severity: "error", message: 'Số thứ tự và tiêu đề của mục phải in hoa ("I. NHỮNG KẾT QUẢ…").', reference, actual: text, expected, fix: { kind: "replace", index: p.index, find: text, replacement: expected, label: "In hoa tiêu đề mục" } }));
    }
    return issues;
  });
}

/** Lời văn in nghiêng cả đoạn, hoặc câu văn in đậm cả đoạn. */
function checkProse(doc: CheckDocument, profile: StandardProfile, quoted: ReadonlySet<number>): Issue[] {
  const found = locateComponents(doc, profile);
  const used = new Set([found.title, found.tieuNgu, found.typeTitle, ...found.subject, found.kinhGui, ...found.kinhGuiNames, found.noiNhan, ...found.recipients].flatMap((p) => (p ? [p.index] : [])));
  for (const p of findBasisBlocks(doc).flat()) used.add(p.index);
  const verdict = doc.paragraphs.find((p) => VERDICT.test(textOf(p)))?.index ?? -1;
  const reference = profile.elements.noiDung.source;
  return doc.paragraphs.flatMap((p) => {
    const text = textOf(p);
    if (p.index <= verdict || used.has(p.index) || quoted.has(p.index) || text.length < PROSE_MIN_CHARS || !isBodyParagraph(p, profile) || isUpper(text) || BASIS_LINE.test(text)) return [];
    const make = (ruleId: string, message: string, fix: Fix): Issue => paragraphIssue(p, { ruleId, severity: "warning", message, reference, fix });
    const issues: Issue[] = [];
    if (p.resolved.italic === true && p.resolved.italicMixed !== true && !NOTE_LINE.test(text)) {
      issues.push(make("body.italic", "Nội dung văn bản trình bày chữ đứng; cả đoạn này đang in nghiêng. Nếu là chú thích hoặc lời trích thì giữ nguyên.", { kind: "font", index: p.index, italic: false, label: "Bỏ in nghiêng" }));
    }
    if (isBoldSentence(p)) {
      issues.push(make("body.bold", "Câu văn đang in đậm cả đoạn; chỉ in đậm tiêu đề của điều, khoản, mục. Nếu cố ý nhấn mạnh thì giữ nguyên.", { kind: "font", index: p.index, bold: false, label: "Bỏ in đậm" }));
    }
    return issues;
  });
}

/** Bảng số liệu dùng phông khác Times New Roman. Khối đầu, khối cuối có quy tắc riêng nên bỏ qua. */
function checkTableFont(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const data = new Set((doc.tables ?? []).filter((table) => !table.bordersNone).map((table) => table.index));
  const found = locateComponents(doc, profile);
  for (const p of [found.title, found.noiNhan]) if (p?.table) data.delete(p.table.index);
  return doc.paragraphs.flatMap((p: CheckParagraph) => {
    const name = p.resolved.fontName;
    if (!p.table || !data.has(p.table.index) || textOf(p) === "" || name === undefined || name.toLowerCase() === profile.font.name.toLowerCase()) return [];
    return [paragraphIssue(p, { ruleId: "table.font", severity: "error", message: `Chữ trong bảng dùng phông "${name}"; cả văn bản dùng ${profile.font.name}.`, reference: profile.font.source, actual: name, expected: profile.font.name, fix: { kind: "font", index: p.index, name: profile.font.name, label: `Đổi phông chữ thành ${profile.font.name}` } })];
  });
}

export function checkBodyLook(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const quoted = quotedParagraphs(doc);
  return [...(profile.headerKind === "quocHieu" ? checkRomanItems(doc, profile, quoted) : []), ...checkProse(doc, profile, quoted), ...checkTableFont(doc, profile)];
}
