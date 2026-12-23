import { BODY_MARKER } from "../ooxml/documentAssembler";
import { checkPlaceholders } from "./placeholderRules";
import type { CheckDocument, CheckParagraph } from "./types";

type P = string | { text: string; table: number };
function doc(...items: P[]): CheckDocument {
  const paragraphs: CheckParagraph[] = items.map((item, index) =>
    typeof item === "string" ? { index, inTable: false, resolved: { kind: "paragraph", text: item } } : { index, inTable: true, table: { index: item.table, row: 0, col: 0 }, resolved: { kind: "paragraph", text: item.text } },
  );
  return { pages: [], paragraphs, tables: [{ index: 0, firstParagraph: 0, indentMm: 0, bordersNone: true }, { index: 1, firstParagraph: 0, indentMm: 0, bordersNone: false }] };
}

describe("chỗ chưa điền", () => {
  it("báo […], [...], [TẠO], [LÁCH], chữ điền tạm và chữ đánh dấu của add-in", () => {
    expect(checkPlaceholders(doc("Có […] hộ, 120 [TẠO] ha, giao [LÁCH: cấp xã] xử lý, tại [địa điểm...].")).map((i) => i.actual)).toEqual(["[…]", "[TẠO]", "[LÁCH: cấp xã]", "[địa điểm...]"]);
    expect(checkPlaceholders(doc("V/v nội dung văn bản", "- Cơ quan, tổ chức nhận văn bản.", "Địa danh, ngày   tháng   năm 2026", BODY_MARKER))).toHaveLength(4);
    expect(checkPlaceholders(doc("Có […] hộ")).every((i) => i.severity === "error" && !i.fix)).toBe(true);
  });

  it("không báo chú thích [1], tên cột \"Họ và tên\" trong bảng số liệu, số và ngày để trống", () => {
    expect(checkPlaceholders(doc("Theo tài liệu [1], [12].", { text: "Họ và tên", table: 1 }, { text: "Chức vụ", table: 1 }, "Số:      /BC-CCA", "Cần Thơ, ngày   tháng   năm 2026"))).toEqual([]);
    expect(checkPlaceholders(doc({ text: "Họ và tên", table: 0 }, { text: "CHỨC VỤ", table: 0 }))).toHaveLength(2);
  });
});
