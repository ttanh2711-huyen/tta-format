import { extractDocModel } from "../rules/docModel";
import { parseStyleTable } from "../ooxml/styleResolver";
import { buildCheckDocument } from "./documentModel";
import { checkCutoff, checkProseTotals, checkTotals, checkUnits, formatVn, parseVnNumber } from "./numberRules";
import type { CheckDocument } from "./types";

type Cell = string | { text: string; span?: number; merge?: "restart" | "continue" };
const p = (text: string): string => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;
const tc = (cell: Cell): string => {
  const { text, span, merge } = typeof cell === "string" ? { text: cell, span: undefined, merge: undefined } : cell;
  return `<w:tc><w:tcPr>${span ? `<w:gridSpan w:val="${span}"/>` : ""}${merge ? (merge === "restart" ? '<w:vMerge w:val="restart"/>' : "<w:vMerge/>") : ""}</w:tcPr>${p(text)}</w:tc>`;
};
const table = (rows: Cell[][]): string => `<w:tbl><w:tblPr></w:tblPr>${rows.map((row) => `<w:tr>${row.map(tc).join("")}</w:tr>`).join("")}</w:tbl>`;
const doc = (...blocks: string[]): CheckDocument => buildCheckDocument(extractDocModel({ documentXml: `<w:document><w:body>${blocks.join("")}</w:body></w:document>` }), parseStyleTable(""), []);
const totals = (rows: Cell[][]) => checkTotals(doc(table(rows))).map((issue) => [issue.actual, issue.expected]);

describe("đọc số kiểu Việt Nam", () => {
  it.each([
    ["1.234", 1234],
    ["1.234,56", 1234.56],
    ["0", 0],
    ["12,5", 12.5],
    ["-5", -5],
    ["1 000", 1000],
  ])("%s", (text, value) => expect(parseVnNumber(text)).toMatchObject({ value }));
  it.each(["12 hộ", "1.23", "05", "1/2", "8,5%", "[…]"])("%s không phải số đọc được", (text) => expect(parseVnNumber(text)).toBe("text"));
  it("trống và gạch ngang là chưa có số", () => expect([parseVnNumber(""), parseVnNumber("-")]).toEqual(["none", "none"]));
  it("ghi lại đúng kiểu", () => expect([formatVn(1234567.5, 1), formatVn(-12, 0)]).toEqual(["1.234.567,5", "-12"]));
});

