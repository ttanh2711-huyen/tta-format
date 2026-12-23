import { ND30 } from "../standards/nd30/profile";
import { checkImpossibleDates, checkMissingAppendix, checkNumberSequence, checkSpaces, checkToneStyle, oldNamesRule } from "./contentRules";
import { simulateFixAll } from "./fixAll";
import { applyFix } from "./fixes";
import { needsReview } from "./ruleSets";
import type { CheckDocument, CheckParagraph } from "./types";

type P = string | { text: string; table: number };
function doc(...items: P[]): CheckDocument {
  const paragraphs: CheckParagraph[] = items.map((item, index) =>
    typeof item === "string" ? { index, inTable: false, resolved: { kind: "paragraph", text: item } } : { index, inTable: true, table: { index: item.table, row: 0, col: 0 }, resolved: { kind: "paragraph", text: item.text } },
  );
  return { pages: [], paragraphs, tables: [{ index: 0, firstParagraph: 0, indentMm: 0, bordersNone: true }, { index: 1, firstParagraph: 0, indentMm: 0, bordersNone: false }] };
}
const fixed = (d: CheckDocument, rule: (d: CheckDocument) => ReturnType<typeof checkSpaces>): string[] => rule(d).reduce((acc, issue) => (issue.fix ? applyFix(acc, issue.fix) : acc), d).paragraphs.map((p) => p.resolved.text);

describe("dấu cách", () => {
  it("bỏ dấu cách thừa và dấu cách trước dấu câu, nhiều chỗ trong một đoạn", () => {
    const d = doc("Chi cục  đề nghị các xã , phường   báo cáo ; gửi về trước  hạn .");
    expect(checkSpaces(d)).toHaveLength(1);
    expect(fixed(d, checkSpaces)).toEqual(["Chi cục đề nghị các xã, phường báo cáo; gửi về trước hạn."]);
  });

  it("đoạn vừa có chỗ chừa điền tay vừa có dấu cách thừa: chỉ sửa chỗ thừa", () => {
    const d = doc("Họp ngày   tháng   năm 2026 tại  Chi cục , phòng họp số 1.");
    expect(fixed(d, checkSpaces)).toEqual(["Họp ngày   tháng   năm 2026 tại Chi cục, phòng họp số 1."]);
  });

  it("không đụng chỗ chừa để điền tay, khối đầu dạng bảng, dấu ./. và dấu ba chấm", () => {
    expect(checkSpaces(doc("Họp ngày   tháng   năm 2026 tại Chi cục.", { text: "Số:      /BC", table: 0 }, "Thực hiện nghiêm túc ./.", "Gồm xã, phường ...", "Tỷ lệ 1.5 và 2,5"))).toEqual([]);
  });
});

describe("ngày không có trong lịch", () => {
  it("31/02, 30 tháng 02, tháng 13, 29/02 của năm không nhuận", () => {
    expect(checkImpossibleDates(doc("Trước ngày 31 tháng 02 năm 2026, 15/13/2026 và 29/02/2026.")).map((i) => i.actual)).toEqual(["ngày 31 tháng 02 năm 2026", "15/13/2026", "29/02/2026"]);
  });
  it("ngày đúng, 29/02 năm nhuận, số hiệu văn bản không bị báo", () => {
    expect(checkImpossibleDates(doc("Ngày 29 tháng 02 năm 2028, 29/02/2028, 31/12/2026, Nghị định 30/2020/NĐ-CP, số 45/13/2026/QĐ"))).toEqual([]);
  });
});

describe("số thứ tự gõ tay", () => {
  const rules = (...items: P[]): string[] => checkNumberSequence(doc(...items)).map((i) => `${i.actual}→${i.expected}`);
  it("báo số nhảy cóc ở các cấp 1., 1.1., I.", () => {
    expect(rules("1. Một ý", "Đoạn thường", "2. Hai ý", "4. Bốn ý", "5. Năm ý")).toEqual(["4.→3."]);
    expect(rules("1. Một ý", "1.1. Ý nhỏ", "1.3. Ý nhỏ", "2. Hai ý", "2.1. Ý nhỏ")).toEqual(["1.3.→1.2."]);
    expect(rules("I. TÌNH HÌNH", "1. Một", "2. Hai", "II. KẾT QUẢ", "1. Một", "IV. KIẾN NGHỊ")).toEqual(["IV.→III."]);
  });
  it("bắt đầu lại ở mục mới, ở Điều mới; đoạn bắt đầu bằng con số thường không phải số thứ tự", () => {
    expect(rules("Điều 1. Phạm vi", "1. Một", "2. Hai", "Điều 2. Đối tượng", "1. Một", "A. PHẦN MỘT", "I. Mục", "1. Một", "B. PHẦN HAI", "I. Mục")).toEqual([]);
    expect(rules("1. Một", "15 xã, phường bị ảnh hưởng.", "2026 là năm đầu.", "2. Hai", "3 đơn vị chưa báo cáo.")).toEqual([]);
    expect(rules("3. Trích khoản 3", "7. Trích khoản 7")).toEqual([]);
  });
});

