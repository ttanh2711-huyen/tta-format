import { buildCheckDocument } from "../checker/documentModel";
import { readTaskTables } from "../checker/taskRules";
import { BODY_MARKER } from "../ooxml/documentAssembler";
import { parseStyleTable } from "../ooxml/styleResolver";
import { extractDocModel } from "../rules/docModel";
import { agenda, attendanceRows, EMPTY_MEETING, inviteeList, meetingGaps, type Meeting } from "../settings/cuocHop";
import { newTask } from "../settings/nhiemVu";
import { meetingDoc, meetingSubject, minutesSignLines, NOTICE_OUTLINE, whenText, type MeetingDocKind } from "./hopHanh";
import { buildOutlineXml, outlineForNewDocument, type OutlineLine } from "./khungNoiDung";

const MEETING: Meeting = {
  id: "m1",
  ...EMPTY_MEETING,
  ten: "Cuộc họp triển khai kế hoạch A",
  ngay: "2027-01-05",
  gio: "08:00",
  diaDiem: "Phòng họp số 1",
  chuTri: "Ông Nguyễn Văn A, Chi cục trưởng",
  thuKy: "Bà Trần Thị B, chuyên viên",
  thanhPhan: "Phòng X\nPhòng Y | Lê Văn C | Trưởng phòng",
  chuongTrinh: "08:00\tKhai mạc\tÔng A\n8 giờ 15 | Báo cáo\nThảo luận | Các đơn vị\nKết luận",
  ketLuan: "Hoàn thành hồ sơ\nBáo cáo kết quả",
};
const EMPTY: Meeting = { id: "m0", ...EMPTY_MEETING };
const CTX = { party: false, issuer: "Chi cục A" };
const words = (lines: readonly OutlineLine[]): string[] => lines.map((l) => ("table" in l ? "[bảng]" : "heading" in l ? l.heading : "sub" in l ? l.sub : `${l.label ? `${l.label} ` : ""}${l.text}`));
const KINDS: MeetingDocKind[] = ["giay-moi", "chuong-trinh", "bien-ban", "thong-bao"];
const read = (xml: string) => buildCheckDocument(extractDocModel({ documentXml: `<w:document><w:body>${xml}</w:body></w:document>` }), parseStyleTable(""), []);

describe("thông tin cuộc họp", () => {
  it("ngày viết theo Nghị định 30: thêm số 0 trước ngày dưới 10, tháng 1 và 2; viết hoa chữ chỉ thứ", () => {
    expect(whenText(MEETING)).toBe("08 giờ 00 phút, thứ Ba, ngày 05 tháng 01 năm 2027");
    expect(whenText({ ngay: "2027-03-07", gio: "" })).toBe("[… giờ], Chủ nhật, ngày 07 tháng 3 năm 2027");
    expect(whenText(EMPTY)).toBe("[… giờ], [… ngày]");
  });
  it("chương trình: hai ô thì phân biệt thời gian và người thực hiện", () => {
    expect(agenda(MEETING)).toEqual([
      { thoiGian: "08:00", noiDung: "Khai mạc", nguoi: "Ông A" },
      { thoiGian: "8 giờ 15", noiDung: "Báo cáo", nguoi: "" },
      { thoiGian: "", noiDung: "Thảo luận", nguoi: "Các đơn vị" },
      { thoiGian: "", noiDung: "Kết luận", nguoi: "" },
    ]);
  });
  it("danh sách ký tên để trống chỗ chưa biết; danh sách mời dùng cho Hàng loạt", () => {
    expect(attendanceRows(MEETING, 1)).toEqual([["TT", "Cơ quan, đơn vị", "Họ và tên", "Chức vụ", "Ký tên"], ["1", "Phòng X", "", "", ""], ["2", "Phòng Y", "Lê Văn C", "Trưởng phòng", ""], ["3", "", "", "", ""]]);
    expect(inviteeList(MEETING)).toBe("Kính mời\nPhòng X\nLê Văn C, Trưởng phòng, Phòng Y");
  });
  it("nêu thông tin còn thiếu", () => {
    expect(meetingGaps(MEETING)).toEqual([]);
    expect(meetingGaps(EMPTY)).toHaveLength(6);
  });
});

