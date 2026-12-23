import AdmZip from "adm-zip";
import { readDocxXml } from "../ooxml/unzip";
import { zipStore } from "../ooxml/zipStore";
import { extractDocModel } from "../rules/docModel";
import { changeRows, compareDocuments, diffWords, textParagraphs, type TextParagraph } from "./soSanh";
import { alignText, planSearch } from "./timChu";

const list = (...texts: string[]): TextParagraph[] => texts.map((text, index) => ({ index, text }));
const marked = (after: string, spans: Array<{ start: number; end: number }>): string[] => spans.map(({ start, end }) => after.slice(start, end));

describe("so hai bản", () => {
  it("giống nhau, khác khoảng trắng hoặc cách mã hoá dấu thì không có thay đổi", () => {
    expect(compareDocuments(list("Một  hai.", "", "Ba."), list("Một hai.", "Ba.".normalize("NFD")))).toEqual([]);
  });
  it("chỉ đánh dấu chữ đã sửa trong đoạn", () => {
    const before = "Giao Phòng A chủ trì, hoàn thành trước ngày 30/6/2026.";
    const after = "Giao Phòng B chủ trì, phối hợp với Phòng C, hoàn thành trước ngày 15/7/2026.";
    const [change] = compareDocuments(list("Mở đầu.", before), list("Mở đầu.", after));
    expect(change).toMatchObject({ kind: "sua", index: 1 });
    expect(marked(after, change.spans)).toEqual(["B", "phối hợp với Phòng C,", "15/7/2026"]);
    expect(change.removed).toEqual(["A", "30/6/2026"]);
  });
  it("số và số hiệu so nguyên khối", () => {
    expect(marked("Số 31/2020/NĐ-CP", diffWords("Số 30/2020/NĐ-CP", "Số 31/2020/NĐ-CP").spans)).toEqual(["31/2020/NĐ-CP"]);
    expect(marked("1.234,6 ha", diffWords("1.234,5 ha", "1.234,6 ha").spans)).toEqual(["1.234,6"]);
  });
  it("thêm, bỏ, chuyển chỗ; đoạn bỏ nằm đúng vị trí trong danh sách", () => {
    const moved = "Các đơn vị báo cáo kết quả trước ngày hai mươi.";
    const changes = compareDocuments(list("Điều 1. Phạm vi", moved, "Nội dung cũ đã bỏ hẳn.", "Điều 2. Hiệu lực"), list("Điều 1. Phạm vi", "Điều 2. Hiệu lực", moved, "Đoạn hoàn toàn mới thêm vào."));
    expect(changes.map((c) => [c.kind, c.where])).toEqual([
      ["bo", "Điều 1"],
      ["chuyen", "Điều 1 → Điều 2"],
      ["them", "Điều 2"],
    ]);
    expect(changes[1].spans).toEqual([]);
  });
  it("ô số liệu trong bảng sửa từ 5 thành 7 là sửa, không phải bỏ rồi thêm", () => {
    const cell = (text: string, index: number, col: number): TextParagraph => ({ index, text, table: { index: 0, row: 2, col } });
    const [change, ...rest] = compareDocuments([cell("Xã A", 0, 0), cell("5", 1, 1), cell("9", 2, 2)], [cell("Xã A", 0, 0), cell("7", 1, 1), cell("9", 2, 2)]);
    expect(rest).toEqual([]);
    expect(change).toMatchObject({ kind: "sua", before: "5", after: "7", where: "Bảng 1, hàng 3" });
  });
  it("văn bản dài vẫn so nhanh", () => {
    const base = Array.from({ length: 3000 }, (_, i) => `Đoạn thứ ${i} của văn bản có nội dung riêng số ${i * 7}.`);
    const changed = base.map((text, i) => (i % 3 === 0 ? text.replace("nội dung", "phần chữ") : text));
    const started = Date.now();
    expect(compareDocuments(list(...base), list(...changed))).toHaveLength(1000);
    expect(Date.now() - started).toBeLessThan(5000);
  });
  it("bảng tóm tắt có cột lý do để trống", () => {
    const rows = changeRows(compareDocuments(list("Một hai ba."), list("Một hai bốn.")));
    expect(rows[1]).toEqual(["1", "Đoạn 1", "Sửa", "Một hai ba.", "Một hai bốn.", "bốn", "ba", ""]);
  });
});

describe("tìm lại chữ trong Word", () => {
  it("chỉ đúng lần xuất hiện", () => {
    const text = "Phòng A và Phòng A";
    expect(planSearch(text, text, { start: 17, end: 18 })?.first).toEqual({ text: "A", occurrence: 1, total: 2 });
  });
  it("gạch nối không ngắt và đoạn dài: tìm mảnh đầu và mảnh cuối", () => {
    const read = "Số 30/2020/NĐ-CP mới";
    const plan = planSearch(read.replace("-", "\u001e"), read, { start: 3, end: 16 });
    expect([plan?.first.text, plan?.last?.text]).toEqual(["30/2020/NĐ", "CP"]);
    const long = "chữ ".repeat(150).trim();
    const pieces = planSearch(long, long, { start: 0, end: long.length });
    expect(pieces?.first.text.length).toBeLessThanOrEqual(200);
    expect(pieces?.first.occurrence).toBe(0);
    expect(pieces?.last?.occurrence).toBe((pieces?.last?.total ?? 0) - 1);
  });
  it("chữ trong Word đã khác lúc so thì không chắc", () => {
    expect(alignText("Một hai", "Một ba")).toBeUndefined();
    expect(alignText("Một\u000bhai", "Mộthai")).toHaveLength(6);
    expect(planSearch("Một hai", "Một ba", { start: 4, end: 6 })).toBeUndefined();
  });
});

describe("đọc tệp .docx", () => {
  const xml = "<w:document><w:body><w:p><w:r><w:t>Xin chào</w:t></w:r></w:p></w:body></w:document>";
  it("tệp nén và tệp không nén", async () => {
    const zip = new AdmZip();
    zip.addFile("[Content_Types].xml", Buffer.from("<Types/>"));
    zip.addFile("word/document.xml", Buffer.from(xml.repeat(1)));
    expect(textParagraphs(extractDocModel({ documentXml: await readDocxXml(new Uint8Array(zip.toBuffer())) }))).toEqual([{ index: 0, text: "Xin chào" }]);
    expect(await readDocxXml(zipStore([{ name: "word/document.xml", data: new TextEncoder().encode(xml) }]))).toBe(xml);
  });
  it("tệp .doc, tệp hỏng báo rõ", async () => {
    await expect(readDocxXml(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, ...new Array(40).fill(0)]))).rejects.toThrow(".doc cũ");
    await expect(readDocxXml(new Uint8Array(100))).rejects.toThrow("không phải .docx");
  });
});
