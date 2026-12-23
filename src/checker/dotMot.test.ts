import { parseStyleTable } from "../ooxml/styleResolver";
import { extractDocModel } from "../rules/docModel";
import { buildPartyAppendix, partyAppendixNumberingXml } from "../standards/hd05/extras";
import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import type { StandardProfile } from "../standards/types";
import { checkAppendices } from "./appendixRules";
import { checkTextColor } from "./colorRules";
import { buildCheckDocument, sectionOf } from "./documentModel";
import { runChecks } from "./engine";
import { applyFix } from "./fixes";
import { planFixes, simulateFixAll } from "./fixAll";
import { groupTitle } from "./issueGroups";
import { checkRepeatedHeader, headerRowCount, planTableLayout } from "./tableLayout";
import { tableGrids } from "./tableGrid";
import { checkTableWidth } from "./tableRules";
import type { CheckDocument, Issue, PageInfo } from "./types";

/** Phụ lục, màu chữ, trang ngang và bảng dài: tài liệu dựng từ OOXML để qua đúng đường đọc của add-in. */
const DOC: PageInfo = { widthMm: 210, heightMm: 297, marginsMm: { top: 20, bottom: 20, left: 30, right: 20 }, headerDistanceMm: 12.5, footerDistanceMm: 10, mirrorMargins: false };
const NGANG: PageInfo = { ...DOC, widthMm: 297, heightMm: 210, marginsMm: { top: 30, bottom: 20, left: 20, right: 20 } };
const read = (body: string, pages: PageInfo[] = [DOC], styles = ""): CheckDocument => buildCheckDocument(extractDocModel({ documentXml: `<w:document><w:body>${body}</w:body></w:document>` }), parseStyleTable(styles), pages);

interface Look { b?: boolean; i?: boolean; sz?: number; jc?: string; color?: string; sect?: string }
const p = (text: string, { b, i, sz = 14, jc = "both", color, sect = "" }: Look = {}): string =>
  `<w:p><w:pPr><w:jc w:val="${jc}"/>${sect}</w:pPr><w:r><w:rPr>${b ? "<w:b/>" : ""}${i ? "<w:i/>" : ""}${color ? `<w:color w:val="${color}"/>` : ""}<w:sz w:val="${sz * 2}"/></w:rPr><w:t>${text}</w:t></w:r></w:p>`;
const label = (text: string, look: Look = {}): string => p(text, { b: true, jc: "center", ...look });
const title = label;
const note = (text = "(Kèm theo Kế hoạch số 01/KH-MAU ngày 05 tháng 01 năm 2027 của Cơ quan mẫu)", look: Look = {}): string => p(text, { i: true, jc: "center", ...look });
const THAN = p("Chi tiết tại các Phụ lục kèm theo Kế hoạch này.");
const ids = (issues: readonly Issue[]): string[] => issues.map((issue) => issue.ruleId);
const appendix = (body: string, profile: StandardProfile = ND30): Issue[] => checkAppendices(read(body), profile);

