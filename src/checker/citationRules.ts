import { findSoHieu } from "../ooxml/noBreak";
import { findBasisBlocksWithPlacement } from "./basisRules";
import { paragraphIssue } from "./common";
import type { CheckDocument, CheckParagraph, Fix, Issue } from "./types";

/**
 * Viện dẫn văn bản trong phần nội dung (Nghị định 30, Phụ lục I, Mục II.6; chưa đối chiếu được điểm cụ thể, xem
 * `docs/nd30-ambiguities.md`):
 * - lần viện dẫn đầu: ghi đầy đủ tên loại, số, ký hiệu, thời gian ban hành, tên cơ quan ban hành và trích yếu
 *   (Luật, Pháp lệnh chỉ ghi tên loại và tên);
 * - các lần viện dẫn tiếp theo: chỉ ghi tên loại và số, ký hiệu.
 *
 * Quy tắc này chỉ báo khi một văn bản đã được viện dẫn đầy đủ ở phần nội dung rồi mà lần sau lại chép nguyên cụm ngày, cơ
 * quan ban hành. Căn cứ ban hành (khối "Căn cứ…") luôn ghi đầy đủ nên không xét. Cụm "ngày … của …" của lần sau chỉ được tự
 * cắt khi trùng từng chữ với cụm ở lần đầu (chép nguyên): cụm khác đi thì chỉ báo, vì không biết đâu là hết tên cơ quan,
 * trích yếu.
 */

const LOAI = "Nghị định|Nghị quyết|Quyết định|Thông tư liên tịch|Thông tư|Chỉ thị|Kế hoạch|Công văn|Hướng dẫn|Quy chế|Quy định|Thông báo|Kết luận|Chương trình|Đề án|Báo cáo|Tờ trình";
const BEFORE = new RegExp(`(${LOAI})\\s+(?:số\\s+)?$`, "u");
/** "ngày 05 tháng 3 năm 2020 của Chính phủ về công tác văn thư": đến dấu câu kế tiếp (, ; . : hoặc ngoặc) hay hết đoạn. */
const TAIL = /^\s+ngày\s+(?:\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4}|\d{1,2}\/\d{1,2}\/\d{4})\s+của\s+[^,;.:()]+/u;
/** Chiều dài tối đa của chữ tìm trong Word (giới hạn 255 ký tự của Range.search). */
const MAX_FIND = 250;

interface Citation {
  key: string;
  label: string;
  tail?: string;
}

function citationsIn(text: string): Citation[] {
  const out: Citation[] = [];
  for (const { token, index } of findSoHieu(text)) {
    const before = BEFORE.exec(text.slice(0, index));
    if (!before) continue;
    const tail = TAIL.exec(text.slice(index + token.length))?.[0].replace(/\s+$/u, "");
    out.push({ key: `${before[1].toLowerCase()} ${token}`, label: `${before[1]} số ${token}`, tail });
  }
  return out;
}

export function checkRepeatedCitations(doc: CheckDocument): Issue[] {
  const basis = new Set(findBasisBlocksWithPlacement(doc).flatMap((block) => block.paragraphs.map((p) => p.index)));
  const body: CheckParagraph[] = doc.paragraphs.filter((p) => !p.inTable && !basis.has(p.index) && p.resolved.text.trim() !== "");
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
        reference: "Phụ lục I, Mục II.6, Nghị định 30/2020/NĐ-CP (viện dẫn lần đầu ghi đầy đủ; các lần tiếp theo chỉ ghi tên loại và số, ký hiệu); cần đối chiếu điểm cụ thể",
        actual: repeats[0].tail.replace(/^\s+/u, ""),
        fix,
      }),
    );
  }
  return issues;
}
