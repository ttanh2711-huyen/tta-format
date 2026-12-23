import { findSoHieu } from "../ooxml/noBreak";
import type { StandardProfile } from "../standards/types";
import { findBasisBlocksWithPlacement } from "./basisRules";
import { paragraphIssue } from "./common";
import type { CheckDocument, CheckParagraph, Fix, Issue } from "./types";

/**
 * Viện dẫn văn bản, hai chuẩn cùng quy cách (Nghị định 30, Phụ lục I, Phần I, Mục II.6.b, đã đối chiếu bản gốc): "Khi viện dẫn lần đầu văn bản có
 * liên quan, phải ghi đầy đủ tên loại, số, ký hiệu của văn bản, thời gian ban hành văn bản, tên cơ quan, tổ chức ban hành văn
 * bản và trích yếu nội dung văn bản (đối với Luật và Pháp lệnh chỉ ghi tên loại và tên của Luật, Pháp lệnh); trong các lần
 * viện dẫn tiếp theo, chỉ ghi tên loại và số, ký hiệu của văn bản đó."
 *
 * - `cite.first.short`: lần đầu nhắc tới một văn bản mà không ghi ngày ban hành và cơ quan ban hành. Chỉ báo, không sửa: add-in
 *   không biết ngày, cơ quan, trích yếu. Văn bản đã ghi đầy đủ ở khối căn cứ (II.6.a) thì coi như đã nhắc tới.
 * - `cite.repeat.full`: lần sau vẫn ghi đầy đủ. Khối căn cứ luôn ghi đầy đủ (II.6.a) nên không bị báo. Cụm "ngày … của …" chỉ
 *   được tự cắt khi trùng từng chữ với cụm ở lần đầu; khác đi thì chỉ báo, vì không biết đâu là hết tên cơ quan, trích yếu.
 *
 * Hướng dẫn 05, Phần II, Mục I.6.1.4: "Khi viện dẫn nội dung của văn bản khác cần ghi đầy đủ tên loại văn bản, số, ký hiệu văn
 * bản, ngày, tháng, năm ban hành văn bản, tên cơ quan ban hành văn bản và trích yếu nội dung văn bản; các lần viện dẫn tiếp theo
 * cùng một văn bản đã dẫn thì chỉ ghi tên loại và số, ký hiệu của văn bản đó." Văn bản Đảng ghi dấu phẩy trước ngày: "Quy định số
 * 399-QĐ/TW, ngày 09/01/2026 của Ban Bí thư về …".
 *
 * - `cite.symbol` (chuẩn Đảng): "Nghị quyết số 18" không kèm ký hiệu.
 */

const LOAI = "Nghị định|Nghị quyết|Quyết định|Thông tư liên tịch|Thông tư|Chỉ thị|Kế hoạch|Công văn|Hướng dẫn|Quy chế|Quy định|Thông báo|Kết luận|Chương trình|Đề án|Báo cáo|Tờ trình|Thông tri|Quy trình";
const BEFORE = new RegExp(`(${LOAI})\\s+(?:số\\s+)?$`, "u");
/** "ngày 05 tháng 3 năm 2020 của Chính phủ về công tác văn thư": đến dấu câu kế tiếp (, ; . : hoặc ngoặc) hay hết đoạn. */
const TAIL = /^,?\s+ngày\s+(?:\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4}|\d{1,2}\/\d{1,2}\/\d{4})\s+của\s+[^,;.:()]+/u;
/** Chiều dài tối đa của chữ tìm trong Word (giới hạn 255 ký tự của Range.search). */
const MAX_FIND = 250;

interface Citation {
  key: string;
  label: string;
  tail?: string;
  /** Có cả ngày ban hành và "của" cơ quan ban hành trong cùng vế câu, theo thứ tự nào cũng được. */
  dated: boolean;
}

function citationsIn(text: string): Citation[] {
  const out: Citation[] = [];
  for (const { token, index } of findSoHieu(text)) {
    const before = BEFORE.exec(text.slice(0, index));
    if (!before) continue;
    const rest = text.slice(index + token.length);
    const tail = TAIL.exec(rest)?.[0].replace(/\s+$/u, "");
    const clause = rest.split(/[;:]|\.(?:\s|$)/u)[0];
    out.push({ key: `${before[1].toLowerCase()} ${token}`, label: `${before[1]} số ${token}`, tail, dated: /ngày\s+\d/u.test(clause) && /\scủa\s/u.test(clause) });
  }
  return out;
}

