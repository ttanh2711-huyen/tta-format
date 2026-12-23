import { foldNoBreak, soHieuTokens } from "../ooxml/noBreak";
import { basisState, RECHECK_DAYS, type LegalBasis } from "../settings/canCu";
import { vnDay } from "../settings/ngay";
import { findBasisBlocks } from "./basisRules";
import { paragraphIssue } from "./common";
import type { Rule } from "./engine";
import type { CheckDocument, CheckParagraph, Issue } from "./types";

/**
 * Đối chiếu căn cứ trong văn bản với kho căn cứ của người dùng, theo số hiệu. Add-in không tra cứu hiệu lực: mọi kết luận ở đây
 * lấy từ những gì người dùng đã ghi trong kho. Kho trống thì không báo gì.
 */

const REFERENCE = "Kho căn cứ do bạn nhập (add-in không tra cứu hiệu lực)";

/** Số hiệu có số (bỏ "/QĐ-UBND" còn trống số), bỏ số 0 đứng đầu để "05/2020" khớp "5/2020". */
export const basisNumbers = (text: string): string[] => soHieuTokens(text).map(foldNoBreak).filter((token) => /^\d/.test(token)).map((token) => token.replace(/^0+(?=\d)/, ""));

/** Ngày ban hành ghi ngay sau số hiệu, dạng "d/m/yyyy". */
function issuedOn(text: string): string | undefined {
  const m = /ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})|(?<!\d)(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/iu.exec(text);
  return m ? `${Number(m[1] ?? m[4])}/${Number(m[2] ?? m[5])}/${m[3] ?? m[6]}` : undefined;
}

const ROMAN_HEADING = /^(?:[IVX]+|\d+)\.\s/u;
const BASIS_HEADING = /^(?:[IVX]+|\d+)\.\s+Căn cứ(?:\s+pháp lý)?\s*:?$/iu;

/**
 * Đoạn là căn cứ: khối căn cứ ở đầu văn bản; các dòng "Căn cứ …;" liền nhau ở chỗ khác; và các đoạn dưới đề mục "Căn cứ pháp lý"
 * của tờ trình.
 */
function basisParagraphs(doc: CheckDocument): Set<number> {
  const found = new Set(findBasisBlocks(doc).flat().map((p) => p.index));
  let previous = false;
  let underHeading = false;
  for (const p of doc.paragraphs) {
    const text = p.resolved.text.trim();
    if (p.inTable || text === "") continue;
    if (ROMAN_HEADING.test(text) && !soHieuTokens(text).length) underHeading = BASIS_HEADING.test(text);
    const line: boolean = /^[-–—]?\s*Căn cứ\s/u.test(text) && (text.endsWith(";") || (previous && text.endsWith(".")));
    previous = line || underHeading || found.has(p.index);
    if (previous) found.add(p.index);
  }
  return found;
}

export function basisLibraryRule(bases: readonly LegalBasis[], today: string): Rule {
  const byNumber = new Map<string, LegalBasis>();
  // Một căn cứ có thể nhắc cả văn bản sửa đổi; số hiệu đầu tiên là của chính nó.
  for (const basis of bases) {
    const [own] = basisNumbers(basis.text);
    if (own && !byNumber.has(own)) byNumber.set(own, basis);
  }
  return (doc: CheckDocument): Issue[] => {
    if (byNumber.size === 0) return [];
    const issues: Issue[] = [];
    const inBasis = basisParagraphs(doc);
    const add = (p: CheckParagraph, ruleId: string, severity: Issue["severity"], message: string, actual: string): void => {
      issues.push(paragraphIssue(p, { ruleId: `basis.library.${ruleId}`, severity, message, reference: REFERENCE, actual }));
    };
    for (const p of doc.paragraphs) {
      const text = p.resolved.text;
      const isBasis = inBasis.has(p.index);
      const numbers = [...new Set(basisNumbers(text))];
      numbers.forEach((number, i) => {
        const basis = byNumber.get(number);
        const state = basis && basisState(basis, today);
        if (basis && state === "replaced") {
          add(p, "replaced", isBasis ? "error" : "warning", `Bạn đã đánh dấu văn bản số ${number} không còn dùng: ${basis.replacedBy}.${isBasis ? "" : " Nếu chỉ nhắc lại quá trình thì giữ nguyên."}`, number);
          return;
        }
        // Các mục còn lại chỉ xét số hiệu chính của dòng căn cứ.
        if (!isBasis || i > 0) return;
        if (!basis) add(p, "missing", "warning", `Văn bản số ${number} chưa có trong kho căn cứ; hãy kiểm tra hiệu lực rồi lưu vào kho.`, number);
        else if (state === "unchecked") add(p, "unchecked", "warning", `Văn bản số ${number} chưa ghi ngày kiểm tra hiệu lực trong kho.`, number);
        else if (state === "stale") add(p, "stale", "warning", `Văn bản số ${number} kiểm tra hiệu lực lần cuối ngày ${vnDay(basis.checkedOn)}, đã quá ${RECHECK_DAYS} ngày.`, number);
        const wrote = issuedOn(text);
        const saved = basis && issuedOn(basis.text);
        if (wrote && saved && wrote !== saved) add(p, "date", "warning", `Văn bản số ${number}: văn bản này ghi ngày ${wrote}, trong kho ghi ngày ${saved}.`, wrote);
      });
    }
    return issues;
  };
}
