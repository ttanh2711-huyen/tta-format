import { isBlack } from "../rules/docModel";
import type { StandardProfile } from "../standards/types";
import { paragraphIssue } from "./common";
import type { CheckDocument, Issue } from "./types";

/**
 * Màu chữ: cả hai chuẩn đều quy định chữ màu đen (Nghị định 30, Phụ lục I, Phần I, Mục I.4; Hướng dẫn 05, mục IV.1). Xét màu đặt
 * trực tiếp trên chữ và màu của style đoạn, kể cả chữ trong bảng. Dấu chỉ mức độ khẩn, mật là con dấu mực đỏ nên bỏ qua.
 * Giới hạn: màu lấy từ style ký tự (ví dụ siêu liên kết xanh của Word) không đọc được.
 */
const STAMP = /^(?:HỎA TỐC|HOẢ TỐC|THƯỢNG KHẨN|KHẨN|HỎA TỐC HẸN GIỜ|HOẢ TỐC HẸN GIỜ|MẬT|TỐI MẬT|TUYỆT MẬT)(?:\s|$)/u;

const NAMES: Readonly<Record<string, string>> = { FF0000: "đỏ", C00000: "đỏ sẫm", "0000FF": "xanh dương", "0070C0": "xanh dương", "00B050": "xanh lá", FFFF00: "vàng", FFFFFF: "trắng", "7030A0": "tím" };
const nameOf = (color: string): string => (NAMES[color] ? `màu ${NAMES[color]}` : `màu #${color}`);

export function checkTextColor(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const issues: Issue[] = [];
  for (const p of doc.paragraphs) {
    const { text, color, textColors } = p.resolved;
    if (text.trim() === "" || STAMP.test(text.trim())) continue;
    const colors = [...new Set([...(color !== undefined && !isBlack(color) ? [color] : []), ...(textColors ?? [])])];
    if (colors.length === 0) continue;
    issues.push(
      paragraphIssue(p, {
        ruleId: "font.color",
        severity: "error",
        message: `Đoạn có chữ ${colors.map(nameOf).join(", ")}; chuẩn ${profile.name} yêu cầu chữ màu đen.`,
        reference: profile.font.source,
        actual: colors.map((c) => `#${c}`).join(", "),
        expected: "màu đen",
        fix: { kind: "font", index: p.index, color: profile.font.color, label: "Đổi chữ thành màu đen" },
      }),
    );
  }
  return issues;
}
