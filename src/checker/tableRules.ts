import { paragraphIssue } from "./common";
import type { CheckDocument, Issue } from "./types";

/**
 * Bảng dữ liệu không rộng hơn vùng chữ (Phụ lục I, Phần I, Mục I.3: bảng nằm trong lề). Bảng rộng hơn vùng chữ thì cột bên
 * phải lòi ra ngoài lề, in ra có thể mất cột. Sửa bằng Layout > AutoFit > AutoFit Window (`Table.autoFitWindow()`).
 *
 * Chỉ xét bảng có viền (bảng khối đầu, khối cuối không viền và cố tình lấn lề trái), và chỉ khi tài liệu có một phần
 * (một thiết lập trang) vì chưa biết bảng nằm ở phần nào nếu có phần ngang.
 */
const TOLERANCE_MM = 1.5;
const vn = (n: number): string => n.toFixed(1).replace(".", ",");

export function checkTableWidth(doc: CheckDocument): Issue[] {
  const tables = doc.tables ?? [];
  if (doc.pages.length !== 1) return [];
  const { widthMm, marginsMm } = doc.pages[0];
  const textWidth = widthMm - marginsMm.left - marginsMm.right;
  const issues: Issue[] = [];
  for (const table of tables) {
    if (table.bordersNone || table.widthMm === undefined) continue;
    const overRight = table.indentMm + table.widthMm - textWidth;
    const overLeft = -table.indentMm;
    if (overRight <= TOLERANCE_MM && overLeft <= TOLERANCE_MM) continue;
    const p = doc.paragraphs.find((item) => item.index === table.firstParagraph);
    if (!p) continue;
    issues.push(
      paragraphIssue(p, {
        ruleId: "table.width",
        severity: "warning",
        message: `Bảng rộng ${vn(table.widthMm)} mm, vùng chữ chỉ ${vn(textWidth)} mm (trang ${vn(widthMm)} mm, lề trái ${vn(marginsMm.left)} mm, lề phải ${vn(marginsMm.right)} mm); cột bên phải lòi ra ngoài lề, in ra có thể mất cột.`,
        reference: "Phụ lục I, Phần I, Mục I.3, Nghị định 30/2020/NĐ-CP (lề trang)",
        actual: `${vn(table.widthMm)} mm`,
        expected: `${vn(textWidth)} mm`,
        fix: { kind: "fitTable", index: table.firstParagraph, label: "Co bảng vừa vùng chữ (Layout > AutoFit > AutoFit Window)" },
      }),
    );
  }
  return issues;
}
