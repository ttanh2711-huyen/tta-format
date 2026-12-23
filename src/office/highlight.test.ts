import { compareDocuments } from "../compare/soSanh";
import { highlightChanges } from "./highlight";

/** Word giả: tìm chữ không chồng nhau như ô tìm kiếm của Word, ghi lại khoảng đã tô. */
function fakeWord(texts: string[], extraHit = ""): { marked: string[] } {
  const log = { marked: [] as string[] };
  const range = (text: string, start: number, end: number): unknown => ({
    start,
    end,
    expandTo: (other: { end: number }) => range(text, start, other.end),
    font: {
      set highlightColor(_: string) {
        log.marked.push(text.slice(start, end));
      },
    },
  });
  const items = texts.map((text) => ({
    text,
    search: (piece: string) => {
      const found: unknown[] = [];
      for (let at = text.indexOf(piece); at >= 0; at = text.indexOf(piece, at + piece.length)) found.push(range(text, at, at + piece.length));
      if (piece === extraHit) found.push(range(text, 0, 1));
      return { items: found, load: () => undefined };
    },
  }));
  const context = { document: { body: { paragraphs: { items, load: () => undefined } } }, sync: () => Promise.resolve() };
  (globalThis as unknown as { Word: unknown }).Word = { run: (action: (c: unknown) => unknown) => Promise.resolve(action(context)) };
  return log;
}

const list = (...texts: string[]) => texts.map((text, index) => ({ index, text }));

describe("tô vàng phần thêm, sửa", () => {
  it("tô đúng chữ, đúng lần xuất hiện, cả đoạn mới; phần giữ nguyên không tô", async () => {
    const after = ["Giao Phòng A và Phòng A.", "Số 31/2020/NĐ-CP mới ban hành.", "Đoạn thêm mới."];
    const changes = compareDocuments(list("Giao Phòng A và Phòng B.", "Số 30/2020/NĐ-CP mới ban hành."), list(...after));
    const log = fakeWord([after[0], after[1].replace("-", "\u001e"), after[2]]);
    await expect(highlightChanges(changes)).resolves.toEqual({ done: 3, uncertain: [] });
    expect(log.marked).toEqual(["A", "31/2020/NĐ\u001eCP", "Đoạn thêm mới."]);
  });

  it("không chắc thì không tô: đoạn vừa bị sửa tiếp, hoặc Word tìm ra số chỗ khác", async () => {
    const changes = compareDocuments(list("Một hai ba bốn."), list("Một hai ba năm."));
    let log = fakeWord(["Một hai ba năm sáu."]);
    expect((await highlightChanges(changes)).uncertain).toEqual(changes);
    expect(log.marked).toEqual([]);
    log = fakeWord(["Một hai ba năm."], "năm");
    expect((await highlightChanges(changes)).uncertain).toEqual(changes);
    expect(log.marked).toEqual([]);
  });
});
