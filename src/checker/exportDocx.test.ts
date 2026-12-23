import AdmZip from "adm-zip";
import { buildReportDocx, buildTableDocx, crc32, layoutHead, toBase64 } from "./exportDocx";
import type { Issue } from "./types";

const issue = (over: Partial<Issue> = {}): Issue => ({ ruleId: "r", severity: "error", message: "Sai <phông> & cỡ", reference: "Điều 1", location: { kind: "paragraph", index: 2, excerpt: "Đoạn a" }, ...over });
const header = { standardName: "Chính quyền", checkedAt: new Date(2026, 9, 13, 8, 30) };

describe("crc32", () => {
  it("khớp giá trị chuẩn của chuỗi 123456789", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
});

describe("báo cáo .docx", () => {
  const zip = (issues: Issue[]) => new AdmZip(Buffer.from(buildReportDocx(issues, header)));

  it("là tệp zip hợp lệ có đủ các phần của một tài liệu Word", () => {
    const names = zip([issue()]).getEntries().map((e) => e.entryName);
    expect(names).toEqual(expect.arrayContaining(["[Content_Types].xml", "_rels/.rels", "word/document.xml"]));
  });

  it("nội dung có tiêu đề, từng lỗi, vị trí, căn cứ; ký tự đặc biệt của XML được thoát", () => {
    const xml = zip([issue({ fix: { kind: "font", index: 2, bold: true, label: "Đặt đậm" } })]).readAsText("word/document.xml");
    expect(xml).toContain("BÁO CÁO KIỂM TRA VĂN BẢN THEO CHUẨN CHÍNH QUYỀN");
    expect(xml).toContain("Sai &lt;phông&gt; &amp; cỡ");
    expect(xml).toContain("Điều 1");
    expect(xml).toContain("Đặt đậm");
    expect(xml).not.toContain("<phông>");
  });

  it("không có lỗi thì ghi rõ", () => {
    expect(zip([]).readAsText("word/document.xml")).toContain("Không thấy lỗi.");
  });

  it("base64 giải mã lại đúng tệp zip", () => {
    const bytes = buildReportDocx([issue()], header);
    expect(Buffer.from(toBase64(bytes), "base64").equals(Buffer.from(bytes))).toBe(true);
  });
});

describe("bảng có phần đầu nhiều tầng", () => {
  const head = [
    [{ text: "TT", rows: 2 }, { text: "Nhóm", cols: 2 }, { text: "Cuối", rows: 2 }],
    [{ text: "A" }, { text: "B" }],
  ];
  it("ô gộp dọc được nối ở hàng dưới, đủ cột ở mọi hàng", () => {
    expect(layoutHead(head).map((row) => row.map((c) => `${c.col}:${c.cols}${c.merge ?? ""}`))).toEqual([
      ["0:1start", "1:2", "3:1start"],
      ["0:1cont", "1:1", "2:1", "3:1cont"],
    ]);
  });
  it("thay dòng đầu của bảng và lặp lại ở trang sau", () => {
    const xml = new AdmZip(Buffer.from(buildTableDocx("Bảng", [["bỏ"], ["1", "2", "3", "4"]], { head, widths: [10, 30, 30, 30] }))).readAsText("word/document.xml");
    expect(xml).not.toContain("bỏ");
    expect(xml.match(/<w:tblHeader\/>/g)).toHaveLength(2);
    expect(xml).toContain('<w:gridSpan w:val="2"/>');
    expect(xml.match(/<w:vMerge/g)).toHaveLength(4);
  });
});