describe("phụ lục", () => {
  it("trình bày đúng Nghị định 30: không báo gì", () => {
    expect(appendix(THAN + label("Phụ lục I") + title("DANH MỤC MẪU") + note() + p("Nội dung") + label("Phụ lục II") + title("BIỂU MẪU") + note())).toEqual([]);
    expect(appendix(THAN + label("Phụ lục") + title("DANH MỤC MẪU") + note())).toEqual([]);
  });

  it("chuẩn Đảng: số Ả-rập, không soi cỡ chữ và kiểu chữ vì Hướng dẫn 05 không quy định", () => {
    const body = (a: string, b: string): string => THAN + p(a, { jc: "center", sz: 13 }) + p("Danh mục mẫu", { jc: "center" }) + note() + p(b, { jc: "center" }) + p("Biểu mẫu", { jc: "center" }) + note();
    expect(appendix(body("PHỤ LỤC 1", "Phụ lục 2"), HD05)).toEqual([]);
    const roman = appendix(body("Phụ lục I", "Phụ lục II"), HD05);
    expect(ids(roman)).toEqual(["appendix.number", "appendix.number"]);
    expect(roman.map((issue) => (issue.fix?.kind === "replace" ? issue.fix.replacement : ""))).toEqual(["Phụ lục 1", "Phụ lục 2"]);
  });

  it("từ hai phụ lục phải có số La Mã; số Ả-rập, thiếu số, trùng số đều được báo", () => {
    const three = (a: string, b: string, c: string): Issue[] => appendix(THAN + [a, b, c].map((x) => label(x) + title("MẪU") + note()).join(""));
    const missing = three("Phụ lục", "Phụ lục", "Phụ lục III");
    expect(ids(missing)).toEqual(["appendix.number", "appendix.number"]);
    expect(missing[1].fix).toMatchObject({ replacement: "Phụ lục II" });
    expect(three("Phụ lục 1", "Phụ lục II", "Phụ lục III")[0].fix).toMatchObject({ find: "Phụ lục 1", replacement: "Phụ lục I" });
    expect(ids(three("Phụ lục I", "Phụ lục I", "Phụ lục III"))).toEqual(["appendix.order"]);
  });

  it("nhãn, tên, dòng chỉ dẫn sai định dạng: báo và sửa được", () => {
    const doc = read(THAN + p("PHỤ LỤC I", { b: true, sz: 13, jc: "left" }) + p("Danh mục mẫu", { jc: "center" }) + note(undefined, { i: false, b: true, jc: "left" }));
    const check = (d: CheckDocument): Issue[] => checkAppendices(d, ND30);
    expect(ids(check(doc))).toEqual(["appendix.label.center", "appendix.label.case", "appendix.label.format", "appendix.title.upper", "appendix.title.format", "appendix.note.center", "appendix.note.format"]);
    expect(simulateFixAll(doc, check).remaining).toEqual([]);
  });

  it("thiếu dòng chỉ dẫn, thiếu tiêu đề, viết liền một dòng, nội dung không nhắc phụ lục", () => {
    expect(ids(appendix(THAN + label("Phụ lục") + title("MẪU") + p("Nội dung")))).toEqual(["appendix.note"]);
    // Nghị định 30 ghi "tên Phụ lục (nếu có)" nên không bắt buộc; Hướng dẫn 05 bắt buộc.
    expect(ids(appendix(THAN + label("Phụ lục") + note()))).toEqual([]);
    expect(ids(appendix(THAN + label("Phụ lục") + note(), HD05))).toEqual(["appendix.title"]);
    expect(ids(appendix(THAN + label("Phụ lục I: DANH MỤC MẪU") + note()))).toEqual(["appendix.label.line"]);
    expect(ids(appendix(p("Nội dung kế hoạch.") + label("Phụ lục") + title("MẪU") + note()))).toEqual(["appendix.mention"]);
    expect(appendix(THAN + p("Phụ lục I: câu văn nhắc phụ lục, không canh giữa"))).toEqual([]);
  });

  it("số trang: chạy liền thì báo, đã tính theo phụ lục hoặc phần đặt Bắt đầu từ 1 thì thôi", () => {
    const number = { inHeader: true, centered: true, sizePt: 14, inFooter: false, firstPageShown: false };
    const body = THAN + label("Phụ lục") + title("MẪU") + note();
    const doc = { ...read(body), pageNumbers: [number] };
    const [issue] = checkAppendices(doc, ND30);
    expect(issue).toMatchObject({ ruleId: "page.number.appendix", severity: "error", fix: { kind: "pageNumber", appendices: true } });
    expect(checkAppendices(applyFix(doc, issue.fix!), ND30)).toEqual([]);
    expect(checkAppendices({ ...doc, pageNumbers: [{ ...number, appendices: 3 }] }, ND30)[0].message).toContain("đã bị xoá");
    expect(checkAppendices({ ...doc, pageNumbers: [{ ...number, inHeader: false }] }, ND30)).toEqual([]);
    const sect = "<w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/></w:sectPr>";
    const own = read(p("Chi tiết tại Phụ lục.", { sect }) + label("Phụ lục") + title("MẪU") + note() + '<w:sectPr><w:pgNumType w:start="1"/></w:sectPr>', [DOC, DOC]);
    expect(own.sections).toEqual([{ first: 0, last: 0 }, { first: 1, last: 3, restart: 1 }]);
    expect(checkAppendices({ ...own, pageNumbers: [number, number] }, ND30)).toEqual([]);
  });

  it("phụ lục do add-in chèn (nhãn tự đánh số) được nhận ở cả hai chuẩn và không bị báo lỗi thể thức", () => {
    const number = { inHeader: true, centered: true, sizePt: 14, inFooter: false, firstPageShown: false };
    const reference = "(Kèm theo Kế hoạch số 01/KH-MAU ngày 05 tháng 01 năm 2027 của Cơ quan mẫu)";
    const party = `${THAN}${[1, 2].map((n) => buildPartyAppendix({ title: "Biểu mẫu", reference, number: n, sizePt: 14 })).join("")}${partyAppendixNumberingXml(1)}`;
    const wrapped = (body: string): CheckDocument => ({ ...read(body), pageNumbers: [number] });
    const doc = wrapped(party);
    expect(doc.paragraphs.filter((q) => q.resolved.autoAppendix)).toHaveLength(2);
    expect(ids(checkAppendices(doc, HD05))).toEqual(["page.number.appendix"]);
    expect(ids(checkAppendices(applyFix(doc, checkAppendices(doc, HD05)[0].fix!), HD05))).toEqual([]);
    // Xoá hết phụ lục mà số trang vẫn tính theo phụ lục: báo, và sửa được bằng cách đánh lại số trang.
    const orphan = { ...read(THAN), pageNumbers: [{ ...number, appendices: 2 }] };
    const [issue] = checkAppendices(orphan, HD05);
    expect(issue).toMatchObject({ ruleId: "page.number.appendix", location: { kind: "page", section: 1 } });
    expect(checkAppendices(applyFix(orphan, issue.fix!), HD05)).toEqual([]);
  });

  it("sửa số trang chung và số trang phụ lục cùng lượt thì gộp thành một, vẫn giữ phần phụ lục", () => {
    const at = { kind: "page", section: 1 } as const;
    const base = { severity: "error" as const, message: "", reference: "", location: at };
    const { fixes } = planFixes([{ ...base, ruleId: "a", fix: { kind: "pageNumber", sizePt: 14, label: "Đánh số trang" } }, { ...base, ruleId: "b", fix: { kind: "pageNumber", sizePt: 14, appendices: true, label: "Riêng phụ lục" } }]);
    expect(fixes).toEqual([{ kind: "pageNumber", sizePt: 14, appendices: true, label: "Riêng phụ lục" }]);
  });
});