describe("cộng lại dòng tổng", () => {
  const head = ["TT", "Địa bàn", "Số hộ", "Diện tích (ha)"];
  it("tổng đúng thì không báo, sai thì báo đúng cột", () => {
    expect(totals([head, ["1", "Xã A", "10", "1,5"], ["2", "Xã B", "20", "2,5"], ["", "Tổng cộng", "30", "4,0"]])).toEqual([]);
    expect(totals([head, ["1", "Xã A", "10", "1,5"], ["2", "Xã B", "20", "2,5"], ["", "Tổng cộng", "31", "4,0"]])).toEqual([["31", "30"]]);
  });
  it("ô Tổng gộp cột: cột số vẫn khớp", () => {
    const rows = (sum: string): Cell[][] => [head, ["1", "Xã A", "10", "1"], ["2", "Xã B", "20", "2"], [{ text: "Tổng cộng", span: 2 }, sum, "3"]];
    expect(totals(rows("30"))).toEqual([]);
    expect(totals(rows("29"))).toEqual([["29", "30"]]);
  });
  it("dòng tổng ở trên cùng", () => {
    expect(totals([head, ["", "Tổng số", "30", "3"], ["1", "Xã A", "10", "1"], ["2", "Xã B", "20", "2"]])).toEqual([]);
    expect(totals([head, ["", "Tổng số", "33", "3"], ["1", "Xã A", "10", "1"], ["2", "Xã B", "20", "2"]])).toEqual([["33", "30"]]);
  });
  it("mục I, II có dòng con: cộng dòng mẹ hoặc dòng con đều được", () => {
    const rows = (sum: string): Cell[][] => [["TT", "Nội dung", "Số người"], ["I", "Khu vực 1", "30"], ["1", "Xã A", "10"], ["2", "Xã B", "20"], ["II", "Khu vực 2", "5"], ["1", "Xã C", "5"], ["", "Tổng cộng", sum]];
    expect(totals(rows("35"))).toEqual([]);
    expect(totals(rows("70"))).toEqual([["70", "35"]]); // cộng trùng dòng mẹ và dòng con
    expect(totals(rows("36"))).toEqual([["36", "35"]]);
  });
  it("cộng từng nhóm rồi tổng cộng", () => {
    const rows = (a: string, sum: string): Cell[][] => [["TT", "Địa bàn", "Số hộ"], ["1", "A", "1"], ["2", "B", "2"], ["", "Cộng I", a], ["1", "C", "3"], ["2", "D", "4"], ["", "Cộng II", "7"], ["", "Tổng cộng", sum]];
    expect(totals(rows("3", "10"))).toEqual([]);
    expect(totals(rows("4", "10"))[0]).toEqual(["4", "3"]);
    expect(totals(rows("3", "11"))).toEqual([["11", "10"]]);
  });
  it("cho lệch do làm tròn từng dòng", () => expect(totals([["Địa bàn", "Tấn"], ["A", "1,3"], ["B", "1,3"], ["C", "1,3"], ["Tổng", "4,0"]])).toEqual([]));
  it("không xét cột tỷ lệ, cột lẫn chữ, bảng nhiều đơn vị tính, chỉ tiêu tên 'Tổng số…'", () => {
    expect(totals([["Địa bàn", "Tỷ lệ (%)"], ["A", "50"], ["B", "70"], ["Tổng", "60"]])).toEqual([]);
    expect(totals([["Địa bàn", "Số hộ"], ["A", "5"], ["B", "7 hộ"], ["C", "1"], ["Tổng", "60"]])).toEqual([]);
    expect(totals([["Chỉ tiêu", "Đơn vị tính", "Kết quả"], ["A", "ha", "5"], ["B", "hộ", "7"], ["Tổng", "", "60"]])).toEqual([]);
    expect(totals([["Chỉ tiêu", "Kết quả"], ["Tổng số hộ nghèo", "5"], ["Số hộ cận nghèo", "7"]])).toEqual([]);
  });
  it("dòng số thứ tự cột (1) (2) (3) không phải dữ liệu", () => expect(totals([head, ["(1)", "(2)", "(3)", "(4)"], ["1", "A", "10", "1"], ["2", "B", "20", "2"], ["", "Tổng", "30", "3"]])).toEqual([]));
  it("tiêu đề gộp dọc, gộp ngang", () => {
    const rows = (sum: string): Cell[][] => [
      [{ text: "TT", merge: "restart" }, { text: "Địa bàn", merge: "restart" }, { text: "Số người", span: 2 }],
      [{ text: "", merge: "continue" }, { text: "", merge: "continue" }, "Nam", "Nữ"],
      ["1", "A", "1", "2"],
      ["2", "B", "3", "4"],
      ["", "Tổng", "4", sum],
    ];
    expect(totals(rows("6"))).toEqual([]);
    expect(totals(rows("8"))).toEqual([["8", "6"]]);
    expect(checkTotals(doc(table(rows("8"))))[0].message).toContain('"Số người, Nữ"');
  });
});

describe("đơn vị tính, mốc chốt số", () => {
  const plain = [["Địa bàn", "Diện tích"], ["A", "5"], ["B", "7"]];
  it("cột diện tích không ghi đơn vị", () => {
    expect(checkUnits(doc(table(plain))).map((issue) => issue.ruleId)).toEqual(["number.unit"]);
    expect(checkUnits(doc(p("Đơn vị tính: ha"), table(plain)))).toEqual([]);
    expect(checkUnits(doc(table([["Địa bàn", "Diện tích (ha)"], ["A", "5"], ["B", "7"]])))).toEqual([]);
    expect(checkUnits(doc(table([["Địa bàn", "Số hộ"], ["A", "5"], ["B", "7"]])))).toEqual([]);
  });
  it("mốc chốt số chỉ xét báo cáo", () => {
    expect(checkCutoff(doc(p("BÁO CÁO"), table(plain))).map((issue) => issue.ruleId)).toEqual(["number.cutoff"]);
    expect(checkCutoff(doc(p("BÁO CÁO"), p("Số liệu tính đến ngày 30/6/2026."), table(plain)))).toEqual([]);
    expect(checkCutoff(doc(p("KẾ HOẠCH"), table(plain)))).toEqual([]);
  });
});

describe("lời văn khác bảng", () => {
  const rows = table([["Địa bàn", "Số hộ", "Diện tích (ha)"], ["A", "10", "1,5"], ["B", "20", "2,5"], ["Tổng", "30", "4,0"]]);
  const run = (text: string) => checkProseTotals(doc(p(text), rows)).map((issue) => [issue.actual, issue.expected]);
  it("khác tổng thì báo", () => {
    expect(run("Tổng số 32 hộ bị ảnh hưởng.")).toEqual([["32", "30"]]);
    expect(run("Tổng diện tích thiệt hại 5,0 ha.")).toEqual([["5,0", "4,0"]]);
  });
  it("đúng tổng, là số của một dòng, hoặc nói về đại lượng khác thì không báo", () => {
    expect(run("Tổng số 30 hộ bị ảnh hưởng.")).toEqual([]);
    expect(run("Tổng số 20 hộ tại xã B.")).toEqual([]);
    expect(run("Tổng số 125 hộ nghèo.")).toEqual([]);
    expect(run("Có 32 hộ bị ảnh hưởng.")).toEqual([]);
  });
});
