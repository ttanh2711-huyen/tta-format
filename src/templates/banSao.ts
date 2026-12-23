import { markerParagraph, type BodyParagraph } from "../ooxml/documentAssembler";
import { mmToTwips } from "../ooxml/flatOpc";
import { buildFooterBlock, type FooterBlockInput } from "../ooxml/footerBlock";
import { borderlessTable, cell, lineParagraph, textParagraph, type HeaderBlockInput } from "../ooxml/headerBlock";
import { lineShapeRun } from "../ooxml/lineShape";
import { textWidthMm } from "../ooxml/textWidth";

/**
 * Khối bản sao sang định dạng giấy (Nghị định 30, Phụ lục I, Phần II, Mục II; Phụ lục III, Mẫu 3.1): đặt ngay sau phần cuối
 * cùng của văn bản cần sao, dưới một đường kẻ nét liền dài hết vùng chữ. Bên trái là tên cơ quan sao và số, ký hiệu bản sao;
 * bên phải là hình thức sao (SAO Y, SAO LỤC, TRÍCH SAO; in hoa, đậm, cỡ 13 đến 14) và địa danh, ngày tháng sao; dưới cùng là
 * nơi nhận và chữ ký. Không có quốc hiệu, cơ quan chủ quản, tên loại hay trích yếu.
 *
 * Bản sao định dạng điện tử (Mẫu 3.2) do phần mềm ký số ghi ở góc trên bên phải trang đầu, add-in không dựng.
 */

export const COPY_FORMS = { "sao-y": "SAO Y", "sao-luc": "SAO LỤC", "trich-sao": "TRÍCH SAO" } as const;
export type CopyFormId = keyof typeof COPY_FORMS;

export const COPY_SOURCE = "Nghị định 30/2020/NĐ-CP, Phụ lục I, Phần II, Mục II và Phụ lục III, Mẫu 3.1";

/** Hình thức sao theo mã loại; undefined nếu không phải bản sao. */
export function copyFormOf(docTypeId: string): string | undefined {
  return (COPY_FORMS as Record<string, string>)[docTypeId];
}

const LEFT_RATIO = 0.45;

export interface CopyBlockInput {
  header: HeaderBlockInput;
  footer: FooterBlockInput;
}

export function buildCopyBlock(input: CopyBlockInput, form: string): string {
  const { header, footer } = input;
  const issuer = header.issuer.replace(/\s+/g, " ").trim().toUpperCase();
  if (issuer === "") throw new Error("Hãy nhập tên cơ quan sao văn bản.");
  const total = mmToTwips(header.textWidthMm);
  const left = Math.round(total * LEFT_RATIO);
  const right = total - left;
  const leftMm = header.textWidthMm * LEFT_RATIO;
  const widthMm = textWidthMm(issuer, header.sizes.issuer, true);
  const shape = lineShapeRun({
    lengthMm: Math.min(widthMm, leftMm) * header.agencyLineRatio,
    columnTwips: left,
    textSizePt: header.sizes.issuer,
    textLines: Math.max(1, Math.ceil(widthMm / leftMm)),
    id: 103,
  });
  // Cụm từ hình thức sao: cỡ 13 đến 14 (Phụ lục I, Phần II, Mục II.2.b).
  const formSize = Math.min(14, Math.max(13, header.sizes.tieuNgu));
  const rows = [`<w:tr>${cell(left, [textParagraph(issuer, header.sizes.issuer, { bold: true, shape })])}${cell(right, [textParagraph(form, formSize, { bold: true })])}</w:tr>`];
  if (header.numberRow) {
    rows.push(
      `<w:tr>${cell(left, [textParagraph(header.numberRow.so, header.sizes.so, { beforePt: 6 })])}` +
        `${cell(right, [textParagraph(header.numberRow.placeDate, header.sizes.placeDate, { italic: true, beforePt: 6, afterPt: 12 })])}</w:tr>`,
    );
  }
  return lineParagraph(header.textWidthMm, total) + borderlessTable(total, left, rows.join("")) + textParagraph("", 6) + buildFooterBlock(footer);
}

/** Tài liệu mới chỉ có khối bản sao: chỗ đặt phần cuối của văn bản cần sao, rồi khối bản sao. */
export function assembleCopyBody(input: CopyBlockInput, form: string, body: BodyParagraph = {}): string {
  return markerParagraph(body) + buildCopyBlock(input, form);
}