const referenceOf = (profile: StandardProfile): string => (profile.headerKind === "dang" ? "HD 05, Phần II, Mục I.6.1.4" : "Phụ lục I, Phần I, Mục II.6.b");

const isText = (p: CheckParagraph): boolean => !p.inTable && p.resolved.text.trim() !== "";

/** Lần viện dẫn đầu phải ghi đầy đủ. Dòng căn giữa (trích yếu, "Kèm theo Quyết định số…") có quy cách riêng nên không xét. */
export function checkFirstCitations(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const mentioned = new Set<string>();
  const issues: Issue[] = [];
  for (const p of doc.paragraphs) {
    if (!isText(p) || p.resolved.align === "center") continue;
    const short: string[] = [];
    for (const c of citationsIn(p.resolved.text)) {
      if (mentioned.has(c.key)) continue;
      mentioned.add(c.key);
      if (!c.dated) short.push(c.label);
    }
    if (short.length === 0) continue;
    issues.push(
      paragraphIssue(p, {
        ruleId: "cite.first.short",
        severity: "warning",
        message: `Lần viện dẫn đầu phải ghi đầy đủ tên loại, số, ký hiệu, thời gian ban hành, cơ quan ban hành và trích yếu: ${short.map((label) => `"${label}"`).join(", ")} chưa có "ngày … của …".`,
        reference: referenceOf(profile),
        actual: short[0],
        expected: `${short[0]}${profile.headerKind === "dang" ? "," : ""} ngày … tháng … năm … của … về …`,
      }),
    );
  }
  return issues;
}

/** "Nghị quyết số 18" (có chữ "số", không kèm ký hiệu): lần nào viện dẫn cũng phải có đủ số và ký hiệu. */
const BARE_NUMBER = new RegExp(`(?:${LOAI})\\s+số\\s+\\d+(?![\\d/\u2011-]|\\s*[-/])`, "gu");

export function checkCitationSymbols(doc: CheckDocument, profile: StandardProfile): Issue[] {
  if (profile.headerKind !== "dang") return [];
  return doc.paragraphs.filter(isText).flatMap((p) => {
    const found = [...new Set([...p.resolved.text.matchAll(BARE_NUMBER)].map((m) => m[0]))];
    if (found.length === 0) return [];
    return [paragraphIssue(p, { ruleId: "cite.symbol", severity: "warning", message: `Viện dẫn phải ghi cả số và ký hiệu của văn bản: ${found.map((f) => `"${f}"`).join(", ")} thiếu ký hiệu.`, reference: referenceOf(profile), actual: found[0], expected: `${found[0]}-…/…` })];
  });
}

export function checkRepeatedCitations(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const basis = new Set(findBasisBlocksWithPlacement(doc).flatMap((block) => block.paragraphs.map((p) => p.index)));
  const body: CheckParagraph[] = doc.paragraphs.filter((p) => isText(p) && !basis.has(p.index));
  const first = new Map<string, { index: number; tail: string }>();
  const issues: Issue[] = [];
  for (const p of body) {
    const repeats: Array<{ label: string; tail: string; same: boolean }> = [];
    for (const c of citationsIn(p.resolved.text)) {
      if (c.tail === undefined) continue;
      const seen = first.get(c.key);
      if (!seen) {
        first.set(c.key, { index: p.index, tail: c.tail });
        continue;
      }
      repeats.push({ label: c.label, tail: c.tail, same: p.index !== seen.index && c.tail === seen.tail && c.tail.length <= MAX_FIND });
    }
    if (repeats.length === 0) continue;
    const canFix = repeats.every((r) => r.same);
    const fix: Fix | undefined = canFix ? { kind: "edits", index: p.index, edits: repeats.map((r) => ({ find: r.tail, replacement: "" })), label: "Chỉ ghi tên loại và số, ký hiệu khi viện dẫn lại" } : undefined;
    const names = [...new Set(repeats.map((r) => `"${r.label}"`))].join(", ");
    issues.push(
      paragraphIssue(p, {
        ruleId: "cite.repeat.full",
        severity: "warning",
        message: `${names} đã được viện dẫn đầy đủ ở trên; các lần viện dẫn tiếp theo chỉ ghi tên loại và số, ký hiệu${fix ? "" : " (cụm ngày, cơ quan ban hành ở đây khác lần đầu hoặc nằm cùng đoạn với lần đầu nên không tự cắt được; hãy bỏ tay)"}.`,
        reference: referenceOf(profile),
        actual: repeats[0].tail.replace(/^\s+/u, ""),
        fix,
      }),
    );
  }
  return issues;
}
