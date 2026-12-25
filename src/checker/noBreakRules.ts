import type { StandardProfile } from "../standards/types";
import { isLuuLine } from "../ooxml/noBreak";
import { paragraphIssue } from "./common";
import type { CheckDocument, Issue } from "./types";

/**
 * Số hiệu văn bản ("30/2020/NĐ-CP", "12/QĐ-UBND", "05-HD/VPTW") phải liền một khối: Word cho ngắt dòng sau dấu gạch nối
 * thường nên "NĐ-" có thể ở cuối dòng và "CP" ở đầu dòng sau. Cách giữ liền là gạch nối không ngắt (Nonbreaking Hyphen,
 * Ctrl+Shift+-, "^~" trong Tìm và Thay thế).
 *
 * Chuẩn chỉ yêu cầu ký hiệu viết liền, không cách chữ (Nghị định 30, Phụ lục I, II.3.c); việc dùng gạch nối không ngắt là cách
 * thực hiện nên đây là cảnh báo, không phải lỗi thể thức. Quét mọi đoạn, kể cả khối đầu, căn cứ và thân văn bản.
 *
 * Sửa tự động chỉ áp cho đoạn ngoài bảng: ghi lại đoạn bằng OOXML trong ô bảng chưa được kiểm chứng. Đoạn trong bảng chỉ
 * được báo, kèm hướng dẫn sửa tay.
 */
export function checkNoBreakSoHieu(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const issues: Issue[] = [];
  for (const p of doc.paragraphs) {
    const tokens = p.resolved.breakableSoHieu;
    if (!tokens || tokens.length === 0) continue;
    const list = tokens.map((token) => `"${token}"`).join(", ");
    const luu = isLuuLine(p.resolved.text);
    const what = luu ? "Ký hiệu đơn vị, người soạn thảo" : "Số hiệu";
    const reference = (luu ? profile.elements.noiNhanDanhSach : profile.elements.so)?.source ?? profile.legalBasis;
    issues.push(
      paragraphIssue(p, {
        ruleId: "text.sohieu.nobreak",
        severity: "warning",
        message: p.inTable
          ? `${what} ${list} dùng dấu gạch nối thường nên Word có thể ngắt dòng ở giữa. Bôi đen dấu "-" rồi bấm Ctrl+Shift+- để thay bằng gạch nối không ngắt.`
          : `${what} ${list} dùng dấu gạch nối thường nên Word có thể ngắt dòng ở giữa; đổi sang gạch nối không ngắt để cả cụm liền một khối.`,
        reference,
        actual: tokens[0],
        expected: tokens[0].split("-").join("\u2011"),
        fix: p.inTable ? undefined : { kind: "noBreak", index: p.index, label: "Giữ ký hiệu liền một khối (gạch nối không ngắt)" },
      }),
    );
  }
  return issues;
}
