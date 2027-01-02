import { tocBodyXml } from "../ooxml/tocField";
import { findHeadings } from "./toc";
import type { CheckDocument } from "./types";

const doc = (...lines: Array<[string, boolean?]>): CheckDocument => ({ pages: [], paragraphs: lines.map(([text, bold], index) => ({ index, inTable: false, resolved: { kind: "paragraph", text, bold } })) });

describe("mục lục", () => {
  it("cấp theo loại đề mục có trong văn bản", () => {
    const report = doc(["I. KẾT QUẢ THỰC HIỆN", true], ["1. Công tác kiểm tra", true], ["1. Đơn vị đã kiểm tra các tuyến đê theo kế hoạch."], ["II. NHIỆM VỤ", true]);
    expect(findHeadings(report).map((h) => [h.index, h.level])).toEqual([[0, 1], [1, 2], [3, 1]]);
    const rules = doc(["Chương I"], ["QUY ĐỊNH CHUNG", true], ["Điều 1. Phạm vi điều chỉnh", true], ["Điều 2. Đối tượng áp dụng", true], ["Phụ lục I"]);
    expect(findHeadings(rules).map((h) => [h.text, h.level])).toEqual([["Chương I", 1], ["Điều 1. Phạm vi điều chỉnh", 2], ["Điều 2. Đối tượng áp dụng", 2], ["Phụ lục I", 1]]);
  });

  it("trường TOC lấy cả Outline level, kèm sẵn các dòng", () => {
    const xml = tocBodyXml([{ index: 0, level: 1, text: "I. A & B" }, { index: 1, level: 2, text: "1. C" }]);
    expect(xml).toContain('TOC \\o "1-3" \\h \\z \\u');
    expect(xml).toContain("I. A &amp; B");
    // Dòng mục lục mang kiểu toc, dò lại không tính là đề mục.
    expect(xml).toContain('<w:pStyle w:val="TOC2"/>');
    expect((xml.match(/fldCharType="(begin|separate|end)"/g) ?? []).length).toBe(3);
  });
});
