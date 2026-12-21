import { BODY_MARKER } from "../ooxml/documentAssembler";
import { paragraphIssue } from "./common";
import type { CheckDocument, Issue } from "./types";

/**
 * Chữ ký không rơi một mình sang trang sau. Khối chữ ký (bảng có "Nơi nhận:" và chức vụ, họ tên người ký) đứng riêng
 * đầu một trang khi đoạn cuối của nội dung còn nằm ở trang trước. Cách giữ chữ ký đi cùng nội dung là đặt "Keep with
 * next" cho đoạn cuối của nội dung (Paragraph > Line and Page Breaks) để Word kéo đoạn đó sang trang sau cùng chữ ký.
 * (Cách còn lại, bỏ "Allow row to break across pages" ở hàng chữ ký, add-in đã đặt sẵn khi dựng khối cuối.)
 *
 * Đây không phải quy định của chuẩn mà là thực hành trình bày, nên chỉ là cảnh báo. Sửa tự động ghi lại đoạn bằng OOXML.
 */
export function checkSignatureKeepWithBody(doc: CheckDocument): Issue[] {
  const footer = doc.paragraphs.find((p) => p.inTable && p.table !== undefined && /^nơi nhận\s*:$/i.test(p.resolved.text.trim()));
  if (!footer?.table) return [];
  const first = Math.min(...doc.paragraphs.filter((p) => p.table?.index === footer.table?.index).map((p) => p.index));
  const last = [...doc.paragraphs].reverse().find((p) => p.index < first && !p.inTable && p.resolved.text.trim() !== "");
  // Chữ đánh dấu chỗ nội dung (văn bản vừa tạo, chưa gõ nội dung) thì chưa có đoạn cuối để giữ.
  if (!last || last.resolved.keepNext === true || last.resolved.text.includes(BODY_MARKER)) return [];
  return [
    paragraphIssue(last, {
      ruleId: "footer.keepWithBody",
      severity: "warning",
      message: 'Đoạn cuối của nội dung chưa đặt "Keep with next" nên khối chữ ký có thể rơi một mình sang trang sau. Đặt "Keep with next" (Paragraph > Line and Page Breaks) để đoạn này đi cùng chữ ký.',
      reference: "Thực hành trình bày (không phải quy định của chuẩn): chữ ký không đứng một mình trên trang",
      fix: { kind: "keepNext", index: last.index, label: 'Giữ đoạn cuối cùng trang với chữ ký (Keep with next)' },
    }),
  ];
}
