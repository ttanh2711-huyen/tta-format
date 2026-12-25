import { buildFooterBlock } from "./footerBlock";
import { hasNguoiSoan, splitNguoiSoan } from "./nguoiSoan";
import { buildPartyFooterBlock } from "../standards/hd05/footerBlock";
import { lowerNguoiSoan } from "../office/nguoiSoan";
import { loadNguoiSoan, saveNguoiSoan } from "../settings/nguoiSoan";
import { memoryStore } from "../settings/storage";

/** Các run của đoạn chứa `text`: [chữ, có phải chỉ số dưới]. */
function runs(xml: string, text: string): Array<[string, boolean]> {
  const p = xml.match(/<w:p>[\s\S]*?<\/w:p>/gu)!.find((item) => item.includes(text))!;
  return [...p.matchAll(/<w:r>([\s\S]*?)<\/w:r>/gu)].map((m) => [/<w:t[^>]*>([^<]*)</u.exec(m[1])![1], m[1].includes('w:val="subscript"')]);
}

/** Word giả: ghi lại "đoạn:lần khớp" được đặt chỉ số dưới. */
function fakeWord(texts: readonly string[]): string[] {
  const lowered: string[] = [];
  const items = texts.map((text, i) => ({
    text,
    search: (find: string) => ({
      load: () => undefined,
      items: text.split(find).slice(1).map((_, k) => ({ font: { set subscript(on: boolean) { if (on) lowered.push(`${i}:${k}`); } } })),
    }),
  }));
  const context = { document: { body: { paragraphs: { load: () => undefined, items } } }, sync: () => Promise.resolve() };
  Object.assign(globalThis, { Word: { run: (action: (c: unknown) => unknown) => action(context) } });
  return lowered;
}

describe("chữ viết tắt người soạn hạ xuống dưới ở dòng Lưu", () => {
  it("đã có sẵn ở cuối thì hạ chữ đó, chưa có thì thêm vào trước dấu cuối dòng", () => {
    const expected = [{ text: "- Lưu: VT, CCTL" }, { text: "TTA", sub: true }, { text: "." }];
    expect(splitNguoiSoan("- Lưu: VT, CCTLTTA.", "TTA")).toEqual(expected);
    expect(splitNguoiSoan("- Lưu: VT, CCTL.", " TTA. ")).toEqual(expected);
    expect(splitNguoiSoan("- Lưu: VT, CCTLTTA (02).", "TTA")).toEqual([{ text: "- Lưu: VT, CCTL" }, { text: "TTA", sub: true }, { text: " (02)." }]);
    expect(splitNguoiSoan("- Lưu Văn phòng.", "TTA")[1]).toEqual({ text: "TTA", sub: true });
  });

  it("không nhập người soạn, hoặc không phải dòng Lưu, thì giữ nguyên", () => {
    for (const [line, name] of [["- Lưu: VT, CCTL.", ""], ["- Sở TTA;", "TTA"], ["Lưu ý: TTA", "TTA"], ["Lưu trữ TTA", ""]]) expect(splitNguoiSoan(line, name)).toEqual([{ text: line }]);
    expect(hasNguoiSoan("- Lưu: VT, TTA, CCTL.", "TTA")).toBe(false);
  });

  it("khối cuối của hai chuẩn: chỉ chữ TTA là chỉ số dưới, cỡ chữ và chữ của dòng giữ nguyên", () => {
    const common = { recipients: ["Như trên"], authority: "", positionLines: ["Chi cục trưởng"], signerName: "Nguyễn Văn A", signGapLines: 6, textWidthMm: 160, nguoiSoan: "TTA" };
    const state = buildFooterBlock({ ...common, luu: "VT, CCTL", sizes: { noiNhanTieuDe: 12, noiNhanDanhSach: 11, quyenHanChucVu: 14, hoTen: 14 } });
    const party = buildPartyFooterBlock({ ...common, luu: "VT, CCTL", drafter: "", confirmation: "", sizes: { noiNhanTu: 14, noiNhanDanhSach: 12, quyenHan: 14, chucVu: 14, hoTen: 14, kyHieuNguoiSoan: 11 } });
    for (const xml of [state, party]) {
      expect(runs(xml, "Lưu")).toEqual([["- Lưu: VT, CCTL", false], ["TTA", true], [".", false]]);
      expect(xml.match(/w:val="subscript"/gu)).toHaveLength(1);
    }
  });

  it("văn bản đang mở: hạ chỗ khớp cuối cùng của dòng Lưu, không đụng dòng khác", async () => {
    const lowered = fakeWord(["Phòng TTA họp", "- Lưu: VT, TTA-CCTLTTA."]);
    expect(await lowerNguoiSoan("TTA")).toEqual({ lines: 1, changed: 1 });
    expect(lowered).toEqual(["1:1"]);
    fakeWord(["- Lưu: VT, CCTL."]);
    expect(await lowerNguoiSoan("TTA")).toEqual({ lines: 1, changed: 0 });
  });

  it("nhớ chữ viết tắt cho lần sau, để trống thì xoá", () => {
    const store = memoryStore();
    saveNguoiSoan(store, " TTA ");
    expect(loadNguoiSoan(store)).toBe("TTA");
    saveNguoiSoan(store, " ");
    expect(loadNguoiSoan(store)).toBe("");
  });
});
