import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import type { StandardProfile } from "../standards/types";
import { runChecks } from "./engine";
import { applyFix } from "./fixes";
import { allRules } from "./ruleSets";
import { change, letter, p, partyReport, PROSE, report, type Look } from "./testDocs";
import type { CheckDocument, Issue } from "./types";

/**
 * Bộ thử "cố ý làm sai": lấy văn bản đúng do add-in dựng, làm sai từng chỗ như người dùng hay gặp, và đòi bộ kiểm tra phải báo đúng
 * quy tắc. Có nút Sửa thì bấm Sửa xong lỗi phải hết. Thêm một thành phần thể thức mới thì thêm các cách làm sai của nó vào đây.
 */

const check = (doc: CheckDocument, profile: StandardProfile): Issue[] => runChecks(doc, profile, allRules(profile));
const key = (issue: Issue): string => `${issue.ruleId}@${issue.location.kind === "paragraph" ? issue.location.index : "trang"}`;

const RED = { bold: true }, PLAIN = { bold: false }, ITALIC = { italic: true }, BIG = { sizePt: 18 }, SMALL = { sizePt: 9 }, LEFT = { align: "left" as const }, ARIAL = { fontName: "Arial" };
type Case = [what: string, find: RegExp, patch: Look | ((text: string) => string), ruleId: string];
const lower = (text: string): string => text.toLowerCase();
const to = (text: string) => (): string => text;

const HEADER_CASES: Case[] = [
  ["quốc hiệu nghiêng", /^CỘNG HÒA/, ITALIC, "header.quocHieu.format"],
  ["quốc hiệu sai phông", /^CỘNG HÒA/, ARIAL, "header.quocHieu.format"],
  ["quốc hiệu canh trái", /^CỘNG HÒA/, LEFT, "header.quocHieu.center"],
  ["quốc hiệu không đậm", /^CỘNG HÒA/, PLAIN, "header.quocHieu.bold"],
  ["tiêu ngữ nghiêng", /^Độc lập/, ITALIC, "header.tieuNgu.format"],
  ["tiêu ngữ canh trái", /^Độc lập/, LEFT, "header.tieuNgu.center"],
  ["cơ quan chủ quản cỡ lớn", /^CƠ QUAN CHỦ QUẢN/, BIG, "header.coQuanChuQuan.format"],
  ["cơ quan chủ quản chữ thường", /^CƠ QUAN CHỦ QUẢN/, lower, "header.coQuanChuQuan.upper"],
  ["cơ quan ban hành không đậm", /^CHI CỤC A/, PLAIN, "header.coQuanBanHanh.format"],
  ["cơ quan ban hành cỡ lớn", /^CHI CỤC A/, BIG, "header.coQuanBanHanh.format"],
  ["cơ quan ban hành canh trái", /^CHI CỤC A/, LEFT, "header.coQuan.center"],
  ["cơ quan ban hành chữ thường", /^CHI CỤC A/, to("Chi cục A"), "header.coQuanBanHanh.upper"],
  ["số ký hiệu đậm", /^Số:/, RED, "header.so.look"],
  ["số ký hiệu cỡ lớn", /^Số:/, BIG, "header.so.look"],
  ["số ký hiệu nghiêng", /^Số:/, ITALIC, "header.so.look"],
  ["số ký hiệu canh trái", /^Số:/, LEFT, "header.so.center"],
  ["ngày tháng không nghiêng", /, ngày 05/, { italic: false }, "header.date.look"],
  ["ngày tháng cỡ nhỏ", /, ngày 05/, SMALL, "header.date.look"],
  ["ngày tháng đậm", /, ngày 05/, RED, "header.date.look"],
  ["ngày tháng canh trái", /, ngày 05/, LEFT, "header.date.center"],
  ["nơi nhận đậm", /^- Lưu/, RED, "footer.noiNhan.look"],
  ["nơi nhận sai phông", /^- Lưu/, ARIAL, "footer.noiNhan.look"],
  ["nơi lưu thiếu VT", /^- Lưu/, to("- Lưu: QLĐĐ."), "footer.noiNhan.luu"],
  ["nơi lưu thiếu hai chấm", /^- Lưu/, to("- Lưu VT."), "footer.noiNhan.luu"],
  ["không có dòng lưu", /^- Lưu/, to("- Ông Nguyễn Văn B."), "footer.noiNhan.luu"],
  ["K/T thay cho KT.", /^KT\. /, to("K/T CHI CỤC TRƯỞNG"), "footer.quyenHan.format"],
  ["KT. thiếu chức vụ người ký", /^PHÓ CHI CỤC TRƯỞNG/, to(""), "footer.chucVu.missing"],
  ["chức vụ canh trái", /^PHÓ CHI CỤC TRƯỞNG/, LEFT, "footer.kyTen.center"],
  ["chức vụ nghiêng", /^PHÓ CHI CỤC TRƯỞNG/, ITALIC, "footer.chucVu.look"],
  ["họ tên cỡ nhỏ", /^Nguyễn Văn A/, SMALL, "footer.hoTen.look"],
  ["họ tên canh trái", /^Nguyễn Văn A/, LEFT, "footer.kyTen.center"],
  ["họ tên sai phông", /^Nguyễn Văn A/, ARIAL, "footer.hoTen.look"],
];

