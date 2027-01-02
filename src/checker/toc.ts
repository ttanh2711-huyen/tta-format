import { assignRoles, type ParagraphRole } from "../office/paragraphRoles";
import { CONTENTS_LINE, TITLE_MAX } from "./headingRules";
import { isLegacy } from "./legacyRules";
import type { CheckDocument, CheckParagraph } from "./types";

/**
 * Nhận đề mục để lập mục lục: Phần, Chương, Phụ lục; Mục và mục số La Mã; Điều; khoản in đậm. Mục lục không phải thành
 * phần thể thức của Nghị định 30 hay Hướng dẫn 05, chỉ để văn bản dài dễ tra.
 */
export interface TocEntry {
  index: number;
  /** 1 là cao nhất, tối đa 3. */
  level: number;
  text: string;
}

const APPENDIX = /^phụ\s+lục(?!\p{L})/iu;

function groupOf(p: CheckParagraph, role: ParagraphRole, text: string): number | undefined {
  if (role === "chuong" || APPENDIX.test(text)) return 0;
  if (role === "muc" || role === "deMuc") return 1;
  if (role === "dieu") return 2;
  // "1. Công tác…" chỉ là đề mục khi cả dòng in đậm và ngắn.
  return role === "khoan" && p.resolved.bold === true && text.length <= 150 && !/[;,]$/u.test(text) ? 3 : undefined;
}

export function findHeadings(doc: CheckDocument): TocEntry[] {
  const found: Array<{ index: number; group: number; text: string }> = [];
  for (const p of doc.paragraphs) {
    const text = p.resolved.text.replace(/\s+/g, " ").trim();
    if (p.inTable || text === "" || isLegacy(p) || CONTENTS_LINE.test(p.resolved.text) || /^toc\b|mục lục/iu.test(p.styleName ?? "")) continue;
    const role = assignRoles([text])[0];
    // Điều dài là cả câu quy định: mục lục lấy cả đoạn nên bỏ.
    if (text.length > TITLE_MAX) continue;
    const group = groupOf(p, role, text);
    if (group !== undefined) found.push({ index: p.index, group, text });
  }
  // Cấp theo những loại đề mục thật sự có: văn bản chỉ có "I." và "1." thì "I." là cấp 1.
  const groups = [...new Set(found.map((f) => f.group))].sort((a, b) => a - b);
  return found.map((f) => ({ index: f.index, level: Math.min(groups.indexOf(f.group) + 1, 3), text: f.text }));
}
