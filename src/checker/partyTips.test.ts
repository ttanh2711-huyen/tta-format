import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import { checkPartyHeaderFooter } from "../standards/hd05/checks";
import { checkAbbreviations } from "./abbreviationRules";
import { checkCitationSymbols, checkFirstCitations, checkRepeatedCitations } from "./citationRules";
import { applyFix } from "./fixes";
import type { CheckDocument, CheckParagraph, Issue } from "./types";
import { checkUrgencyMarks } from "./urgencyRules";

const body = (...texts: string[]): CheckDocument => ({ pages: [], paragraphs: texts.map((text, index): CheckParagraph => ({ index, inTable: false, resolved: { kind: "paragraph", text, align: "both" } })) });

/** Khối đầu và khối cuối: [chữ, hàng, cột]; cỡ chữ, kiểu chữ không xét ở đây. */
function table(rows: Array<[string, number, number]>): CheckDocument {
  return { pages: [], paragraphs: rows.map(([text, row, col], index): CheckParagraph => ({ index, inTable: true, table: { index: row > 8 ? 1 : 0, row, col }, resolved: { kind: "paragraph", text, bold: true, sizePt: 14 } })) };
}
const NEW = new Set(["header.coQuanCapTren", "header.so.agency", "header.place", "footer.quyenHan.thayMat", "footer.chucVu.agency"]);
const party = (d: CheckDocument): Issue[] => checkPartyHeaderFooter(d, HD05).filter((i) => NEW.has(i.ruleId));
const fixAll = (d: CheckDocument, issues: Issue[]): string[] => issues.reduce((acc, i) => (i.fix ? applyFix(acc, i.fix) : acc), d).paragraphs.map((p) => p.resolved.text);

describe("mẹo văn bản Đảng, đối chiếu Hướng dẫn 05-HD/VPTW", () => {
  const sample = (over: Record<string, string> = {}): CheckDocument =>
    table(
      ([
        ["ĐẢNG BỘ THÀNH PHỐ CẦN THƠ", 0, 0],
        ["ĐẢNG UỶ XÃ TRƯỜNG XUÂN", 0, 0],
        ["*", 0, 0],
        ["ĐẢNG CỘNG SẢN VIỆT NAM", 0, 1],
        ["Số 05-BC/ĐU", 1, 0],
        ["Trường Xuân, ngày 05 tháng 3 năm 2027", 1, 1],
        ["Nơi nhận:", 9, 0],
        ["- Lưu Văn phòng Đảng uỷ.", 9, 0],
        ["T/M BAN THƯỜNG VỤ", 9, 1],
        ["PHÓ BÍ THƯ", 9, 1],
        ["Nguyễn Văn A", 9, 1],
      ] as Array<[string, number, number]>).map(([text, row, col]) => [over[text] ?? text, row, col]),
    );

  it("văn bản đúng không bị nhắc", () => expect(party(sample())).toEqual([]));

  it("sai cả năm chỗ: báo đủ, sửa được bốn chỗ chắc chắn", () => {
    const d = sample({ "ĐẢNG BỘ THÀNH PHỐ CẦN THƠ": "THÀNH UỶ CẦN THƠ", "Số 05-BC/ĐU": "Số: 5-BC/ĐUX", "Trường Xuân, ngày 05 tháng 3 năm 2027": "Xã Trường Xuân, ngày 05 tháng 3 năm 2027", "PHÓ BÍ THƯ": "PHÓ BÍ THƯ ĐẢNG UỶ XÃ" });
    const issues = party(d);
    expect(issues.map((i) => i.ruleId).sort()).toEqual(["footer.chucVu.agency", "header.coQuanCapTren", "header.place", "header.so.agency"]);
    expect(fixAll(d, issues)).toEqual(sample().paragraphs.map((p) => p.resolved.text));
  });

  it("phó bí thư ký K/T BÍ THƯ là lỗi, không tự chọn tên tập thể", () => {
    const [issue] = party(sample({ "T/M BAN THƯỜNG VỤ": "K/T BÍ THƯ" }));
    expect(issue).toMatchObject({ ruleId: "footer.quyenHan.thayMat", severity: "error" });
    expect(issue.fix).toBeUndefined();
  });
});

