import { paragraphIssue } from "./common";
import { lastBodyParagraph } from "./punctuationRules";
import type { CheckDocument, Issue } from "./types";

/**
 * Chữ ký không rơi một mình sang trang sau. Khối chữ ký (bảng có "Nơi nhận:" và chức vụ, họ tên người ký) đứng riêng
 * đầu một trang khi đoạn cuối của nội dung còn nằm ở trang trước. Cách giữ chữ ký đi cùng nội dung là đặt "Keep with
 * next" cho đoạn cuối của nội dung (Paragraph > Line and Page Breaks) để Word kéo đoạn đó sang trang sau cùng chữ ký.
 * (Cách còn lại, bỏ "Allow row to break across pages" ở hàng chữ ký, add-in đã đặt sẵn khi dựng khối cuối.)
 *
 * Nghị định 30 không quy định việc này (đã đối chiếu bản gốc); đây là thực hành trình bày, nên chỉ là cảnh báo. Sửa tự động ghi lại đoạn bằng OOXML.
 */
export function checkSignatureKeepWithBody(doc: CheckDocument): Issue[] {
  const last = lastBodyParagraph(doc);
  if (!last || last.resolved.keepNext === true) return [];
  return [
    paragraphIssue(last, {
      ruleId: "footer.keepWithBody",
      severity: "warning",
      message: 'Đoạn cuối của nội dung chưa đặt "Keep with next" nên khối chữ ký có thể rơi một mình sang trang sau. Đặt "Keep with next" (Paragraph > Line and Page Breaks) để đoạn này đi cùng chữ ký.',
      reference: "Thực hành trình bày (Nghị định 30 không quy định)",
      fix: { kind: "keepNext", index: last.index, label: 'Giữ đoạn cuối cùng trang với chữ ký (Keep with next)' },
    }),
  ];
}
