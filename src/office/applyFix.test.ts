import type { Fix } from "../checker/types";
import { applyFixes } from "./applyFix";

/**
 * Word giả chỉ có danh sách đoạn, tìm chữ, thay chữ và thêm đoạn: kiểm tra thứ tự áp các cách sửa làm thay đổi số đoạn. Hành vi của
 * Word thật (định dạng của đoạn mới) phải thử tay, xem docs/test-matrix.md.
 */
function fakeWord(texts: readonly string[]): { texts: () => string[]; bold: () => Array<boolean | undefined> } {
  interface Item { text: string; font: { bold?: boolean } }
  const items: Item[] = texts.map((text) => ({ text, font: {} }));
  const wrap = (item: Item) => ({
    get text() { return item.text; },
    font: item.font,
    search: (find: string) => ({
      load: () => undefined,
      items: item.text.includes(find)
        ? [{
            insertText: (replacement: string) => {
              const [first, ...rest] = item.text.replace(find, replacement).split("\n");
              item.text = first;
              items.splice(items.indexOf(item) + 1, 0, ...rest.map((text) => ({ text, font: {} })));
            },
          }]
        : [],
    }),
    insertParagraph: (text: string) => {
      const added: Item = { text, font: {} };
      items.splice(items.indexOf(item) + 1, 0, added);
      return added;
    },
  });
  const body = { get paragraphs() { return { load: () => undefined, items: items.map(wrap) }; } };
  const context = { document: { body, sections: { load: () => undefined, items: [] } }, sync: () => Promise.resolve() };
  Object.assign(globalThis, { Word: { run: (action: (c: unknown) => unknown) => action(context) }, Office: { context: { requirements: { isSetSupported: () => false } } } });
  return { texts: () => items.map((item) => item.text), bold: () => items.map((item) => item.font.bold) };
}

const split = (index: number, name: string): Fix => ({ kind: "split", index, find: `${name}: `, replacement: name, label: "tách" });

describe("applyFixes với cách sửa làm thay đổi số đoạn", () => {
  it("tách nhiều đoạn, thêm đoạn và sửa chữ cùng lượt: chỗ nào vào đúng chỗ đó", async () => {
    const word = fakeWord(["Trích yếu", "1. Một: nội dung một", "2. Hai: nội dung hai", "3. Ba:"]);
    const result = await applyFixes([
      { kind: "edits", index: 3, edits: [{ find: "3. Ba:", replacement: "3. Ba" }], label: "bỏ dấu" },
      { kind: "font", index: 3, bold: true, label: "đậm" },
      split(1, "Một"),
      split(2, "Hai"),
      { kind: "insertAfter", index: 0, text: "-----", align: "center", label: "thêm" },
    ]);
    expect(word.texts()).toEqual(["Trích yếu", "-----", "1. Một", "nội dung một", "2. Hai", "nội dung hai", "3. Ba"]);
    expect(word.bold()[6]).toBe(true);
    expect(result).toEqual({ applied: 5, skipped: [] });
  });

  it("không còn chữ cần tách hoặc không còn đoạn: báo một lần, không đụng đoạn khác", async () => {
    const word = fakeWord(["1. Một", "2. Hai"]);
    const result = await applyFixes([split(0, "Một"), split(9, "Chín")]);
    expect(word.texts()).toEqual(["1. Một", "2. Hai"]);
    expect(result.applied).toBe(0);
    expect(result.skipped).toHaveLength(2);
  });
});

describe("nhiều cách sửa ghi lại cùng một đoạn bằng OOXML", () => {
  it("nối tiếp nhau trên một bản, đoạn chỉ ghi lại một lần", async () => {
    const written: string[] = [];
    const ooxml = '<w:document><w:body><w:p><w:r><w:t>Triển khai Quyết định số 12/QĐ-UBND</w:t></w:r></w:p></w:body></w:document>';
    const item = { text: "", getOoxml: () => ({ value: ooxml }), getRange: () => ({ insertOoxml: (xml: string) => written.push(xml) }) };
    const context = { document: { body: { paragraphs: { load: () => undefined, items: [item] } }, sections: { load: () => undefined, items: [] } }, sync: () => Promise.resolve() };
    Object.assign(globalThis, { Word: { run: (action: (c: unknown) => unknown) => action(context) }, Office: { context: { requirements: { isSetSupported: () => false } } } });
    const result = await applyFixes([{ kind: "noBreak", index: 0, label: "liền" }, { kind: "titleLine", index: 0, lengthMm: 40, sizePt: 14, label: "kẻ" }]);
    expect(result).toEqual({ applied: 2, skipped: [] });
    expect(written).toHaveLength(1);
    expect(written[0]).toContain("<w:noBreakHyphen/>");
    expect(written[0]).toContain('prst="line"');
  });
});
