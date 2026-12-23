import { isCirculationNote, writeFirstPageMark } from "./firstPageMark";

/** Đầu trang riêng của trang 1, giả lập bằng danh sách chữ. */
function fake(texts: string[], options: { different?: boolean; distance?: number; supported?: boolean } = {}): { texts: string[]; setup: { differentFirstPageHeaderFooter: boolean } } {
  const paragraph = (index: number) => ({ text: texts[index], font: {}, insertText: (text: string) => void (texts[index] = text) });
  const header = {
    paragraphs: { load: () => undefined, get items() { return texts.map((_, i) => paragraph(i)); } },
    insertParagraph: (text: string) => { texts.unshift(text); return paragraph(0); },
    load: () => undefined,
    get text() { return texts.join("\n"); },
  };
  const setup = { load: () => undefined, differentFirstPageHeaderFooter: options.different ?? false, headerDistance: ((options.distance ?? 10) * 72) / 25.4 };
  const context = { document: { sections: { getFirst: () => ({ pageSetup: setup, getHeader: () => header }) } }, sync: () => Promise.resolve() };
  Object.assign(globalThis, { Word: { run: (action: (c: unknown) => unknown) => Promise.resolve(action(context)) }, Office: { context: { requirements: { isSetSupported: () => options.supported ?? true } } } });
  return { texts, setup };
}

describe("chỉ dẫn ở góc phải trang đầu", () => {
  it("bật trang đầu khác biệt, ghi in hoa; ghi lại thì thay, giữ dòng khác", async () => {
    const page = fake([""]);
    await expect(writeFirstPageMark("tài liệu  hội nghị", 12)).resolves.toMatchObject({ verified: true });
    expect(page.texts).toEqual(["TÀI LIỆU HỘI NGHỊ"]);
    expect(page.setup.differentFirstPageHeaderFooter).toBe(true);
    await writeFirstPageMark("Xem xong trả lại", 12);
    expect(page.texts).toEqual(["XEM XONG TRẢ LẠI"]);
    const other = fake(["Mã hiệu: X"], { different: true });
    await writeFirstPageMark("TÀI LIỆU THU HỒI", 12);
    expect(other.texts).toEqual(["TÀI LIỆU THU HỒI", "Mã hiệu: X"]);
  });
  it("đầu trang không cách mép 10 mm, chữ trống, Word không hỗ trợ: báo", async () => {
    fake([""], { distance: 12.7 });
    expect((await writeFirstPageMark("LƯU HÀNH NỘI BỘ", 12)).note).toContain("13 mm");
    await expect(writeFirstPageMark(" ", 12)).resolves.toMatchObject({ verified: false });
    fake([""], { supported: false });
    expect((await writeFirstPageMark("LƯU HÀNH NỘI BỘ", 12)).note).toContain("Different First Page");
    expect([isCirculationNote("Tài liệu hội nghị"), isCirculationNote("Báo cáo")]).toEqual([true, false]);
  });
});
