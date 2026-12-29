import type { CheckDocument, CheckParagraph, Issue } from "../../checker/types";
import { applyFix } from "../../checker/fixes";
import { checkPartyHeaderFooter } from "./checks";
import { HD05 } from "./profile";

interface P {
  text: string;
  cell?: [row: number, col: number];
  table?: number;
}

const doc = (paragraphs: P[]): CheckDocument => ({
  pages: [],
  paragraphs: paragraphs.map((p, index): CheckParagraph => ({
    index,
    inTable: p.cell !== undefined,
    ...(p.cell ? { table: { index: p.table ?? 0, row: p.cell[0], col: p.cell[1] } } : {}),
    resolved: { kind: "paragraph", text: p.text, italic: true, sizePt: 14 },
  })),
});

const run = (d: CheckDocument): Issue[] => checkPartyHeaderFooter(d, HD05);
const only = (d: CheckDocument, ruleId: string): Issue[] => run(d).filter((i) => i.ruleId === ruleId);
const fix = (d: CheckDocument, ruleId: string): CheckDocument => only(d, ruleId).reduce((acc, i) => applyFix(acc, i.fix!), d);
const texts = (d: CheckDocument): string[] => d.paragraphs.map((p) => p.resolved.text);

describe("công văn của Đảng", () => {
  it('"V/v" đổi thành "về việc"', () => {
    for (const text of ["V/v đăng ký học", "V/v: đăng ký học"]) {
      const d = doc([{ text, cell: [2, 0] }]);
      expect(texts(fix(d, "header.vv.prefix"))).toEqual(["về việc đăng ký học"]);
    }
    expect(only(doc([{ text: "về việc đăng ký học", cell: [2, 0] }]), "header.vv.prefix")).toEqual([]);
  });

  it('mọi nơi nhận của "Kính gửi" kết thúc bằng ";", kể cả nơi cuối', () => {
    const d = doc([{ text: "Kính gửi:", cell: [3, 0] }, { text: "- Đảng uỷ phường A;", cell: [3, 1] }, { text: "- Trung tâm Chính trị phường A.", cell: [3, 1] }, { text: "Nội dung." }]);
    expect(only(d, "header.kinhGui.punctuation")).toHaveLength(1);
    expect(texts(fix(d, "header.kinhGui.punctuation"))[2]).toBe("- Trung tâm Chính trị phường A;");
  });

  it('một nơi nhận, hoặc dòng "- Căn cứ" sau "Kính trình" thì không xét', () => {
    expect(only(doc([{ text: "Kính gửi:", cell: [3, 0] }, { text: "Ban Tổ chức Tỉnh uỷ", cell: [3, 1] }]), "header.kinhGui.punctuation")).toEqual([]);
    const trinh = doc([{ text: "Kính trình:" }, { text: "- Ban Thường vụ;" }, { text: "- Thường trực;" }, { text: "- Căn cứ Điều lệ Đảng." }]);
    expect(only(trinh, "header.kinhGui.punctuation")).toEqual([]);
  });

  it('phó bí thư chi bộ ghi "KT. BÍ THƯ": sửa thành "T/M CHI BỘ", không đòi "K/T" hay bỏ đậm', () => {
    const d = doc([
      { text: "ĐẢNG BỘ PHƯỜNG A", cell: [0, 0] },
      { text: "CHI BỘ VĂN PHÒNG", cell: [0, 0] },
      { text: "*", cell: [0, 0] },
      { text: "ĐẢNG CỘNG SẢN VIỆT NAM", cell: [0, 1] },
      { text: "Nơi nhận:", cell: [0, 0], table: 1 },
      { text: "KT. BÍ THƯ", cell: [0, 1], table: 1 },
      { text: "PHÓ BÍ THƯ", cell: [0, 1], table: 1 },
      { text: "Trần Thị Bình", cell: [0, 1], table: 1 },
    ]);
    const footer = run(d).filter((i) => /^footer\.(quyenHan|chucVu\.bold)/u.test(i.ruleId));
    expect(footer.map((i) => i.ruleId)).toEqual(["footer.quyenHan.thayMat"]);
    expect(texts(fix(d, "footer.quyenHan.thayMat"))[5]).toBe("T/M CHI BỘ");
  });
});
