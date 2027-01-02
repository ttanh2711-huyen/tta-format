import { rewriteCleanup } from "../ooxml/cleanupRewrite";
import { ND30 } from "../standards/nd30/profile";
import { cleanupBlocks, planCleanup, type CleanupItem } from "./cleanup";
import { change, letter, report } from "./testDocs";
import type { CheckDocument, CheckParagraph } from "./types";

const LONG = "Đơn vị đã tổ chức kiểm tra hiện trạng các tuyến đê trên địa bàn và ghi nhận";

const p = (text: string, extra: Partial<CheckParagraph["resolved"]> = {}): CheckParagraph => ({ index: 0, inTable: false, resolved: { kind: "paragraph", text, align: "both", ...extra } });

/** Văn bản mẫu với một loạt đoạn dán chèn vào sau đoạn nội dung đầu tiên. */
function withBody(...inserted: CheckParagraph[]): CheckDocument {
  const doc = report();
  const at = doc.paragraphs.findIndex((x) => /^Trong quý I/u.test(x.resolved.text));
  const all = [...doc.paragraphs.slice(0, at + 1), ...inserted, ...doc.paragraphs.slice(at + 1)];
  return { ...doc, paragraphs: all.map((item, index) => ({ ...item, index })), tables: undefined };
}

const kinds = (items: readonly CleanupItem[]): string[] => items.map((item) => item.kind);

describe("rà văn bản dán", () => {
  it("văn bản đúng không có đề xuất nào", () => {
    expect(planCleanup(report(), ND30)).toEqual([]);
    expect(planCleanup(letter(), ND30)).toEqual([]);
  });

  it("câu bị ngắt thành nhiều đoạn, dòng trống, thụt đầu dòng, Shift+Enter", () => {
    const doc = withBody(p(LONG), p("một số vị trí sạt lở cần được gia cố trước mùa mưa lũ."), p(""), p("    Đề nghị các phường rà soát."), p("Các xã tổng hợp danh sách\nhộ bị ảnh hưởng.", { softBreak: true, breakLines: ["Các xã tổng hợp danh sách", "hộ bị ảnh hưởng."] }));
    const items = planCleanup(doc, ND30);
    expect(kinds(items).sort()).toEqual(["blank", "indent", "merge", "softBreak"]);
    const merge = items.find((item) => item.kind === "merge")!;
    expect(merge.end - merge.index).toBe(1);
    expect(merge.after.endsWith("trước mùa mưa lũ.")).toBe(true);
    expect(items.find((item) => item.kind === "softBreak")!.breaks).toEqual([0]);
    const blocks = cleanupBlocks(items);
    expect(blocks.map((b) => b.index)).toEqual([...blocks.map((b) => b.index)].sort((a, b) => b - a));
    expect(blocks).toHaveLength(4);
  });

  it("không gộp điểm, khoản, đề mục, đoạn đã hết câu", () => {
    expect(planCleanup(withBody(p(LONG), p("a) kiểm tra cống, bọng.")), ND30)).toEqual([]);
    expect(planCleanup(withBody(p(`${LONG}.`), p("một số vị trí.")), ND30)).toEqual([]);
    expect(planCleanup(withBody(p("Nội dung gồm"), p("các việc sau đây.")), ND30)).toEqual([]);
  });

  it("đoạn phông cũ chỉ đề xuất chuyển mã", () => {
    const doc = change(report(), /^Trong quý I/u, { text: "    \u00a7\u00acn v\u00de", legacyFonts: [".VnTime"], unicodeText: "    Đơn vị" });
    expect(kinds(planCleanup(doc, ND30))).toEqual(["legacy"]);
  });
});

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const pkg = (body: string): string => `<pkg ${W}><w:document><w:body>${body}</w:body></w:document></pkg>`;
const run = (text: string): string => `<w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;

describe("ghi lại đoạn khi dọn", () => {
  it("gộp đoạn, giữ định dạng chữ; đoạn thừa Word thêm ở cuối giữ nguyên", () => {
    const xml = pkg(`<w:p><w:pPr><w:jc w:val="both"/></w:pPr>${run("đầu câu")}</w:p><w:p>${run("  cuối câu.")}</w:p><w:p/>`);
    const out = rewriteCleanup(xml, { index: 4, end: 5, breaks: [[], []], indent: false });
    expect(out.changed).toBe(1);
    expect(out.xml).toBe(pkg(`<w:p><w:pPr><w:jc w:val="both"/></w:pPr>${run("đầu câu")}<w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve"> </w:t></w:r>${run("cuối câu.")}</w:p><w:p/>`));
  });

  it("thay Shift+Enter bằng dấu cách, bỏ tab đầu dòng và đặt thụt 1 cm", () => {
    const xml = pkg(`<w:p><w:pPr><w:tabs><w:tab w:val="left" w:pos="100"/></w:tabs><w:jc w:val="both"/></w:pPr><w:r><w:tab/><w:t>  Một</w:t><w:br/><w:t>hai</w:t><w:br/><w:t>ba</w:t><w:br w:type="page"/></w:r></w:p>`);
    const out = rewriteCleanup(xml, { index: 0, end: 0, breaks: [[1]], indent: true }).xml;
    expect(out).toContain('<w:tabs><w:tab w:val="left" w:pos="100"/></w:tabs><w:ind w:firstLine="567"/><w:jc w:val="both"/>');
    expect(out).toContain('<w:r><w:t xml:space="preserve">Một</w:t><w:br/><w:t>hai</w:t><w:t xml:space="preserve"> </w:t><w:t>ba</w:t><w:br w:type="page"/></w:r>');
  });

  it("thiếu đoạn hoặc có bảng thì không đụng", () => {
    expect(rewriteCleanup(pkg("<w:p/>"), { index: 0, end: 1, breaks: [[], []], indent: false }).changed).toBe(0);
  });
});
