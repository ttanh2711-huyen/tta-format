import { parseAppendixLabel, toRoman } from "./appendixLabel";
import { appendixBookmarks, isPrimaryOk, pageNumberInfo, pageNumberParagraphByAppendix, planPageNumbers, readPageNumberState } from "./pageNumberHeader";

/** Tính giá trị của đoạn số trang như Word: đọc các trường lồng nhau từ XML, chỉ hỗ trợ PAGE, PAGEREF, IF và phép cộng trừ. */
function evaluate(xml: string, page: number, starts: Record<string, number>): string {
  const tokens = [...xml.matchAll(/<w:fldChar w:fldCharType="(begin|separate|end)"\/>|<w:instrText[^>]*>([^<]*)<\/w:instrText>|<w:t>([^<]*)<\/w:t>/g)].map((m): string | { code: string } => m[1] ?? { code: m[2] ?? "" });
  let at = 0;
  const field = (): string => {
    let code = "";
    let inResult = false;
    for (;;) {
      const token = tokens[at++];
      if (token === "begin") {
        const value = field();
        if (!inResult) code += value;
      } else if (token === "separate") inResult = true;
      else if (token === "end") return run(code.replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim());
      else if (typeof token === "object" && !inResult) code += token.code;
    }
  };
  const run = (code: string): string => {
    if (code === "PAGE") return String(page);
    const ref = /^PAGEREF (\S+)$/.exec(code);
    if (ref) {
      if (starts[ref[1]] === undefined) throw new Error("Bookmark not defined");
      return String(starts[ref[1]]);
    }
    const math = /^= (\d+) - (\d+) \+ 1$/.exec(code);
    if (math) return String(Number(math[1]) - Number(math[2]) + 1);
    const cond = /^IF (\d+) ([<>]) (\d+) "([^"]*)" "([^"]*)"$/.exec(code);
    if (cond) return (cond[2] === "<" ? Number(cond[1]) < Number(cond[3]) : Number(cond[1]) > Number(cond[3])) ? cond[4] : cond[5];
    throw new Error(`Mã trường lạ: ${code}`);
  };
  if (tokens[at++] !== "begin") throw new Error("Thiếu trường");
  return field();
}

const NAMES = ["TTA_PhuLuc_1", "TTA_PhuLuc_2", "TTA_PhuLuc_3"];

describe("số trang riêng cho từng phụ lục", () => {
  it("thân 4 trang, phụ lục từ trang 5, 7, 8: mỗi phụ lục bắt đầu lại từ 1", () => {
    const xml = pageNumberParagraphByAppendix(14, NAMES, false);
    const starts = { TTA_PhuLuc_1: 5, TTA_PhuLuc_2: 7, TTA_PhuLuc_3: 8 };
    expect(Array.from({ length: 10 }, (_, i) => evaluate(xml, i + 1, starts))).toEqual(["1", "2", "3", "4", "1", "2", "1", "1", "2", "3"]);
  });

  it("Word không có trang đầu khác biệt: ẩn số ở trang 1 của văn bản, phụ lục vẫn hiện từ 1", () => {
    const xml = pageNumberParagraphByAppendix(14, NAMES.slice(0, 1), true);
    expect([1, 2, 3, 4].map((page) => evaluate(xml, page, { TTA_PhuLuc_1: 3 }))).toEqual(["", "2", "1", "2"]);
  });

  it("người dùng tự đặt Bắt đầu từ 1 cho phần phụ lục: vẫn đúng ở cả thân và phụ lục", () => {
    const xml = pageNumberParagraphByAppendix(14, NAMES.slice(0, 2), false);
    expect([1, 2, 3].map((page) => evaluate(xml, page, { TTA_PhuLuc_1: 1, TTA_PhuLuc_2: 1 }))).toEqual(["1", "2", "3"]);
  });

  it("đọc lại được dấu trang, cỡ chữ, canh giữa; ghi lại khi thêm hoặc bớt phụ lục", () => {
    const state = readPageNumberState(`<w:body>${pageNumberParagraphByAppendix(14, NAMES, false)}</w:body>`);
    expect(state).toEqual({ hasPage: true, centered: true, sizePt: 14, appendices: NAMES });
    expect(isPrimaryOk(state, { sizePt: 14, hideFirst: true, appendices: NAMES })).toBe(true);
    expect(isPrimaryOk(state, { sizePt: 14, hideFirst: true, appendices: NAMES.slice(0, 2) })).toBe(false);
    const section = { differentFirst: true, primary: state, first: { hasPage: false, empty: true } };
    expect(planPageNumbers([section], { sizePt: 14, hideFirst: true })[0].writePrimary).toBe(true);
    expect(planPageNumbers([section], { sizePt: 14, hideFirst: true, appendices: NAMES })[0].writePrimary).toBe(false);
  });

  it("công thức theo phụ lục không bị coi là trường tự ẩn ở trang 1", () => {
    const wrap = (inner: string): string => `<w:body>${inner}</w:body>`;
    const read = (hide: boolean) => pageNumberInfo({ header: wrap(pageNumberParagraphByAppendix(14, NAMES.slice(0, 2), hide)), footer: "", first: "", differentFirst: false });
    expect(read(false)).toMatchObject({ firstPageShown: true, appendices: 2 });
    expect(read(true)).toMatchObject({ firstPageShown: false, appendices: 2 });
  });

  it("lọc và xếp dấu trang của add-in, bỏ dấu trang khác", () => {
    expect(appendixBookmarks(["TTA_PhuLuc_10", "TTA_PhuLuc_2", "GhiChu", "TTA_PhuLuc_x", "TTA_PhuLuc_2"])).toEqual(["TTA_PhuLuc_2", "TTA_PhuLuc_10"]);
  });
});

describe("nhãn phụ lục", () => {
  it.each([
    ["Phụ lục", { inline: false }],
    ["PHỤ LỤC I", { numeral: "I", value: 1, kind: "roman", inline: false }],
    ["Phụ lục số 2.", { numeral: "2", value: 2, kind: "arabic", inline: false }],
    ["Phụ lục IV: DANH MỤC MẪU", { numeral: "IV", value: 4, kind: "roman", inline: true }],
  ])("%s", (text, expected) => expect(parseAppendixLabel(text)).toEqual(expected));
  it("câu văn, dòng nhắc phụ lục không phải nhãn; số La Mã viết sai thì không có giá trị", () => {
    expect(parseAppendixLabel("Phụ lục I kèm theo Quyết định này")).toBeUndefined();
    expect(parseAppendixLabel("Chi tiết tại Phụ lục I.")).toBeUndefined();
    expect(parseAppendixLabel("Phụ lục IIII")).toMatchObject({ kind: "roman", value: undefined });
    expect([4, 9, 14, 40, 99].map(toRoman)).toEqual(["IV", "IX", "XIV", "XL", "XCIX"]);
  });
});
