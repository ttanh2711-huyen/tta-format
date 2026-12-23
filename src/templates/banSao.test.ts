import { BODY_MARKER, type AssembleInput } from "../ooxml/documentAssembler";
import { expectMatchesGolden } from "../ooxml/__golden__/golden";
import { extractDocModel, type TableModel } from "../rules/docModel";
import { memoryStore } from "../settings/storage";
import { lastNumber, nextNumber, numberingType, recordNumber } from "../settings/soVanBan";
import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import { assembleCopyBody, buildCopyBlock, copyFormOf } from "./banSao";

const input: Pick<AssembleInput, "header" | "footer"> = {
  header: {
    parentLines: ["Cơ quan chủ quản"],
    issuer: "Chi cục Thủy lợi",
    sizes: { parent: 13, issuer: 13, quocHieu: 13, tieuNgu: 14, so: 13, placeDate: 13 },
    agencyLineRatio: 1 / 2,
    textWidthMm: 160,
    numberRow: { so: "Số: 05/SY-CCTL", placeDate: "Cần Thơ, ngày 05 tháng 01 năm 2026" },
  },
  footer: {
    recipients: ["Như trên"],
    luu: "VT",
    authority: "TL.",
    positionLines: ["Chi cục trưởng"],
    signerName: "Nguyễn Văn A",
    signGapLines: 6,
    sizes: { noiNhanTieuDe: 12, noiNhanDanhSach: 11, quyenHanChucVu: 14, hoTen: 14 },
    textWidthMm: 160,
  },
};
const model = (xml: string) => extractDocModel({ documentXml: `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${xml}</w:body></w:document>` }).blocks;
const cells = (table: TableModel): string[][] => table.rows.map((row) => row.map((cell) => cell.map((p) => p.text).join("|")));

describe("khối bản sao sang định dạng giấy (Mẫu 3.1)", () => {
  it("đường kẻ liền hết vùng chữ, rồi tên cơ quan sao và hình thức sao, số và ngày sao, nơi nhận và chữ ký", () => {
    const blocks = model(buildCopyBlock(input, "SAO Y"));
    expect(blocks[0]).toMatchObject({ kind: "paragraph", borderBottom: true, leftIndentMm: 0 });
    const tables = blocks.filter((b): b is TableModel => b.kind === "table");
    expect(tables).toHaveLength(2);
    expect(cells(tables[0])).toEqual([["CHI CỤC THỦY LỢI", "SAO Y"], ["Số: 05/SY-CCTL", "Cần Thơ, ngày 05 tháng 01 năm 2026"]]);
    expect(tables[0].rows[0][1][0]).toMatchObject({ bold: true, sizePt: 14 });
    expect(cells(tables[1])[0][1]).toContain("TL. CHI CỤC TRƯỞNG");
  });

  it("không có quốc hiệu, cơ quan chủ quản, tên loại (Mẫu 3.1)", () => {
    const xml = buildCopyBlock(input, "TRÍCH SAO");
    expect(xml).not.toContain("CỘNG HÒA");
    expect(xml).not.toContain("CƠ QUAN CHỦ QUẢN");
    expectMatchesGolden("copyBlock-trich-sao.xml", xml);
  });

  it("tài liệu mới có chỗ đặt phần cuối văn bản gốc trước khối bản sao", () => {
    expect(assembleCopyBody(input, "SAO LỤC").indexOf(BODY_MARKER)).toBeLessThan(assembleCopyBody(input, "SAO LỤC").indexOf("SAO LỤC"));
  });

  it("hình thức sao theo mã loại", () => {
    expect([copyFormOf("sao-y"), copyFormOf("sao-luc"), copyFormOf("trich-sao"), copyFormOf("bao-cao")]).toEqual(["SAO Y", "SAO LỤC", "TRÍCH SAO", undefined]);
  });
});

describe("số bản sao đánh chung cho các loại bản sao (Phụ lục I, Phần II, Mục II.1.c)", () => {
  it("sao y, sao lục, trích sao dùng một bộ đếm; chuẩn Đảng không gộp", () => {
    const store = memoryStore();
    recordNumber(store, ND30, 2026, numberingType(ND30, "SY"), 7);
    expect(nextNumber(store, ND30, 2026, numberingType(ND30, "TrS"))).toBe(8);
    expect(nextNumber(store, ND30, 2026, numberingType(ND30, "SL"))).toBe(8);
    expect(numberingType(HD05, "SL")).toBe("SL");
    expect(numberingType(ND30, "BC")).toBe("BC");
  });

  it("số đã ghi riêng từng loại ở bản trước: đi tiếp từ số lớn nhất", () => {
    const store = memoryStore();
    recordNumber(store, ND30, 2026, "SY", 3);
    recordNumber(store, ND30, 2026, "SL", 9);
    expect(lastNumber(store, ND30, 2026, "SAO")).toBe(9);
  });
});