describe("văn bản của cuộc họp", () => {
  it("giấy mời theo câu chữ Mẫu 1.7", () => {
    expect(words(meetingDoc("giay-moi", MEETING, CTX))).toEqual([
      "Chi cục A trân trọng kính mời:",
      "- Phòng X;",
      "- Lê Văn C, Trưởng phòng, Phòng Y.",
      "Tới dự cuộc họp triển khai kế hoạch A",
      "Chủ trì: Ông Nguyễn Văn A, Chi cục trưởng",
      "Thời gian: 08 giờ 00 phút, thứ Ba, ngày 05 tháng 01 năm 2027",
      "Địa điểm: Phòng họp số 1",
      "[… các vấn đề cần lưu ý]./.",
    ]);
    expect(words(meetingDoc("giay-moi", MEETING, CTX, { perInvitee: true }))[0]).toBe("Chi cục A trân trọng kính mời: {{Kính mời}}");
    expect(words(meetingDoc("giay-moi", { ...MEETING, luuY: "Mang theo tài liệu." }, CTX)).pop()).toBe("Mang theo tài liệu./.");
    expect(words(meetingDoc("giay-moi", MEETING, { ...CTX, party: true })).join(" ")).not.toMatch(/trân trọng kính mời|\.\/\./u);
  });
  it("biên bản theo Mẫu 1.9: có câu kết thúc, thư ký ký bên trái", () => {
    const lines = words(meetingDoc("bien-ban", MEETING, CTX));
    expect(lines[0]).toBe("Thời gian bắt đầu: 08 giờ 00 phút, thứ Ba, ngày 05 tháng 01 năm 2027");
    expect(lines).toEqual(expect.arrayContaining(["Thư ký (người ghi biên bản): Bà Trần Thị B, chuyên viên", "1. Khai mạc (Ông A)", "5. Kết luận của người chủ trì", "- Hoàn thành hồ sơ"]));
    expect(lines[lines.length - 1]).toMatch(/^Cuộc họp kết thúc vào .*\.\/\.$/u);
    expect(minutesSignLines(MEETING, false)).toBe("Thư ký | | Trần Thị B\nChủ tọa | | Nguyễn Văn A");
    expect(minutesSignLines(EMPTY, true)).toBe("Người ghi biên bản | | \nChủ trì hội nghị | | ");
  });
  it("thông báo kết luận: bảng phân công lấy từ sổ, đọc ngược lại ra đúng nhiệm vụ", () => {
    const own = [{ ...newTask(), noiDung: "Lập hồ sơ", chuTri: "Phòng X", han: "2027-02-01" }, { ...newTask(), noiDung: "Rà soát", chuTri: "Phòng Y", hanGhi: "Quý I/2027", sanPham: "Báo cáo" }];
    const xml = buildOutlineXml({ lines: meetingDoc("thong-bao", MEETING, CTX, { tasks: own }) }, { stylePrefix: "ND30_" });
    expect(readTaskTables(read(xml))).toEqual([
      { noiDung: "Lập hồ sơ", chuTri: "Phòng X", phoiHop: "", thoiHan: "01/02/2027", sanPham: "" },
      { noiDung: "Rà soát", chuTri: "Phòng Y", phoiHop: "", thoiHan: "Quý I/2027", sanPham: "Báo cáo" },
    ]);
    expect(words(meetingDoc("thong-bao", MEETING, CTX))[0]).toContain(", ông Nguyễn Văn A, Chi cục trưởng đã chủ trì");
    expect(meetingSubject("thong-bao", MEETING)).toBe("Kết luận tại cuộc họp triển khai kế hoạch A");
    expect(readTaskTables(read(buildOutlineXml(NOTICE_OUTLINE, { stylePrefix: "ND30_" })))).toEqual([]);
  });
  it.each(KINDS)("%s: đúng một chỗ con trỏ, chuẩn Đảng không có ./., thiếu thông tin thì ghi […]", (kind) => {
    for (const meeting of [MEETING, EMPTY]) {
      for (const party of [false, true]) {
        const xml = outlineForNewDocument({ lines: meetingDoc(kind, meeting, { ...CTX, party }) }, party ? "HD05_" : "ND30_", {});
        expect(xml.split(BODY_MARKER)).toHaveLength(2);
        // Dòng cuối không rời khối ký.
        expect(xml.slice(xml.lastIndexOf("<w:p>"))).toContain("<w:keepNext/>");
        if (party) expect(xml).not.toContain("./.");
        expect(xml).not.toMatch(/undefined|NaN/u);
      }
    }
    expect(words(meetingDoc(kind, EMPTY, CTX)).join(" ")).toContain("[…");
  });
});
