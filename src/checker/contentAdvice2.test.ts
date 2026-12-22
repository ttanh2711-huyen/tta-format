import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import { BODY_MARKER } from "../ooxml/documentAssembler";
import { parseStyleTable } from "../ooxml/styleResolver";
import { extractDocModel } from "../rules/docModel";
import { checkCapitalization } from "./capitalization";
import { buildCheckDocument } from "./documentModel";
import { applyFix } from "./fixes";
import { checkCongVanEnding, checkKinhGuiList, checkPersonLists } from "./punctuationRules";
import { advisoryRules, allRules, headerFooterRules } from "./ruleSets";
import { checkTableWidth } from "./tableRules";
import type { CheckDocument, CheckParagraph, Fix, PageInfo } from "./types";

interface P {
  text: string;
  table?: { index: number; row: number; col: number };
  align?: "center" | "both";
}

function doc(items: P[], extra: Partial<CheckDocument> = {}): CheckDocument {
  const paragraphs: CheckParagraph[] = items.map((p, index) => ({
    index,
    inTable: p.table !== undefined,
    table: p.table,
    resolved: { kind: "paragraph", text: p.text, align: p.align ?? "both" },
  }));
  return { pages: [], paragraphs, ...extra };
}

const apply = (d: CheckDocument, fixes: Fix[]): CheckDocument => fixes.reduce((acc, fix) => applyFix(acc, fix), d);

describe("tên ngày lễ (cap.holiday, cap.holidayDate)", () => {
  const run = (text: string) => checkCapitalization(doc([{ text }]), ND30).filter((i) => i.ruleId.startsWith("cap.holiday"));

  it("giấy mời trong video: 'Ngày Quốc Khánh và Ngày Phụ Nữ Việt Nam' sai bốn chữ hoa", () => {
    const issues = run("Dự lễ chào mừng Ngày Quốc Khánh và Ngày Phụ Nữ Việt Nam");
    expect(issues.map((i) => i.expected)).toEqual(["ngày Quốc khánh", "ngày Phụ nữ Việt Nam"]);
    expect(issues[0]).toMatchObject({ ruleId: "cap.holiday", severity: "warning" });
    const fixed = apply(doc([{ text: "Dự lễ chào mừng Ngày Quốc Khánh và Ngày Phụ Nữ Việt Nam" }]), issues.map((i) => i.fix!));
    expect(fixed.paragraphs[0].resolved.text).toBe("Dự lễ chào mừng ngày Quốc khánh và ngày Phụ nữ Việt Nam");
  });

  it.each([
    "Kỷ niệm ngày Quốc khánh 2-9, ngày Tổng tuyển cử đầu tiên, ngày Quốc tế Lao động 1-5, ngày Phụ nữ Việt Nam 20-10.",
    "Ngày Quốc khánh 2-9 là ngày lễ lớn.",
    "Hôm nay. Ngày Phụ nữ Việt Nam sắp tới.",
    "Ngày 02 tháng 9 năm 2026 là ngày Quốc khánh.",
  ])("đúng: %s", (text) => {
    expect(run(text)).toEqual([]);
  });

  it("ngày, tháng ghi 2/9: đổi thành 2-9; có kèm năm (2/9/2025) thì không đụng", () => {
    const issues = run("Chào mừng ngày Quốc khánh 2/9, ngày Phụ nữ Việt Nam 20/10 và ngày Quốc khánh 2/9/2025.");
    expect(issues.map((i) => [i.ruleId, i.expected])).toEqual([
      ["cap.holidayDate", "ngày Quốc khánh 2-9"],
      ["cap.holidayDate", "ngày Phụ nữ Việt Nam 20-10"],
    ]);
  });

  it("sai cả tên lẫn ngày tháng: một cách sửa gộp, sửa xong hết báo", () => {
    const d = doc([{ text: "Chào mừng Ngày Quốc Tế Lao Động 1/5." }]);
    const issues = checkCapitalization(d, ND30).filter((i) => i.ruleId.startsWith("cap.holiday"));
    expect(issues).toHaveLength(1);
    const fixed = apply(d, issues.map((i) => i.fix!));
    expect(fixed.paragraphs[0].resolved.text).toBe("Chào mừng ngày Quốc tế Lao động 1-5.");
    expect(checkCapitalization(fixed, ND30).filter((i) => i.ruleId.startsWith("cap.holiday"))).toEqual([]);
  });
});

