import type { StandardProfile } from "../standards/types";
import { bodyRange } from "./cleanup";
import { isLegacy } from "./legacyRules";
import type { CheckDocument, CheckParagraph, Fix } from "./types";

/**
 * Các bước thu gọn văn bản tràn sang trang thứ hai, từ ít thay đổi đến nhiều thay đổi, không bước nào xuống dưới mức tối
 * thiểu của chuẩn: giãn đoạn, giãn dòng, lề trang, cỡ chữ nội dung. Chỉ giảm, không tăng giá trị nào.
 */
export interface FitStep {
  id: "spacing" | "line" | "margins" | "size";
  label: string;
  fixes: (doc: CheckDocument) => Fix[];
}

const SIDES = ["top", "bottom", "left", "right"] as const;

/** Đoạn nội dung: trong thân, ngoài bảng, không canh giữa hay canh phải. */
function bodyParagraphs(doc: CheckDocument, profile: StandardProfile): CheckParagraph[] {
  const { start, end } = bodyRange(doc, profile);
  return doc.paragraphs.filter((p) => p.index >= start && p.index < end && !p.inTable && p.resolved.text.trim() !== "" && !isLegacy(p) && p.resolved.align !== "center" && p.resolved.align !== "right");
}

export function fitSteps(profile: StandardProfile): FitStep[] {
  const { content } = profile;
  const spacing = content.paragraphSpacingMinPt;
  const line = content.lineSpacing;
  const size = profile.elements.noiDung.sizePt.min;
  const lineLabel = line.kind === "exactly" ? `Giãn dòng đúng ${line.minPt} pt` : "Giãn dòng đơn";
  return [
    {
      id: "spacing",
      label: `Khoảng cách đoạn ${spacing} pt trước, 0 pt sau`,
      fixes: (doc) =>
        bodyParagraphs(doc, profile)
          .filter((p) => (p.resolved.spaceBeforePt ?? 0) > spacing || (p.resolved.spaceAfterPt ?? 0) > 0)
          .map((p): Fix => ({ kind: "paragraph", index: p.index, spaceBeforePt: spacing, spaceAfterPt: 0, label: "Thu khoảng cách đoạn" })),
    },
    {
      id: "line",
      label: lineLabel,
      fixes: (doc) =>
        bodyParagraphs(doc, profile).flatMap((p): Fix[] => {
          const r = p.resolved;
          if (line.kind === "exactly") return r.lineExactPt !== undefined && r.lineExactPt <= line.minPt ? [] : [{ kind: "exact", index: p.index, pt: line.minPt, label: lineLabel }];
          return (r.lineMultiple ?? 1) > line.min ? [{ kind: "paragraph", index: p.index, lineMultiple: line.min, label: lineLabel }] : [];
        }),
    },
    {
      id: "margins",
      label: `Lề ${SIDES.map((side) => profile.page.marginsMm[side].min).join("/")} mm (trên/dưới/trái/phải)`,
      fixes: (doc) =>
        doc.pages.flatMap((page, i): Fix[] => {
          // Trang ngang xoay lề nên không tự chỉnh.
          if (page.widthMm > page.heightMm) return [];
          const smaller = SIDES.filter((side) => page.marginsMm[side] > profile.page.marginsMm[side].min + 0.5);
          return smaller.length === 0 ? [] : [{ kind: "page", section: i + 1, marginsMm: Object.fromEntries(smaller.map((side) => [side, profile.page.marginsMm[side].min])), label: "Thu lề trang" }];
        }),
    },
    {
      id: "size",
      label: `Cỡ chữ nội dung ${size}`,
      fixes: (doc) =>
        bodyParagraphs(doc, profile)
          .filter((p) => (p.resolved.sizePt ?? size) > size)
          .map((p): Fix => ({ kind: "font", index: p.index, sizePt: size, label: `Cỡ chữ ${size}` })),
    },
  ];
}