describe("màu chữ", () => {
  it("báo chữ màu ở giữa đoạn, trong bảng, màu của style; đen, tự động, gần đen thì không", () => {
    const mixed = `<w:p><w:r><w:t>Nội dung </w:t></w:r><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>cần sửa</w:t></w:r></w:p>`;
    const cell = `<w:tbl><w:tr><w:tc>${p("Ô bảng", { color: "0070C0" })}</w:tc></w:tr></w:tbl>`;
    const styled = `<w:p><w:pPr><w:pStyle w:val="H1"/></w:pPr><w:r><w:t>Đề mục</w:t></w:r></w:p><w:p><w:pPr><w:pStyle w:val="H1"/></w:pPr><w:r><w:rPr><w:color w:val="auto"/></w:rPr><w:t>Đề mục đen</w:t></w:r></w:p>`;
    const doc = read(mixed + cell + styled + p("a", { color: "000000" }) + p("b", { color: "0D0D0D" }) + p("c", { color: "auto" }), [DOC], '<w:style w:type="paragraph" w:styleId="H1"><w:name w:val="heading 1"/><w:rPr><w:color w:val="2F5496"/></w:rPr></w:style>');
    const issues = checkTextColor(doc, ND30);
    expect(issues.map((issue) => issue.actual)).toEqual(["#FF0000", "#0070C0", "#2F5496"]);
    expect(issues[0].message).toContain("màu đỏ");
    expect(checkTextColor(issues.reduce((d, issue) => applyFix(d, issue.fix!), doc), ND30)).toEqual([]);
  });
  it("dấu mức độ khẩn là con dấu mực đỏ nên bỏ qua", () => {
    expect(checkTextColor(read(p("HỎA TỐC", { color: "FF0000" }) + p("KHẨN", { color: "FF0000" })), ND30)).toEqual([]);
    expect(checkTextColor(read(p("KHẨNG ĐỊNH", { color: "FF0000" })), HD05)).toHaveLength(1);
  });
});

const row = (cells: string[], look: Look = {}, tr = ""): string => `<w:tr>${tr}${cells.map((cell) => `<w:tc>${p(cell, look)}</w:tc>`).join("")}</w:tr>`;
const table = (rows: string[], pr = ""): string => `<w:tbl><w:tblPr>${pr}</w:tblPr>${rows.join("")}</w:tbl>`;
const HEAD = row(["STT", "Tên mẫu", "Số lượng", "Năm sinh"], { b: true });
const lines = (n: number): string[] => Array.from({ length: n }, (_, i) => row([String(i + 1), `Mục ${i + 1}`, `1.${100 + i}`, "1990"]));