const LETTER_CASES: Case[] = [
  ["V/v đậm", /^V\/v/, RED, "header.vv.format"],
  ["V/v cỡ lớn", /^V\/v/, { sizePt: 14 }, "header.vv.format"],
  ["V/v nghiêng", /^V\/v/, ITALIC, "header.vv.format"],
  ["V/v canh trái", /^V\/v/, LEFT, "header.vv.center"],
  ["Về việc thay cho V/v", /^V\/v/, to("Về việc họp giao ban"), "header.vv.prefix"],
  ["Kính gửi đậm", /^Kính gửi/, RED, "header.kinhGui.format"],
  ["Kính gửi nghiêng", /^Kính gửi/, ITALIC, "header.kinhGui.format"],
  ["Kính gửi cỡ lớn", /^Kính gửi/, BIG, "header.kinhGui.format"],
  ["Kính gửi thiếu hai chấm", /^Kính gửi/, to("Kính gửi"), "header.kinhGui.colon"],
  ["nơi nhận của Kính gửi đậm", /^Các phòng/, RED, "header.kinhGui.format"],
  ["ký hiệu công văn có CV", /^Số:/, to("Số: 05/CV-CCA"), "header.so.type"],
  ["ký hiệu chữ thường", /^Số:/, to("Số: 05/cca-vp"), "header.so.upper"],
  ["thiếu Như trên", /^- Như trên/, to("- Sở A;"), "footer.noiNhan.nhuTren"],
];

const REPORT_CASES: Case[] = [
  ["tên loại không đậm", /^BÁO CÁO/, PLAIN, "title.tenLoai.format"],
  ["tên loại cỡ lớn", /^BÁO CÁO/, BIG, "title.tenLoai.format"],
  ["tên loại canh trái", /^BÁO CÁO/, LEFT, "title.tenLoai.center"],
  ["tên loại chữ thường", /^BÁO CÁO/, to("Báo cáo"), "title.tenLoai.upper"],
  ["trích yếu không đậm", /^Kết quả công tác/, PLAIN, "title.trichYeu.format"],
  ["trích yếu nghiêng", /^Kết quả công tác/, ITALIC, "title.trichYeu.format"],
  ["trích yếu cỡ lớn", /^Kết quả công tác/, BIG, "title.trichYeu.format"],
  ["trích yếu canh trái", /^Kết quả công tác/, LEFT, "title.trichYeu.center"],
  ["trích yếu canh giữa nhưng còn thụt dòng đầu", /^Kết quả công tác/, { firstLineIndentMm: 12.7 }, "title.trichYeu.center"],
  ["tên loại canh giữa nhưng còn thụt dòng đầu", /^BÁO CÁO/, { firstLineIndentMm: 12.7 }, "title.tenLoai.center"],
  ["nơi nhận thụt dòng đầu", /^Nơi nhận/, { firstLineIndentMm: 12.7 }, "footer.noiNhan.indent"],
  ["trích yếu in hoa", /^Kết quả công tác/, to("KẾT QUẢ CÔNG TÁC QUÝ I"), "title.trichYeu.lower"],
  ["trích yếu có dấu chấm", /^Kết quả công tác/, to("Kết quả công tác quý I."), "title.trichYeu.mark"],
  ["ký hiệu thiếu tên loại", /^Số:/, to("Số: 05/CCA"), "header.so.type"],
  ["ký hiệu sai tên loại", /^Số:/, to("Số: 05/TTr-CCA"), "header.so.type"],
  ["ký hiệu có năm, sai tên loại", /^Số:/, to("Số: 05/2026/KH-CCA"), "header.so.type"],
  ["mục La Mã không đậm", /^I\. /, PLAIN, "structure.muc.format"],
  ["mục La Mã nghiêng", /^I\. /, ITALIC, "structure.muc.format"],
  ["mục La Mã chữ thường", /^I\. /, to("I. Kết quả thực hiện"), "structure.muc.upper"],
];

