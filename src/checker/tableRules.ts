import { paragraphIssue } from "./common";
import { sectionOf } from "./documentModel";
import type { StandardProfile } from "../standards/types";
import type { CheckDocument, Issue } from "./types";

/**
 * Bảng dữ liệu không rộng hơn vùng chữ. Nghị định 30 quy định lề trang (Phụ lục I, Phần I, Mục I.3) chứ không nói riêng về
 * bảng, và cho trình bày theo chiều ngang khi nội dung có bảng, biểu không làm thành phụ lục riêng (Mục I.2). Bảng rộng hơn vùng chữ thì cột bên
 * phải lòi ra ngoài lề, in ra có thể mất cột. Sửa bằng Layout > AutoFit > AutoFit Window (`Table.autoFitWindow()`).
 *
 * Chỉ xét bảng có viền (bảng khối đầu, khối cuối không viền và cố tình lấn lề trái). Tài liệu nhiều phần (có trang ngang)
 * thì so với vùng chữ của đúng phần chứa bảng; không xác định được phần thì bỏ qua.
 */
const TOLERANCE_MM = 1.5;
const vn = (n: number): string => n.toFixed(1).replace(".", ",");

export function checkTableWidth(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const tables = doc.tables ?? [];
  const issues: Issue[] = [];
  for (const table of tables) {
    const section = sectionOf(doc, table.firstParagraph);
    if (table.bordersNone || table.widthMm === undefined || section === undefined || !doc.pages[section]) continue;
    const { widthMm, marginsMm } = doc.pages[section];
    const textWidth = widthMm - marginsMm.left - marginsMm.right;
    const overRight = table.indentMm + table.widthMm - textWidth;
    const overLeft = -table.indentMm;
    if (overRight <= TOLERANCE_MM && overLeft <= TOLERANCE_MM) continue;
    const p = doc.paragraphs.find((item) => item.index === table.firstParagraph);
    if (!p) continue;
    issues.push(
      paragraphIssue(p, {
        ruleId: "table.width",
        severity: "warning",
        message: `Bảng rộng ${vn(table.widthMm)} mm, vùng chữ chỉ ${vn(textWidth)} mm (trang ${vn(widthMm)} mm, lề trái ${vn(marginsMm.left)} mm, lề phải ${vn(marginsMm.right)} mm); cột bên phải lòi ra ngoài lề, in ra có thể mất cột. Co bảng lại, hoặc trình bày văn bản theo chiều ngang nếu bảng nhiều cột.`,
        reference: `${profile.page.marginsMm.right.source} (định lề trang)`,
        actual: `${vn(table.widthMm)} mm`,
        expected: `${vn(textWidth)} mm`,
        fix: { kind: "fitTable", index: table.firstParagraph, label: "Co bảng vừa vùng chữ (Layout > AutoFit > AutoFit Window)" },
      }),
    );
  }
  return issues;
}