describe("trang ngang và bảng", () => {
  const sect = "<w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/></w:sectPr>";
  it("phần ngang có bảng: không nhắc hướng giấy; phần ngang không có bảng: nhắc", () => {
    const body = p("Thân.", { sect });
    const pageIds = (inner: string): string[] => ids(runChecks(read(body + inner, [DOC, NGANG]), ND30)).filter((id) => id.startsWith("page."));
    expect(pageIds(table([HEAD, ...lines(2)]))).toEqual([]);
    expect(pageIds(p("Chỉ có chữ."))).toEqual(["page.orientation"]);
  });
  it("khổ giấy khác A4 đang để ngang: sửa thành A4 ngang, không xoay dọc", () => {
    const letter: PageInfo = { ...NGANG, widthMm: 279.4, heightMm: 215.9 };
    const doc = read(p("x"), [letter]);
    const [issue] = runChecks(doc, ND30);
    expect(issue).toMatchObject({ ruleId: "page.paper", fix: { landscape: true } });
    expect(applyFix(doc, issue.fix!).pages[0]).toMatchObject({ widthMm: 297, heightMm: 210 });
  });
  it("bề rộng bảng so với đúng phần chứa bảng", () => {
    const wide = table([HEAD, ...lines(2)], '<w:tblW w:w="13000" w:type="dxa"/>');
    expect(checkTableWidth(read(p("Thân.", { sect }) + wide, [DOC, NGANG]), ND30)).toEqual([]);
    const doc = read(wide + p("Hết.", { sect }) + p("Phụ lục."), [DOC, NGANG]);
    const [issue] = checkTableWidth(doc, ND30);
    expect(issue.expected).toBe("160,0 mm");
    expect(checkTableWidth(applyFix(doc, issue.fix!), ND30)).toEqual([]);
    expect(sectionOf({ ...doc, sections: undefined }, 0)).toBeUndefined();
  });
  it("bảng dài chưa lặp tiêu đề: nhắc và sửa; bảng ngắn, đã lặp, không nhận ra tiêu đề thì thôi", () => {
    const doc = read(table([HEAD, ...lines(20)]));
    const [issue] = checkRepeatedHeader(doc);
    expect(issue).toMatchObject({ severity: "warning", fix: { kind: "repeatHeader", rows: 1 } });
    expect(checkRepeatedHeader(applyFix(doc, issue.fix!))).toEqual([]);
    expect(checkRepeatedHeader(read(table([HEAD, ...lines(5)])))).toEqual([]);
    expect(checkRepeatedHeader(read(table([row(["STT", "Tên"], {}, "<w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>"), ...lines(20)])))).toEqual([]);
    expect(checkRepeatedHeader(read(table(lines(20))))).toEqual([]);
  });
  it("tiêu đề hai tầng và hàng số cột; canh phải cột số lượng, không canh cột STT, năm sinh", () => {
    const cell = (inner: string, text: string): string => `<w:tc><w:tcPr>${inner}</w:tcPr>${p(text, { b: true })}</w:tc>`;
    const two = `<w:tr>${cell('<w:vMerge w:val="restart"/>', "STT")}${cell('<w:vMerge w:val="restart"/>', "Tên mẫu")}${cell('<w:gridSpan w:val="2"/>', "Kết quả")}</w:tr><w:tr>${cell("<w:vMerge/>", "")}${cell("<w:vMerge/>", "")}${cell("", "Số hộ")}${cell("", "Năm sinh")}</w:tr>`;
    const doc = read(p("Mở đầu") + table([two, row(["(1)", "(2)", "(3)", "(4)"]), ...lines(3)]));
    expect(headerRowCount(tableGrids(doc)[0])).toBe(3);
    const { plans, skipped } = planTableLayout(doc);
    expect(skipped).toBe(0);
    expect(plans[0].headerRows).toBe(3);
    expect(plans[0].rightParagraphs.map((index) => doc.paragraphs[index].resolved.text)).toEqual(["1.100", "1.101", "1.102"]);
    expect(plans[0].headerParagraphs).toHaveLength(11);
  });
});

it("mọi mã quy tắc mới có tên nhóm riêng", () => {
  const codes = ["font.color", "page.number.appendix", "table.repeatHeader", ...["mention", "number", "order", "label.line", "label.center", "label.case", "label.format", "title", "title.center", "title.upper", "title.format", "note", "note.center", "note.format"].map((id) => `appendix.${id}`)];
  for (const code of codes) expect(groupTitle(code, [])).not.toBe(code);
});