describe("lẫn hai kiểu đặt dấu thanh", () => {
  it("báo kiểu ít gặp hơn và sửa về kiểu còn lại, giữ chữ hoa", () => {
    const d = doc("Ủy ban nhân dân xã hòa giải; Ủy ban nhân dân phường.", "Uỷ ban nhân dân huyện hoà giải.", "CHI CỤC THUỶ LỢI");
    expect(checkToneStyle(d).map((i) => i.location)).toHaveLength(2);
    expect(fixed(d, checkToneStyle)).toEqual(["Ủy ban nhân dân xã hòa giải; Ủy ban nhân dân phường.", "Ủy ban nhân dân huyện hòa giải.", "CHI CỤC THỦY LỢI"]);
  });
  it("một kiểu thì không báo; tên người và chữ có qu không tính", () => {
    expect(checkToneStyle(doc("Uỷ ban nhân dân hoà giải."))).toEqual([]);
    expect(checkToneStyle(doc("Ủy ban nhân dân; bà Nguyễn Thị Thuỷ, ông Hoà; quý I, quỹ phòng chống thiên tai, hoàn thành, thuyền."))).toEqual([]);
  });
});

describe("phụ lục được nhắc nhưng không có", () => {
  const actual = (...items: P[]): number => checkMissingAppendix(doc(...items)).length;
  it("báo khi nói phụ lục kèm theo văn bản này mà không có đoạn nhãn phụ lục", () => {
    expect(actual("Chi tiết tại Phụ lục II ban hành kèm theo văn bản này.")).toBe(1);
    expect(actual("(Chi tiết tại Phụ lục I kèm theo)")).toBe(1);
    expect(actual("Chi tiết tại Phụ lục II kèm theo.", "Phụ lục I")).toBe(1);
  });
  it("không báo khi có phụ lục, hoặc phụ lục là của văn bản được viện dẫn", () => {
    expect(actual("Chi tiết tại Phụ lục II kèm theo.", "PHỤ LỤC II")).toBe(0);
    expect(actual("Theo Phụ lục III Nghị định số 30/2020/NĐ-CP.", "Theo mẫu tại Phụ lục I ban hành kèm theo Thông tư số 10/2021/TT-BNNPTNT.")).toBe(0);
  });
});

describe("tên cũ do người dùng nhập", () => {
  const rule = oldNamesRule([{ from: "Chi cục Cũ", to: "Chi cục Mới" }, { from: "tỉnh X", to: "" }]);
  const run = (d: CheckDocument) => rule(d, ND30);
  it("báo và sửa, giữ chữ in hoa; tên mới trống thì chỉ nhắc", () => {
    const d = doc("Chi cục Cũ đề nghị các xã của tỉnh X báo cáo.", "CHI CỤC CŨ");
    expect(run(d).map((i) => Boolean(i.fix))).toEqual([true, false, true]);
    expect(fixed(d, run)).toEqual(["Chi cục Mới đề nghị các xã của tỉnh X báo cáo.", "CHI CỤC MỚI"]);
  });
  it("tên đứng sau số hiệu văn bản: chỉ nhắc, không tự sửa vì có thể là cơ quan đã ban hành", () => {
    const issues = run(doc("Căn cứ Quyết định số 12/QĐ-CCC ngày 05 tháng 01 năm 2024 của Chi cục Cũ;"));
    expect(issues).toHaveLength(1);
    expect(issues[0].fix).toBeUndefined();
    expect(issues[0].message).toContain("giữ nguyên");
  });
  it("không báo khi chỉ là một phần của từ khác hoặc đã là tên mới", () => {
    expect(oldNamesRule([{ from: "Sở A", to: "Sở A và B" }])(doc("Sở A và B báo cáo."), ND30)).toEqual([]);
    expect(run(doc("tỉnh Xuyên"))).toEqual([]);
    expect(oldNamesRule([])(doc("Chi cục Cũ"), ND30)).toEqual([]);
  });
});

describe("Sửa nhanh không tự đổi chữ theo suy đoán", () => {
  it("tên cũ và kiểu đặt dấu chỉ sửa khi đã xem trước; dấu cách thừa thì sửa luôn", () => {
    const names = [{ from: "Chi cục Cũ", to: "Chi cục Mới" }];
    const check = (d: CheckDocument) => [...checkSpaces(d), ...checkToneStyle(d), ...oldNamesRule(names)(d, ND30)];
    const d = doc("Chi cục  Cũ và Chi cục Cũ gửi Ủy ban nhân dân.", "Ủy ban nhân dân.", "Uỷ ban nhân dân.");
    expect(simulateFixAll(d, check, { skipRule: needsReview }).doc.paragraphs.map((p) => p.resolved.text)).toEqual(["Chi cục Cũ và Chi cục Cũ gửi Ủy ban nhân dân.", "Ủy ban nhân dân.", "Uỷ ban nhân dân."]);
    expect(simulateFixAll(d, check).doc.paragraphs.map((p) => p.resolved.text)).toEqual(["Chi cục Mới và Chi cục Mới gửi Ủy ban nhân dân.", "Ủy ban nhân dân.", "Ủy ban nhân dân."]);
  });
});