describe("Kính gửi từ hai nơi trở lên (header.kinhGui.punctuation)", () => {
  it("danh sách trong thân văn bản: mỗi dòng ';' dòng cuối '.'; thiếu thì báo và sửa", () => {
    const d = doc([{ text: "Kính gửi:", align: "center" }, { text: "- Sở Nội vụ" }, { text: "- Sở Tài chính;" }, { text: "- Văn phòng Sở B" }, { text: "Nội dung." }]);
    const issues = checkKinhGuiList(d, ND30);
    expect(issues.map((i) => [i.ruleId, i.expected])).toEqual([["header.kinhGui.punctuation", ";"], ["header.kinhGui.punctuation", "."]]);
    const fixed = apply(d, issues.map((i) => i.fix!));
    expect(fixed.paragraphs.map((p) => p.resolved.text).slice(1, 4)).toEqual(["- Sở Nội vụ;", "- Sở Tài chính;", "- Văn phòng Sở B."]);
    expect(checkKinhGuiList(fixed, ND30)).toEqual([]);
  });

  it("công văn: nhãn ở ô trái, các nơi nhận ở ô phải cùng hàng", () => {
    const cell = (row: number, col: number) => ({ index: 0, row, col });
    const d = doc([
      { text: "Kính gửi:", table: cell(2, 0) },
      { text: "- Sở Nội vụ;", table: cell(2, 1) },
      { text: "- Sở Tài chính,", table: cell(2, 1) },
      { text: "Số: 01/CV", table: cell(1, 0) },
    ]);
    const issues = checkKinhGuiList(d, ND30);
    expect(issues).toHaveLength(1);
    expect(issues[0].expected).toBe(".");
  });

  it("một nơi nhận (cùng dòng), danh sách không gạch đầu dòng, chuẩn Đảng: không xét", () => {
    expect(checkKinhGuiList(doc([{ text: "Kính gửi:" }, { text: "- Sở Nội vụ" }]), ND30)).toEqual([]);
    expect(checkKinhGuiList(doc([{ text: "Kính gửi:" }, { text: "Sở Nội vụ" }, { text: "Sở Tài chính" }]), ND30)).toEqual([]);
    expect(checkKinhGuiList(doc([{ text: "Kính gửi:" }, { text: "- A" }, { text: "- B" }]), HD05)).toEqual([]);
  });
});

describe("danh sách người kèm chức vụ (punct.list.person)", () => {
  it("giấy mời trong video: dấu phẩy sau chức vụ đổi thành chấm phẩy", () => {
    const d = doc([{ text: "ông An, Giám đốc, bà Bình, Trưởng phòng" }]);
    const issues = checkPersonLists(d);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ ruleId: "punct.list.person", severity: "warning", expected: "Giám đốc; bà" });
    expect(apply(d, issues.map((i) => i.fix!)).paragraphs[0].resolved.text).toBe("ông An, Giám đốc; bà Bình, Trưởng phòng");
  });

  it("ba người: sửa cả hai chỗ nối", () => {
    const d = doc([{ text: "Mời ông An, Giám đốc, bà Bình, Trưởng phòng, ông Cường, Chuyên viên dự họp." }]);
    const fixed = apply(d, checkPersonLists(d).map((i) => i.fix!));
    expect(fixed.paragraphs[0].resolved.text).toBe("Mời ông An, Giám đốc; bà Bình, Trưởng phòng; ông Cường, Chuyên viên dự họp.");
    expect(checkPersonLists(fixed)).toEqual([]);
  });

  it("đã đúng, hoặc chỉ liệt kê tên (không chức vụ): không báo", () => {
    expect(checkPersonLists(doc([{ text: "ông An, Giám đốc; bà Bình, Trưởng phòng" }, { text: "Mời ông An, bà Bình, ông Cường tham dự." }]))).toEqual([]);
  });
});

describe("công văn kết thúc nội dung bằng ./. (body.congVan.endMark)", () => {
  const congVan = (last: string): CheckDocument =>
    doc([
      { text: "V/v hướng dẫn lập hồ sơ công việc", table: { index: 0, row: 1, col: 0 } },
      { text: "Đề nghị các đơn vị thực hiện." },
      { text: last },
      { text: "Nơi nhận:", table: { index: 1, row: 0, col: 0 } },
    ]);

  it("đoạn cuối kết thúc bằng dấu chấm: báo và sửa thành ./.", () => {
    const d = congVan("Trong quá trình thực hiện, nếu có vướng mắc, đề nghị phản ánh về Sở B để được hướng dẫn.");
    const issues = checkCongVanEnding(d);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ ruleId: "body.congVan.endMark", severity: "warning" });
    const fixed = apply(d, issues.map((i) => i.fix!));
    expect(fixed.paragraphs[2].resolved.text.endsWith("để được hướng dẫn./.")).toBe(true);
    expect(checkCongVanEnding(fixed)).toEqual([]);
  });

  it("không có dấu chấm cuối: chỉ báo, không tự sửa; đã ./. hoặc chữ đánh dấu chỗ nội dung hoặc không phải công văn: không báo", () => {
    expect(checkCongVanEnding(congVan("Trân trọng"))[0].fix).toBeUndefined();
    expect(checkCongVanEnding(congVan("Trân trọng./."))).toEqual([]);
    expect(checkCongVanEnding(congVan(BODY_MARKER))).toEqual([]);
    const noVv = doc([{ text: "Nội dung." }, { text: "Nơi nhận:", table: { index: 1, row: 0, col: 0 } }]);
    expect(checkCongVanEnding(noVv)).toEqual([]);
  });
});

