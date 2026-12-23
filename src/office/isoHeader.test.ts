import { isIsoLine, isoLine } from "../ooxml/isoLine";
import { writeIsoLine } from "./isoHeader";

/** Đầu trang giả: danh sách đoạn, ghi lại chữ và căn lề. */
function fakeWord(primary: string[], first?: string[]): { primary: string[]; first?: string[] } {
  const header = (texts: string[]): unknown => ({
    paragraphs: {
      load: () => undefined,
      get items() {
        return texts.map((text) => paragraph(texts, text));
      },
    },
    insertParagraph: (text: string) => {
      texts.push(text);
      return paragraph(texts, text);
    },
  });
  const paragraph = (texts: string[], text: string): unknown => {
    let now = text;
    const put = (next: string): void => {
      texts[texts.indexOf(now)] = next;
      now = next;
    };
    return { text, font: {}, insertText: put, clear: () => put(""), delete: () => texts.splice(texts.indexOf(now), 1) };
  };
  const section = { pageSetup: { load: () => undefined, differentFirstPageHeaderFooter: first !== undefined }, getHeader: (type: string) => header(type === "Primary" ? primary : (first ?? [])) };
  const context = { document: { sections: { load: () => undefined, items: [section] } }, sync: () => Promise.resolve() };
  Object.assign(globalThis, { Word: { run: (action: (c: unknown) => unknown) => Promise.resolve(action(context)) }, Office: { context: { requirements: { isSetSupported: () => true } } } });
  return { primary, first };
}

const line = isoLine({ maHieu: "QT-01", lanBanHanh: "02", ngayHieuLuc: "01/01/2027" });

describe("dòng thông tin ISO ở đầu trang", () => {
  it("chỉ nhận dòng do add-in ghi", () => {
    expect([isIsoLine(line), isIsoLine("Mã hiệu: X"), isIsoLine("2")]).toEqual([true, false, false]);
  });

  it("đặt dưới số trang, cả đầu trang của trang 1; ghi lại thì thay, bỏ thì còn nguyên số trang", async () => {
    const page = fakeWord(["2"], [""]);
    await expect(writeIsoLine(line)).resolves.toEqual({ headers: 2, firstPageUnknown: false });
    expect(page).toEqual({ primary: ["2", line], first: [line] });
    const next = line.replace("02", "03");
    await writeIsoLine(next);
    expect(page).toEqual({ primary: ["2", next], first: [next] });
    await writeIsoLine(null);
    expect(page).toEqual({ primary: ["2"], first: [""] });
    await expect(writeIsoLine(null)).resolves.toMatchObject({ headers: 0 });
  });
});
