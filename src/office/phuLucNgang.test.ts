import { mmToPt } from "../standards/units";
import { appendAppendix } from "./insertExtras";
import { applyPageNumbers, planPageNumberDocument } from "./pageNumber";
import { applyPageSetup, checkPageSetup } from "./pageSetup";
import { applyTableLayout } from "./tableLayout";
import * as reader from "./readDocument";
import { buildCheckDocument } from "../checker/documentModel";
import { parseStyleTable } from "../ooxml/styleResolver";
import { extractDocModel } from "../rules/docModel";

/** Word giả lập tối thiểu: phần, thiết lập trang, header, đoạn, dấu trang. Chỉ kiểm chuỗi lệnh; Word thật thử theo docs/test-matrix.md. */
type Setup = Record<string, unknown> & { pageWidth: number; pageHeight: number };
interface FakePara { text: string; style: string; isListItem: boolean; listItem: { listString: string; load: () => void }; tableNestingLevel: number; delete: () => void; getRange: () => { insertBookmark: (name: string) => void }; [key: string]: unknown }

const A4 = { short: mmToPt(210), long: mmToPt(297) };

function world(options: { sections: boolean[]; paragraphs: string[]; sets?: (set: string, version: string) => boolean }) {
  const log: string[] = [];
  const marks = new Map<string, FakePara>();
  const paras: FakePara[] = [];
  const para = (text: string, list = ""): FakePara => {
    const self: FakePara = {
      text, style: "", isListItem: list !== "", listItem: { listString: list, load: () => undefined }, tableNestingLevel: 0,
      delete: () => void paras.splice(paras.indexOf(self), 1),
      getRange: () => ({ insertBookmark: (name) => void marks.set(name, self) }),
    };
    return self;
  };
  paras.push(...options.paragraphs.map((text) => para(text)));
  const section = (wide: boolean, start: number) => {
    const setup: Setup = { pageWidth: wide ? A4.long : A4.short, pageHeight: wide ? A4.short : A4.long, differentFirstPageHeaderFooter: false };
    const pageSetup = {
      ...setup,
      load: () => undefined,
      set(values: Record<string, unknown>) {
        Object.assign(pageSetup, values);
        if (values.orientation) Object.assign(pageSetup, values.orientation === "Landscape" ? { pageWidth: A4.long, pageHeight: A4.short } : { pageWidth: A4.short, pageHeight: A4.long });
      },
    };
    const header = () => {
      const self = { xml: "<w:body><w:p/></w:body>", text: "", load: () => undefined, clear: () => void (self.xml = "<w:body><w:p/></w:body>"), getOoxml: () => ({ value: self.xml }), insertOoxml: (xml: string) => void (self.xml = xml), paragraphs: { load: () => undefined, items: [] as unknown[] } };
      return self;
    };
    const headers: Record<string, ReturnType<typeof header>> = { Primary: header(), FirstPage: header() };
    return { pageSetup, headers, getHeader: (kind: string) => headers[kind], body: { get paragraphs() { return { load: () => undefined, items: paras.slice(start) }; } } };
  };
  const sections = options.sections.map((wide) => section(wide, 0));
  const body = {
    get paragraphs() { return { load: () => undefined, items: [...paras] }; },
    getRange: () => ({ getBookmarks: () => ({ value: [...marks.keys()] }) }),
    insertBreak: (kind: string, where: string) => { log.push(`break ${kind} ${where}`); sections.push(section(sections[sections.length - 1].pageSetup.pageWidth > A4.short + 1, paras.length)); paras.push(para("")); },
    insertOoxml: (xml: string) => {
      log.push(xml.includes("<w:pageBreakBefore/>") ? "phụ lục, ngắt trang" : "phụ lục, không ngắt trang");
      for (const m of (/<w:body>([\s\S]*?)<\/w:body>/.exec(xml)?.[1] ?? "").matchAll(/<w:p>([\s\S]*?)<\/w:p>/g)) paras.push(para([...m[1].matchAll(/<w:t[^>]*>([^<]*)/g)].map((t) => t[1]).join(""), m[1].includes("<w:numPr>") ? "Phụ lục I" : ""));
    },
  };
  const context = { document: { body, sections: { load: () => undefined, get items() { return [...sections]; } }, deleteBookmark: (name: string) => void marks.delete(name) }, sync: () => Promise.resolve() };
  Object.assign(globalThis, { Word: { run: (fn: (c: unknown) => unknown) => Promise.resolve(fn(context)) }, Office: { context: { requirements: { isSetSupported: options.sets ?? (() => true) } } } });
  return { log, marks, paras, sections };
}

