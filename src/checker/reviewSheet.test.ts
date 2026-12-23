import AdmZip from "adm-zip";
import { buildTableDocx } from "./exportDocx";
import { emptySheet, fillFromCheck, SHEET_ITEMS, sheetRows, sheetSummary, subjectiveWords } from "./reviewSheet";
import type { CheckDocument, Issue } from "./types";

const doc = (...texts: string[]): CheckDocument => ({ pages: [], paragraphs: texts.map((text, index) => ({ index, inTable: false, resolved: { kind: "paragraph", text } })) });
const issue = (ruleId: string, over: Partial<Issue> = {}): Issue => ({ ruleId, severity: "error", message: `Lỗi ${ruleId}.`, reference: "", location: { kind: "paragraph", index: 0, excerpt: "" }, ...over });

describe("phiếu kiểm trước khi trình", () => {
  it("đủ 11 mục, ban đầu chưa xem mục nào", () => {
    expect(SHEET_ITEMS).toHaveLength(11);
    expect(sheetSummary(emptySheet())).toEqual({ open: 11, failed: 0 });
  });

  it("văn bản sạch: chỉ mục 8 và 11 tự đạt; căn cứ, thẩm quyền, người ký, số liệu không bao giờ tự kết luận", () => {
    const sheet = fillFromCheck(emptySheet(), [], doc("Nội dung."));
    expect(sheet.map((item) => item.result)).toEqual(["", "", "", "", "", "", "", "dat", "", "", "dat"]);
  });

  it("còn lỗi: ghi rõ thiếu gì, còn bao nhiêu chỗ; giữ kết quả người dùng đã chọn ở mục khác", () => {
    const start = emptySheet();
    start[0] = { result: "dat", note: "đã đối chiếu" };
    const sheet = fillFromCheck(start, [issue("missing.so"), issue("text.placeholder", { actual: "[…]" }), issue("text.placeholder", { actual: "[TẠO]" }), issue("text.spaces", { severity: "warning" })], doc("Kết quả rất tốt, hết sức kịp thời, rất nhanh."));
    expect(sheet[0]).toEqual({ result: "dat", note: "đã đối chiếu" });
    expect(sheet[4]).toEqual({ result: "chua", note: "Lỗi missing.so." });
    expect(sheet[7].note).toBe("Còn 2 chỗ: […], [TẠO]");
    expect(sheet[8]).toEqual({ result: "", note: 'Cần xem lại: "rất" 2 lần, "hết sức" 1 lần' });
    expect(sheet[10]).toEqual({ result: "chua", note: "Còn 3 lỗi, 1 cảnh báo" });
    expect(sheetSummary(sheet)).toEqual({ open: 7, failed: 3 });
  });

  it("mục 1, 4, 6 chỉ ghi khi thấy chỗ chưa đạt, không đè kết quả người trình đã chọn", () => {
    const issues = ["a", "b", "c", "d"].map((key) => issue(`number.${key}`, { severity: "warning" })).concat(issue("basis.library.replaced"), issue("table.tasks.blank"));
    const start = emptySheet();
    start[5] = { result: "dat", note: "đã xem" };
    const sheet = fillFromCheck(start, issues, doc("Nội dung."));
    expect(sheet[0]).toEqual({ result: "chua", note: "Lỗi basis.library.replaced." });
    expect(sheet[3]).toEqual({ result: "chua", note: "Lỗi number.a. Lỗi number.b. Lỗi number.c. Còn 1 chỗ khác, xem ở mục Kiểm lỗi." });
    expect(sheet[5]).toEqual({ result: "dat", note: "đã xem" });
  });

  it("chỉ tính từ đứng riêng", () => {
    expect(subjectiveWords(doc("Trình bày rấtt, xuất sắcx"))).toEqual([]);
    expect(subjectiveWords(doc("Hoàn thành Xuất sắc."))).toEqual([{ word: "xuất sắc", count: 1 }]);
  });

  it("bảng Word khổ dọc, có dòng tên văn bản trên bảng", () => {
    const rows = sheetRows(emptySheet());
    expect(rows).toHaveLength(12);
    const xml = new AdmZip(Buffer.from(buildTableDocx("PHIẾU KIỂM", rows, { landscape: false, intro: ["Văn bản: Tờ trình A"] }))).readAsText("word/document.xml");
    expect(xml).toContain("Văn bản: Tờ trình A");
    expect(xml).not.toContain("landscape");
  });
});
