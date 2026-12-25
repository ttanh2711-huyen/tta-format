/**
 * Style đoạn cho chữ trong ô của khối đầu và khối cuối (bảng không viền). Không kế thừa `Normal` (không có `basedOn`): Word bỏ thuộc
 * tính đoạn trực tiếp nếu bằng giá trị mặc định của gói chèn rồi lấy `Normal` của tài liệu đích, nên nơi `Normal` thụt dòng đầu 1,27 cm
 * thì chữ trong ô bị lệch. Style riêng ghi sẵn thụt 0, nên không phụ thuộc `Normal` của máy người dùng.
 */

export const HEADER_CELL_STYLE_ID = "TTAKhoiDau";

const FONT = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';

export const HEADER_CELL_STYLE_XML =
  `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${HEADER_CELL_STYLE_ID}"><w:name w:val="TTA_KhoiDau"/><w:qFormat/>` +
  `<w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:right="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr>` +
  `<w:rPr>${FONT}<w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>`;

/**
 * Đoạn có định dạng trực tiếp nhưng không ghi style (tên loại, trích yếu, đường kẻ, nơi nhận, chữ ký...) sẽ theo `Normal` của máy người
 * dùng, nên lệch 0,6 cm nếu `Normal` thụt dòng đầu 1,27 cm. Gán style ô ở trên cho các đoạn đó; đoạn đã có style và đoạn trống giữ nguyên.
 */
export function withoutNormal(bodyXml: string): string {
  return bodyXml.replace(/<w:pPr>(?!<w:pStyle\b)/g, `<w:pPr><w:pStyle w:val="${HEADER_CELL_STYLE_ID}"/>`);
}

/** Gói chèn cần định nghĩa style này khi thân văn bản có đoạn dùng nó. */
export function usesHeaderCellStyle(bodyXml: string): boolean {
  return bodyXml.includes(`<w:pStyle w:val="${HEADER_CELL_STYLE_ID}"/>`);
}