const PAGE = { paperSize: "A4" as const, orientation: "Portrait" as const, marginsMm: { top: 20, bottom: 25, left: 30, right: 15 }, headerDistanceMm: 12.5, footerDistanceMm: 10, mirrorMargins: false };
const NUMBER = { sizePt: 14, hideFirst: true };
const appendix = { count: () => Promise.resolve(0), matches: (p: { text: string }) => p.text === "BIỂU MẪU", build: (_: number, broken: boolean) => ({ bodyXml: `<w:p><w:pPr>${broken ? "" : "<w:pageBreakBefore/>"}<w:numPr></w:numPr></w:pPr></w:p><w:p><w:r><w:t>BIỂU MẪU</w:t></w:r></w:p>`, numberingXml: "" }) };

describe("thiết lập trang giữ nguyên trang ngang", () => {
  it("phần dọc đặt dọc, phần ngang giữ ngang và lề xoay theo: lề đóng gáy (trái) thành lề trên", async () => {
    const { sections } = world({ sections: [false, true], paragraphs: ["Thân"] });
    const result = await applyPageSetup(PAGE);
    expect(result).toMatchObject({ sections: 2, landscape: 1, mismatches: [] });
    const margins = (i: number) => ["topMargin", "rightMargin", "bottomMargin", "leftMargin"].map((key) => Math.round((sections[i].pageSetup as unknown as Record<string, number>)[key] / mmToPt(1)));
    expect(sections.map((s) => s.pageSetup.pageWidth > s.pageSetup.pageHeight)).toEqual([false, true]);
    expect(margins(0)).toEqual([20, 15, 25, 30]);
    expect(margins(1)).toEqual([30, 20, 15, 25]);
    expect((await checkPageSetup(PAGE)).mismatches).toEqual([]);
  });
});

describe("chèn phụ lục", () => {
  it("trang ngang: thêm ngắt phần, xoay riêng phần mới, bỏ đoạn trống đầu, đánh số trang riêng", async () => {
    const w = world({ sections: [false], paragraphs: ["Thân văn bản"] });
    const result = await appendAppendix({ ...appendix, landscape: true, page: PAGE, pageNumber: NUMBER });
    expect(result.verified).toBe(true);
    expect(result.note).toContain("bắt đầu lại từ 1");
    expect(w.log).toEqual(["break SectionNext End", "phụ lục, không ngắt trang"]);
    expect(w.sections.map((s) => s.pageSetup.pageWidth > s.pageSetup.pageHeight)).toEqual([false, true]);
    expect(w.paras.map((p) => p.text)).toEqual(["Thân văn bản", "", "BIỂU MẪU"]);
    expect(w.paras[1].isListItem).toBe(true);
    expect([...w.marks.keys()]).toEqual(["TTA_PhuLuc_1"]);
    expect(w.marks.get("TTA_PhuLuc_1")).toBe(w.paras[1]);
    for (const s of w.sections) expect(s.headers.Primary.xml).toContain("PAGEREF TTA_PhuLuc_1");
  });

  it("trang dọc nối tiếp trang dọc: không thêm ngắt phần, không bật số trang riêng thì header giữ nguyên", async () => {
    const w = world({ sections: [false], paragraphs: ["Thân"] });
    await appendAppendix({ ...appendix, page: PAGE });
    expect(w.log).toEqual(["phụ lục, ngắt trang"]);
    expect(w.sections[0].headers.Primary.xml).not.toContain("PAGE");
  });

  it("Word không có API thiết lập trang: báo cách làm tay trước khi đụng tài liệu", async () => {
    const w = world({ sections: [false], paragraphs: ["Thân"], sets: (set) => set === "WordApi" });
    await expect(appendAppendix({ ...appendix, landscape: true, page: PAGE })).rejects.toThrow("Orientation");
    expect(w.log).toEqual([]);
  });
});