const PARTY_CASES: Case[] = [
  ["tiêu đề nghiêng", /^ĐẢNG CỘNG SẢN/, ITALIC, "header.tieuDe.format"],
  ["tiêu đề canh trái", /^ĐẢNG CỘNG SẢN/, LEFT, "header.tieuDe.center"],
  ["cơ quan cấp trên đậm", /^ĐẢNG BỘ A/, RED, "header.coQuanChuQuan.bold"],
  ["cơ quan ban hành canh trái", /^CHI BỘ B/, LEFT, "header.coQuan.center"],
  ["cơ quan ban hành sai phông", /^CHI BỘ B/, ARIAL, "header.coQuanBanHanh.format"],
  ["số ký hiệu đậm", /^Số 05/, RED, "header.so.look"],
  ["số ký hiệu cỡ nhỏ", /^Số 05/, SMALL, "header.so.look"],
  ["ký hiệu sai tên loại", /^Số 05/, to("Số 05-TB/CB"), "header.so.type"],
  ["ngày tháng cỡ nhỏ", /, ngày 03/, SMALL, "header.date.look"],
  ["ngày tháng không nghiêng", /, ngày 03/, { italic: false }, "header.date.italic"],
  ["thể loại không đậm", /^BÁO CÁO/, PLAIN, "title.theLoai.bold"],
  ["thể loại canh trái", /^BÁO CÁO/, LEFT, "title.tenLoai.center"],
  ["thể loại chữ thường", /^BÁO CÁO/, to("Báo cáo"), "title.tenLoai.upper"],
  ["trích yếu nghiêng", /^tình hình quý/, ITALIC, "title.trichYeu.format"],
  ["trích yếu sai phông", /^tình hình quý/, ARIAL, "title.trichYeu.format"],
  ["trích yếu canh trái", /^tình hình quý/, LEFT, "title.trichYeu.center"],
  ["không có dòng lưu", /^- Lưu/, to("- Đồng chí B."), "footer.noiNhan.luu"],
  ["nơi nhận nghiêng", /^- Lưu/, ITALIC, "footer.noiNhan.look"],
  ["quyền hạn canh trái", /^T\/M/, LEFT, "footer.kyTen.center"],
  ["họ tên canh trái", /^Nguyễn Văn A/, LEFT, "footer.kyTen.center"],
  ["họ tên nghiêng", /^Nguyễn Văn A/, ITALIC, "footer.hoTen.look"],
];

const BODY_CASES: Case[] = [
  ["nội dung nghiêng cả đoạn", /^Trong quý I/, ITALIC, "body.italic"],
  ["câu văn đậm cả đoạn", /^Trong quý I/, RED, "body.bold"],
  ["bảng sai phông", /^Trạm Một/, ARIAL, "table.font"],
  ["nội dung sai phông", /^Trong quý I/, ARIAL, "font.name"],
  ["nội dung sai cỡ", /^Trong quý I/, BIG, "font.size"],
];

/** Sửa lần lượt mọi lỗi có mã `ruleId` rồi kiểm tra lại. */
function fixed(doc: CheckDocument, profile: StandardProfile, ruleId: string): CheckDocument {
  return check(doc, profile).filter((issue) => issue.ruleId === ruleId && issue.fix).reduce((current, issue) => applyFix(current, issue.fix!), doc);
}

function run(doc: () => CheckDocument, profile: StandardProfile, [, find, patch, ruleId]: Case): void {
  const wrong = change(doc(), find, patch);
  const before = new Set(check(doc(), profile).map(key));
  const added = check(wrong, profile).filter((issue) => !before.has(key(issue)));
  expect(added.map((issue) => issue.ruleId)).toContain(ruleId);
  // Một chỗ sai không được báo hai lần bằng hai quy tắc trùng ý.
  expect(added.length).toBeLessThanOrEqual(2);
  const target = added.find((issue) => issue.ruleId === ruleId)!;
  if (target.fix) expect(check(fixed(wrong, profile, ruleId), profile).map((issue) => issue.ruleId)).not.toContain(ruleId);
}

describe("văn bản đúng không bị báo", () => {
  it.each([
    ["công văn NĐ 30", letter, ND30],
    ["báo cáo NĐ 30", report, ND30],
    ["báo cáo HD 05", partyReport, HD05],
  ] as const)("%s", (_name, doc, profile) => {
    expect(check(doc(), profile).map((issue) => `${key(issue)} ${issue.message}`).filter((line) => !line.startsWith("footer.keepWithBody"))).toEqual([]);
  });
});

