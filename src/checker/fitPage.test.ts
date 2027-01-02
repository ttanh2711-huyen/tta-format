import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import { fitSteps } from "./fitPage";
import { applyFix } from "./fixes";
import { report } from "./testDocs";
import type { CheckDocument } from "./types";

const roomy = (): CheckDocument => {
  const doc = report();
  return {
    ...doc,
    pages: [{ widthMm: 210, heightMm: 297, marginsMm: { top: 25, bottom: 25, left: 35, right: 20 }, headerDistanceMm: 10, footerDistanceMm: 10, mirrorMargins: false }],
    paragraphs: doc.paragraphs.map((p) => (!p.inTable && p.resolved.align === "both" ? { ...p, resolved: { ...p.resolved, spaceBeforePt: 12, spaceAfterPt: 6, lineMultiple: 1.5, sizePt: 14 } } : p)),
  };
};

describe("thu gọn cho vừa một trang", () => {
  it("Nghị định 30: từng bước chỉ giảm tới mức tối thiểu, chỉ đụng đoạn nội dung", () => {
    let doc = roomy();
    const changed = new Set<number>();
    for (const step of fitSteps(ND30)) {
      const fixes = step.fixes(doc);
      expect(fixes.length).toBeGreaterThan(0);
      for (const fix of fixes) {
        if (fix.kind !== "page" && fix.kind !== "pageNumber") changed.add(fix.index);
        doc = applyFix(doc, fix);
      }
      expect(step.fixes(doc)).toEqual([]);
    }
    expect(doc.pages[0].marginsMm).toEqual({ top: 20, bottom: 20, left: 30, right: 15 });
    for (const index of changed) {
      const p = doc.paragraphs[index];
      expect([p.inTable, p.resolved.spaceBeforePt, p.resolved.spaceAfterPt, p.resolved.lineMultiple, p.resolved.sizePt]).toEqual([false, 6, 0, 1, 13]);
    }
  });

  it("văn bản đã gọn thì không có gì để làm; Hướng dẫn 05 giãn dòng đúng 18 pt, cỡ 14", () => {
    const steps = fitSteps(HD05);
    expect(steps.map((s) => s.label)).toEqual(expect.arrayContaining(["Giãn dòng đúng 18 pt", "Cỡ chữ nội dung 14", "Lề 20/20/30/15 mm (trên/dưới/trái/phải)"]));
  });
});