describe("đánh số trang riêng cho phụ lục đang có", () => {
  it("đặt lại dấu trang theo thứ tự, bỏ dấu cũ, chạy lại không ghi thêm, đánh số thường sau đó vẫn giữ", async () => {
    const w = world({ sections: [false], paragraphs: ["Tại Phụ lục I kèm theo", "Phụ lục I", "MẪU", "PHỤ LỤC II", "MẪU"] });
    w.marks.set("TTA_PhuLuc_7", w.paras[0]);
    w.marks.set("GhiChu", w.paras[0]);
    expect(await applyPageNumbers(NUMBER, { markAppendices: true })).toMatchObject({ appendices: 2, changed: 1, problems: [] });
    expect([...w.marks.keys()].sort()).toEqual(["GhiChu", "TTA_PhuLuc_1", "TTA_PhuLuc_2"]);
    expect(w.marks.get("TTA_PhuLuc_2")!.text).toBe("PHỤ LỤC II");
    expect(await applyPageNumbers(NUMBER)).toMatchObject({ appendices: 2, changed: 0, problems: [] });
    expect((await planPageNumberDocument(NUMBER))[0].writePrimary).toBe(false);
    // Xoá phụ lục cuối: công thức cũ trỏ tới dấu trang không còn, lần đánh số sau ghi lại.
    w.marks.delete("TTA_PhuLuc_2");
    expect((await planPageNumberDocument(NUMBER))[0].writePrimary).toBe(true);
  });

  it("không có phụ lục hoặc Word cũ: báo rõ, không đụng header", async () => {
    const none = world({ sections: [false], paragraphs: ["Chỉ có thân"] });
    expect((await applyPageNumbers(NUMBER, { markAppendices: true })).problems[0]).toContain("không thấy phụ lục");
    expect(none.sections[0].headers.Primary.xml).not.toContain("PAGE");
    world({ sections: [false], paragraphs: ["Phụ lục"], sets: (set, version) => set === "WordApi" && version !== "1.4" });
    expect((await applyPageNumbers(NUMBER, { markAppendices: true })).problems[0]).toContain("Start at 1");
  });
});

describe("trình bày bảng", () => {
  const cell = (text: string, bold = false): string => `<w:tc><w:p><w:r>${bold ? "<w:rPr><w:b/></w:rPr>" : ""}<w:t>${text}</w:t></w:r></w:p></w:tc>`;
  const xml = `<w:document><w:body><w:p><w:r><w:t>Mở đầu</w:t></w:r></w:p><w:tbl><w:tblPr/>${[["STT", "Tên", "Số hộ"], ["1", "Mẫu A", "12"], ["2", "Mẫu B", "8"]].map((r) => `<w:tr>${r.map((t) => cell(t)).join("")}</w:tr>`).join("")}</w:tbl></w:body></w:document>`;

  function tableWorld(style: { isNullObject: boolean; type: string } | undefined) {
    jest.spyOn(reader, "readCheckDocument").mockResolvedValue(buildCheckDocument(extractDocModel({ documentXml: xml }), parseStyleTable(""), []));
    const table = { headerRowCount: 0, style: "Lưới", load: () => undefined };
    const items = Array.from({ length: 10 }, () => ({ font: { bold: false }, alignment: "Left", parentTable: table }));
    const tableStyle = { allowBreakAcrossPage: true, load: () => undefined };
    const context = { document: { body: { paragraphs: { load: () => undefined, items } }, getStyles: () => ({ getByNameOrNullObject: () => ({ load: () => undefined, tableStyle, ...(style ?? { isNullObject: true, type: "" }) }) }) }, sync: () => Promise.resolve() };
    Object.assign(globalThis, { Word: { run: (fn: (c: unknown) => unknown) => Promise.resolve(fn(context)) }, Office: { context: { requirements: { isSetSupported: () => true } } } });
    return { table, items, tableStyle };
  }
  afterEach(() => jest.restoreAllMocks());

  it("lặp tiêu đề, tiêu đề đậm giữa, số canh phải, không cắt đôi hàng qua kiểu bảng", async () => {
    const w = tableWorld({ isNullObject: false, type: "Table" });
    const result = await applyTableLayout({ header: true, numbers: true, keepRows: true });
    expect(result).toEqual({ kind: "ok", text: "Đã trình bày 1 bảng: lặp hàng tiêu đề, canh phải cột số (1 bảng có cột số), không cắt đôi hàng." });
    expect(w.table.headerRowCount).toBe(1);
    expect(w.tableStyle.allowBreakAcrossPage).toBe(false);
    expect(w.items.map((p) => p.alignment)).toEqual(["Left", "Centered", "Centered", "Centered", "Left", "Left", "Right", "Left", "Left", "Right"]);
  });

  it("kiểu bảng không dùng được: nói rõ và chỉ cách làm tay, các việc khác vẫn xong", async () => {
    const w = tableWorld(undefined);
    const result = await applyTableLayout({ header: true, numbers: false, keepRows: true });
    expect(result.kind).toBe("warning");
    expect(result.text).toContain("Allow row to break across pages");
    expect(w.table.headerRowCount).toBe(1);
  });
});
