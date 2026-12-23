import AdmZip from "adm-zip";
import { buildAllCopies, buildCopy, checkTemplate, copyName, parseList, templateFields, type MergeList } from "./tronThu";

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);
const list = (text: string): MergeList => {
  const parsed = parseList(text);
  if ("error" in parsed) throw new Error(parsed.error);
  return parsed;
};
const p = (...texts: string[]): string => `<w:p><w:pPr/>${texts.map((t) => `<w:r><w:rPr><w:b/></w:rPr><w:t>${t}</w:t></w:r>`).join("")}</w:p>`;
const doc = (...paragraphs: string[]) => [
  { name: "[Content_Types].xml", data: encode("<Types/>") },
  { name: "word/document.xml", data: encode(`<w:document><w:body><w:tbl/>${paragraphs.join("")}</w:body></w:document>`) },
  { name: "word/header1.xml", data: encode(`<w:hdr>${p("{{Mã}}")}</w:hdr>`) },
];
const textOf = (docx: Uint8Array, part = "word/document.xml"): string => new AdmZip(Buffer.from(docx)).readAsText(part).replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "").trim();

describe("danh sách", () => {
  it("báo lỗi dễ sửa: trống, chưa có dòng, cột không tên, trùng tên, quá dài", () => {
    for (const text of ["", "Tên", "Tên\t\nA\tB", "Tên\ttên \nA\tB", `Tên\n${"A\n".repeat(301)}`]) expect(parseList(text)).toHaveProperty("error");
    expect(parseList("Tên xã\tHạn\nA\t1")).toEqual({ fields: ["Tên xã", "Hạn"], rows: [["A", "1"]] });
  });
});

describe("tạo hàng loạt", () => {
  const parts = doc(p("Kính gửi: {{Tên", " xã}} và {", "{ tên  XÃ }}; hạn {{Hạn}}."), p("Không đổi {{"), p("}} giữ nguyên"));

  it("tìm trường bị Word cắt mảnh, không phân biệt hoa thường; không ghép qua hai đoạn", () => {
    expect(templateFields(parts)).toEqual(["Tên xã", "Hạn", "Mã"]);
    expect(checkTemplate(parts, list("Tên xã\tGhi chú\tMã\nA\t\t\nB\tx\t2"))).toEqual({ used: ["Tên xã", "Mã"], unknown: ["Hạn"], unused: ["Ghi chú"], blanks: [{ row: 1, field: "Mã" }] });
  });

  it("thay đúng chữ, giữ định dạng, ghi ký tự đặc biệt an toàn; ô trống thành […]", () => {
    const data = list("Tên xã\tHạn\tMã\nXã A & <B> $1\t\t7");
    const copy = buildCopy(parts, data, 0);
    expect(textOf(copy)).toBe("Kính gửi: Xã A &amp; &lt;B&gt; $1 và Xã A &amp; &lt;B&gt; $1; hạn [… Hạn].\nKhông đổi {{\n}} giữ nguyên");
    expect(textOf(copy, "word/header1.xml")).toBe("7");
    const xml = new AdmZip(Buffer.from(copy)).readAsText("word/document.xml");
    expect(xml.match(/<w:rPr><w:b\/><\/w:rPr>/g)).toHaveLength(5);
    // Mẫu gốc không bị sửa.
    expect(templateFields(parts)).toContain("Hạn");
  });

  it("mỗi dòng một tệp, tên tệp an toàn và không trùng", () => {
    const zip = new AdmZip(Buffer.from(buildAllCopies(parts, list(`Tên xã\tHạn\tMã\n${Array.from({ length: 10 }, () => "Xã A/B: 1.\t1\t2").join("\n")}`), "Tên xã")));
    const names = zip.getEntries().map((e) => e.entryName);
    expect(names).toHaveLength(10);
    expect(names[0]).toBe("01 - Xã AB 1.docx");
    expect(new Set(names).size).toBe(10);
    expect(textOf(zip.getEntries()[9].getData())).toContain("Kính gửi: Xã A/B: 1.");
    expect(copyName(4, 5, "  ")).toBe("5.docx");
  });
});