describe("cố ý làm sai: công văn NĐ 30", () => it.each([...HEADER_CASES, ...LETTER_CASES, ...BODY_CASES])("%s", (...item) => run(letter, ND30, item)));
describe("cố ý làm sai: báo cáo NĐ 30", () => it.each([...HEADER_CASES, ...REPORT_CASES, ...BODY_CASES])("%s", (...item) => run(report, ND30, item)));
describe("cố ý làm sai: báo cáo HD 05", () => it.each([...PARTY_CASES, ...BODY_CASES])("%s", (...item) => run(partyReport, HD05, item)));

describe("không báo nhầm", () => {
  const ids = (content: string, profile: StandardProfile = ND30): string[] => check((profile === ND30 ? report : partyReport)(content), profile).map((issue) => issue.ruleId);
  const END = p("Trên đây là kết quả thực hiện trong quý I của đơn vị./.");

  it("câu văn đánh số in đậm cả đoạn không bị coi là tiêu đề có dấu thừa", () => {
    const found = ids(p("1. Các đơn vị phải báo cáo kết quả thực hiện nhiệm vụ trước ngày 25 hằng tháng.", "<w:b/>") + p(PROSE) + END);
    expect(found).not.toContain("structure.title.mark");
    expect(found).toContain("body.bold");
  });

  it('câu dẫn trước "a." không bị coi là tiêu đề, chữ đầu điểm "a. Cơ quan" không bị bắt viết hoa lại', () => {
    const content = p("1. Nội dung thực hiện:") + p("a. Cơ quan chủ trì lập danh sách các điểm sạt lở trên địa bàn.") + p("b. cơ quan phối hợp cử người tham gia kiểm tra tại hiện trường.") + END;
    const found = ids(content);
    expect(found).not.toContain("structure.title.mark");
    expect(found.filter((id) => id === "list.diem.paren")).toHaveLength(2);
    expect(found.filter((id) => id === "cap.sentenceStart")).toHaveLength(1);
  });

  it("chuẩn Đảng không đòi mục La Mã in hoa", () => {
    expect(ids(p("I. Kết quả thực hiện", "<w:b/>") + p(PROSE) + END, HD05)).not.toContain("structure.muc.upper");
  });

  it('"V. Lê-nin" hay một chữ "a." đơn lẻ không phải số thứ tự', () => {
    const found = ids(p("V. I. Lê-nin đã nêu quan điểm này trong nhiều tác phẩm khác nhau của mình.") + p("a. Một dòng đơn lẻ không phải là một dãy điểm trong văn bản này.") + END);
    expect(found).not.toContain("structure.muc.upper");
    expect(found).not.toContain("list.diem.paren");
  });

  it("chú thích, lời trong ngoặc in nghiêng là bình thường", () => {
    expect(ids(p("(Chi tiết tại phụ lục kèm theo báo cáo này, đơn vị tính là mét khối)", "<w:i/>") + p("Ghi chú: số liệu do các đơn vị báo cáo đến hết ngày 20 tháng 3.", "<w:i/>") + END)).not.toContain("body.italic");
  });

  it("hai cấp cơ quan gõ chung một đoạn bằng Shift+Enter: không đòi in đậm cả đoạn", () => {
    const doc = change(change(report(), /^CƠ QUAN CHỦ QUẢN/, { text: "" }), /^CHI CỤC A/, { text: "SỞ ACHI CỤC A", bold: false, boldInside: true, softBreak: true });
    expect(check(doc, ND30).map((issue) => issue.ruleId)).not.toContain("header.coQuanBanHanh.format");
  });

  it("tên loại nằm xa đầu văn bản (biểu mẫu đính kèm) không dùng để đối chiếu ký hiệu", () => {
    const doc = change(report(p(PROSE).repeat(8) + p("TỜ TRÌNH", "<w:b/>") + END), /^BÁO CÁO/, { text: "THÔNG TƯ" });
    expect(check(doc, ND30).map((issue) => issue.ruleId)).not.toContain("header.so.type");
  });

  it("dòng tên cơ quan chủ quản, ban hành cùng đậm: chỉ nhắc khi nhìn tên biết là hai cấp", () => {
    const both = (first: string, second: string): string[] => check(change(change(report(), /^CƠ QUAN CHỦ QUẢN/, { text: first, bold: true }), /^CHI CỤC A/, { text: second }), ND30).map((issue) => issue.ruleId);
    expect(both("SỞ NÔNG NGHIỆP", "CHI CỤC THỦY LỢI")).toContain("header.coQuanChuQuan.bold");
    expect(both("CHI CỤC THỦY LỢI", "PHÒNG, CHỐNG THIÊN TAI")).not.toContain("header.coQuanChuQuan.bold");
  });
});