describe("viện dẫn trong văn bản Đảng (I.6.1.4)", () => {
  const FULL = "Thực hiện Quy định số 399-QĐ/TW, ngày 09/01/2026 của Ban Bí thư về thể loại văn bản, chi bộ triển khai.";
  it("lần đầu ghi đủ (có dấu phẩy trước ngày) thì không nhắc; ghi tắt thì nhắc", () => {
    expect(checkFirstCitations(body(FULL), HD05)).toEqual([]);
    const [issue] = checkFirstCitations(body("Thực hiện Quy định số 399-QĐ/TW, chi bộ triển khai."), HD05);
    expect(issue).toMatchObject({ ruleId: "cite.first.short", reference: "HD 05, Phần II, Mục I.6.1.4", expected: "Quy định số 399-QĐ/TW, ngày … tháng … năm … của … về …" });
  });
  it("lần sau ghi lại đủ: nhắc và cắt được", () => {
    const d = body(FULL, "Theo Quy định số 399-QĐ/TW, ngày 09/01/2026 của Ban Bí thư về thể loại văn bản, có 27 thể loại.");
    const [issue] = checkRepeatedCitations(d, HD05);
    expect(applyFix(d, issue.fix!).paragraphs[1].resolved.text).toBe("Theo Quy định số 399-QĐ/TW, có 27 thể loại.");
  });
  it("thiếu ký hiệu", () => {
    expect(checkCitationSymbols(body("Thực hiện Nghị quyết số 18 của Trung ương."), HD05)).toHaveLength(1);
    expect(checkCitationSymbols(body("Thực hiện Nghị quyết số 18-NQ/TW và Nghị định số 30/2020/NĐ-CP, báo cáo 6 tháng."), HD05)).toEqual([]);
    expect(checkCitationSymbols(body("Thực hiện Nghị quyết số 18."), ND30)).toEqual([]);
  });
});

describe("chữ viết tắt lần đầu (I.6.1.3)", () => {
  const words = (...texts: string[]): Array<string | undefined> => checkAbbreviations(body(...texts), HD05).map((i) => i.actual);
  it("dùng trước khi giải thích thì nhắc một lần, giải thích rồi thì thôi", () => {
    expect(words("Ban Thường vụ (BTV) họp. BTV thống nhất.", "BTV giao UBKT theo dõi.", "UBKT báo cáo.")).toEqual(["UBKT"]);
    expect(words("Phòng, chống thiên tai (sau đây viết tắt là PCTT) là nhiệm vụ thường xuyên. PCTT cần chủ động.")).toEqual([]);
  });
  it("không nhắc số hiệu, số La Mã, tên quốc tế, dòng viết hoa, chuẩn Chính quyền", () => {
    expect(words("Theo Quy định số 05-QĐ/TW, khoá XIV, tiêu chuẩn ISO, TP Cần Thơ.", "KẾT QUẢ CỦA BTV", "Đồng chí NGUYỄN VĂN AN phát biểu.")).toEqual([]);
    expect(checkAbbreviations(body("BTV họp."), ND30)).toEqual([]);
  });
});

describe("vị trí dấu khẩn, dự thảo, tài liệu hội nghị (Mục II.3, II.4)", () => {
  const position = (d: CheckDocument): string[] => [...checkUrgencyMarks(d, HD05), ...checkPartyHeaderFooter(d, HD05)].map((i) => i.ruleId).filter((id) => id.endsWith(".position"));
  it("dấu khẩn: dưới số và ký hiệu; công văn dưới trích yếu", () => {
    expect(position(table([["Số 05-BC/ĐU", 1, 0], ["KHẨN", 2, 0]]))).toEqual([]);
    expect(position(table([["KHẨN", 0, 0], ["Số 05-BC/ĐU", 1, 0]]))).toEqual(["urgency.position"]);
    expect(position(table([["Số 05-CV/ĐU", 1, 0], ["KHẨN", 1, 0], ["về việc cử cán bộ", 2, 0]]))).toEqual(["urgency.position"]);
    expect(position(table([["Số 05-CV/ĐU", 1, 0], ["về việc cử cán bộ", 2, 0], ["HOẢ TỐC", 3, 0]]))).toEqual([]);
  });
  it("dự thảo dưới số; tài liệu hội nghị ở trên, in hoa đậm cỡ 12", () => {
    expect(position(table([["Dự thảo lần 2", 0, 0], ["Số 05-BC/ĐU", 1, 0]]))).toEqual(["extras.draft.position"]);
    expect(position(table([["Số 05-BC/ĐU", 1, 0], ["TÀI LIỆU HỘI NGHỊ", 1, 1]]))).toEqual(["extras.circulation.position"]);
    const d = table([["TÀI LIỆU HỘI NGHỊ", 0, 1]]);
    const [issue] = checkPartyHeaderFooter(d, HD05).filter((i) => i.ruleId === "extras.circulation.format");
    expect(applyFix(d, issue.fix!).paragraphs[0].resolved.sizePt).toBe(12);
  });
});