describe("bảng rộng hơn vùng chữ (table.width)", () => {
  const page: PageInfo = { widthMm: 210, heightMm: 297, marginsMm: { top: 20, bottom: 20, left: 30, right: 20 }, headerDistanceMm: 12.5, footerDistanceMm: 12.5, mirrorMargins: false };
  const withTable = (over: Partial<NonNullable<CheckDocument["tables"]>[number]>): CheckDocument =>
    doc([{ text: "Kết quả:" }, { text: "STT", table: { index: 0, row: 0, col: 0 } }], { pages: [page], tables: [{ index: 0, firstParagraph: 1, widthMm: 224, indentMm: 0, bordersNone: false, ...over }] });

  it("bảng 224 mm trong vùng chữ 160 mm: cảnh báo kèm cách sửa; sau sửa hết báo", () => {
    const d = withTable({});
    const issues = checkTableWidth(d);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ ruleId: "table.width", severity: "warning", fix: { kind: "fitTable", index: 1 } });
    expect(issues[0].message).toContain("224,0");
    expect(issues[0].message).toContain("160,0");
    expect(checkTableWidth(applyFix(d, issues[0].fix!))).toEqual([]);
  });

  it("bảng thụt ra ngoài lề trái cũng bị báo; bảng vừa vùng chữ (sai số 1,5 mm) thì không", () => {
    expect(checkTableWidth(withTable({ widthMm: 160, indentMm: -10 }))).toHaveLength(1);
    expect(checkTableWidth(withTable({ widthMm: 161, indentMm: 0 }))).toEqual([]);
    expect(checkTableWidth(withTable({ widthMm: 160 }))).toEqual([]);
  });

  it("bảng không viền (khối đầu, khối cuối), tài liệu nhiều phần, không biết bề rộng: không xét", () => {
    expect(checkTableWidth(withTable({ bordersNone: true }))).toEqual([]);
    expect(checkTableWidth({ ...withTable({}), pages: [page, page] })).toEqual([]);
    expect(checkTableWidth(withTable({ widthMm: undefined }))).toEqual([]);
  });

  it("buildCheckDocument ghi lại bề rộng bảng: tổng các cột khi không khai báo, bề rộng khai báo khi có", () => {
    const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const table = (tblW: string, cols: number[]): string =>
      `<w:tbl><w:tblPr>${tblW}<w:tblBorders><w:top w:val="single"/></w:tblBorders></w:tblPr><w:tblGrid>${cols.map((c) => `<w:gridCol w:w="${c}"/>`).join("")}</w:tblGrid><w:tr><w:tc><w:p><w:r><w:t>A</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`;
    const xml = `<w:document ${w}><w:body><w:p><w:r><w:t>Mở</w:t></w:r></w:p>${table("", [6350, 6350])}${table('<w:tblW w:w="4535" w:type="dxa"/>', [6350, 6350])}</w:body></w:document>`;
    const built = buildCheckDocument(extractDocModel({ documentXml: xml }), parseStyleTable("<w:styles/>"), [page]);
    expect(built.tables?.map((t) => [t.index, t.firstParagraph, Math.round(t.widthMm ?? 0), t.bordersNone])).toEqual([
      [0, 1, 224, false],
      [1, 2, 80, false],
    ]);
  });
});

describe("bộ quy tắc", () => {
  it("quy tắc gợi ý tách khỏi quy tắc thể thức; allRules gồm cả hai", () => {
    expect(allRules(ND30)).toHaveLength(headerFooterRules(ND30).length + advisoryRules(ND30).length);
    expect(advisoryRules(ND30)).toHaveLength(7);
    expect(advisoryRules(HD05)).toHaveLength(5);
  });
});
