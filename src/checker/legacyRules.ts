import type { StandardProfile } from "../standards/types";
import { paragraphIssue } from "./common";
import type { CheckDocument, CheckParagraph, Issue } from "./types";

/**
 * Đoạn còn dùng phông cũ (TCVN3 ".VnTime", VNI "VNI-Times"): chữ phải được chuyển mã sang Unicode, đổi phông đơn thuần sẽ hỏng
 * chữ. Các quy tắc khác đọc chữ của đoạn này ra mã, không ra chữ, nên bộ kiểm tra bỏ lỗi khác của đoạn cho tới khi chuyển mã.
 */
export const LEGACY_RULE = "font.legacy";

export const isLegacy = (p: CheckParagraph): boolean => p.resolved.legacyFonts !== undefined && p.resolved.text.trim() !== "";

const clip = (text: string): string => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > 70 ? `${line.slice(0, 70)}…` : line;
};

export function checkLegacyFonts(doc: CheckDocument, profile: StandardProfile): Issue[] {
  return doc.paragraphs.filter(isLegacy).map((p) => {
    const fonts = p.resolved.legacyFonts!.join(", ");
    return paragraphIssue(p, {
      ruleId: LEGACY_RULE,
      severity: "error",
      message: `Đoạn dùng phông cũ ${fonts}: phải chuyển mã sang ${profile.font.encoding}, đổi phông đơn thuần sẽ hỏng chữ. Lỗi khác của đoạn này chỉ kiểm được sau khi chuyển mã.`,
      reference: profile.font.source,
      actual: clip(p.resolved.text),
      expected: clip(p.resolved.unicodeText ?? ""),
      fix: { kind: "legacy", index: p.index, label: "Chuyển mã đoạn sang Unicode, phông Times New Roman" },
    });
  });
}
