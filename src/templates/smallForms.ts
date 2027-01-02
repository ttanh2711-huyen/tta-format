import type { AssembleInput } from "../ooxml/documentAssembler";
import { BODY_MARKER } from "../ooxml/documentAssembler";
import { mmToTwips } from "../ooxml/flatOpc";
import { buildFooterBlock } from "../ooxml/footerBlock";
import { buildHeaderBlock, escapeXml, textParagraph } from "../ooxml/headerBlock";
import { styleIdFromName } from "../ooxml/styleXml";
import { buildTitleBody } from "../ooxml/titleBlock";

/**
 * Giấy tờ và mẫu nhỏ (T20): giấy mời (Mẫu 1.7), giấy giới thiệu (Mẫu 1.8), công điện (Mẫu 1.6), giấy nghỉ phép
 * (Mẫu 1.10), thư công (không có mẫu). Bốn mẫu đầu của chuẩn Chính quyền dựng theo đúng câu chữ của Phụ lục III (đối chiếu
 * bản gốc Nghị định 30, tháng 12/2026): mỗi dòng của mẫu là một `FormLine`; chỗ phải tự điền ở giữa câu ghi "[…]" để bộ kiểm
 * tra nhắc nếu còn sót. Các mẫu còn lại là khối đầu, tên loại và trích yếu, các mục cần điền (nhãn đậm) và khối cuối thường;
 * giao diện ghi rõ nguồn bố cục của từng mẫu.
 */

/** Một dòng của mẫu ở Phụ lục III; `{coQuan}` được thay bằng tên cơ quan ban hành. */
export interface FormLine {
  text: string;
  /** Con trỏ đặt ở dòng này sau khi tạo (mỗi mẫu đúng một dòng): cuối dòng, hoặc "start" thì đầu dòng. */
  cursor?: true | "start";
  center?: true;
  /** Thụt trái (mm) để các dòng danh sách thẳng hàng như mẫu. */
  leftMm?: number;
}

export interface SmallForm {
  /** Mã loại trong `docTypes`. */
  docTypeId: string;
  /** Các mục cần điền, nhãn in đậm, theo thứ tự; con trỏ đặt ở mục đầu. */
  fields: readonly string[];
  /** Câu kết (chữ thường), trống thì bỏ. */
  closing: string;
  /** Nguồn bố cục của chuẩn Chính quyền, hiện cho người dùng. */
  source: string;
  /** Ghi chú cho chuẩn Đảng (Hướng dẫn 05 không có mẫu riêng cho giấy tờ); bỏ trống thì dùng `source`. */
  sourceParty?: string;
  /** Nội dung theo mẫu gốc của Phụ lục III, dùng cho chuẩn Chính quyền thay cho `fields` và `closing`. */
  nd30Lines?: readonly FormLine[];
  /** Mẫu gốc không có trích yếu dưới tên loại (Mẫu 1.8, 1.10). */
  nd30NoSubject?: true;
  /** Mẫu 1.10: phần xác nhận nơi nghỉ phép dưới khối ký. */
  nd30Confirmation?: true;
}

const VERIFIED = "theo đúng câu chữ của Phụ lục III";
const PARTY_NOTE = "Hướng dẫn 05 không có mẫu riêng cho giấy tờ này: bố cục đề xuất, cần bạn duyệt";

const CHI_BO_NOTE = "Bố cục theo cách trình bày thông dụng của văn bản chi bộ, đảng ủy cơ sở (nghị quyết hằng tháng, kiểm điểm cuối năm); là đề xuất, cần đối chiếu hướng dẫn hiện hành của cấp ủy cấp trên";
const PARTY_ONLY = "Chỉ dùng cho chuẩn Đảng";

export const SMALL_FORMS: readonly SmallForm[] = [
  { docTypeId: "giay-moi", fields: ["Kính mời:", "Đến dự:", "Thời gian:", "Địa điểm:", "Nội dung:"], closing: "Rất mong sự có mặt của quý vị.", source: `Mẫu 1.7, ${VERIFIED}`,
    nd30Lines: [
      { text: "{coQuan} trân trọng kính mời: ", cursor: true },
      { text: "Tới dự " },
      { text: "Chủ trì: " },
      { text: "Thời gian: " },
      { text: "Địa điểm: " },
      { text: "[Các vấn đề cần lưu ý…]./." },
    ],
  },
  { docTypeId: "giay-gioi-thieu", fields: ["Kính gửi:", "Trân trọng giới thiệu ông (bà):", "Chức vụ:", "Được cử đến:", "Về việc:"], closing: "Đề nghị quý cơ quan tạo điều kiện để ông (bà) có tên trên hoàn thành nhiệm vụ.", source: `Mẫu 1.8, ${VERIFIED}`,
    nd30NoSubject: true,
    nd30Lines: [
      { text: "{coQuan} trân trọng giới thiệu:", center: true },
      { text: "Ông (bà) ", cursor: true },
      { text: "Chức vụ: " },
      { text: "Được cử đến: " },
      { text: "Về việc: " },
      { text: "Đề nghị Quý cơ quan tạo điều kiện để ông (bà) có tên ở trên hoàn thành nhiệm vụ." },
      { text: "Giấy này có giá trị đến hết ngày […]./." },
    ],
  },
  { docTypeId: "cong-dien", fields: ["Kính gửi:", "Nội dung:"], closing: "", source: `Mẫu 1.6, ${VERIFIED}`,
    nd30Lines: [
      { text: "{coQuan} điện:", center: true },
      { text: "- [Tên cơ quan, tổ chức nhận điện…];", leftMm: 55 },
      { text: "- [Tên cơ quan, tổ chức nhận điện…].", leftMm: 55 },
      { text: "[Nội dung điện…]./.", cursor: "start" },
    ],
  },
  { docTypeId: "giay-nghi-phep", fields: ["Cấp cho ông (bà):", "Chức vụ:", "Đơn vị công tác:", "Được nghỉ phép từ ngày … đến ngày …:", "Nơi nghỉ phép:"], closing: "", source: `Mẫu 1.10, ${VERIFIED}`,
    nd30NoSubject: true,
    nd30Confirmation: true,
    nd30Lines: [
      { text: "Xét Đơn đề nghị nghỉ phép ngày […] của ông (bà) […], {coQuan} cấp cho:" },
      { text: "Ông (bà): ", cursor: true },
      { text: "Chức vụ: " },
      { text: "Được nghỉ phép trong thời gian […] kể từ ngày […] đến hết ngày […] tại […]." },
      { text: "Số ngày nghỉ phép nêu trên được tính vào thời gian [nghỉ hằng năm có lương hoặc nghỉ không hưởng lương…]./." },
    ],
  },
  { docTypeId: "thu-cong", fields: ["Kính gửi:", "Nội dung:"], closing: "Trân trọng.", source: "Phụ lục III không có mẫu: bố cục đề xuất, cần bạn duyệt" },
  {
    docTypeId: "nghi-quyet-chi-bo",
    fields: [
      "I. Đánh giá kết quả thực hiện nghị quyết tháng trước",
      "1. Kết quả đạt được",
      "2. Hạn chế, nguyên nhân",
      "II. Nhiệm vụ, giải pháp tháng tới",
      "1. Về công tác chính trị, tư tưởng",
      "2. Về thực hiện nhiệm vụ chính trị của cơ quan, đơn vị",
      "3. Về công tác xây dựng Đảng",
      "III. Tổ chức thực hiện",
    ],
    closing: "Nghị quyết được chi bộ thông qua tại cuộc họp ngày … tháng … năm …, tán thành …/… đảng viên dự họp.",
    source: PARTY_ONLY,
    sourceParty: CHI_BO_NOTE,
  },
  {
    docTypeId: "bao-cao-kiem-diem-tap-the",
    fields: [
      "I. Ưu điểm, kết quả đạt được",
      "II. Hạn chế, khuyết điểm và nguyên nhân",
      "III. Kết quả khắc phục những hạn chế, khuyết điểm đã được cấp có thẩm quyền kết luận hoặc được chỉ ra ở các kỳ kiểm điểm trước",
      "IV. Giải trình những vấn đề được gợi ý kiểm điểm (nếu có)",
      "V. Làm rõ trách nhiệm của tập thể đối với những hạn chế, khuyết điểm (nếu có)",
      "VI. Phương hướng, biện pháp khắc phục hạn chế, khuyết điểm",
      "VII. Tự nhận mức xếp loại chất lượng",
    ],
    closing: "",
    source: PARTY_ONLY,
    sourceParty: CHI_BO_NOTE,
  },
  {
    docTypeId: "ban-kiem-diem-ca-nhan",
    fields: [
      "Họ và tên:",
      "Ngày sinh:",
      "Chức vụ đảng, chính quyền, đoàn thể:",
      "Đơn vị công tác:",
      "Sinh hoạt tại chi bộ:",
      "I. Ưu điểm, kết quả đạt được",
      "1. Về tư tưởng chính trị",
      "2. Về phẩm chất đạo đức, lối sống; ý thức tổ chức kỷ luật; tác phong, lề lối làm việc",
      "3. Về thực hiện chức trách, nhiệm vụ được giao",
      "4. Việc thực hiện cam kết tu dưỡng, rèn luyện, phấn đấu hằng năm",
      "II. Hạn chế, khuyết điểm và nguyên nhân",
      "III. Kết quả khắc phục những hạn chế, khuyết điểm đã được cấp có thẩm quyền kết luận hoặc được chỉ ra ở các kỳ kiểm điểm trước",
      "IV. Giải trình những vấn đề được gợi ý kiểm điểm (nếu có)",
      "V. Làm rõ trách nhiệm của cá nhân đối với những hạn chế, khuyết điểm của tập thể (nếu có)",
      "VI. Phương hướng, biện pháp khắc phục hạn chế, khuyết điểm",
      "VII. Tự nhận mức xếp loại chất lượng",
    ],
    closing: "",
    source: PARTY_ONLY,
    sourceParty: CHI_BO_NOTE,
  },
  { docTypeId: "giay-chung-nhan", fields: ["Chứng nhận ông (bà):", "Chức vụ, đơn vị:", "Nội dung chứng nhận:"], closing: "", source: "Chỉ dùng cho chuẩn Đảng", sourceParty: PARTY_NOTE },
  { docTypeId: "giay-di-duong", fields: ["Cấp cho ông (bà):", "Chức vụ, đơn vị:", "Được cử đi công tác tại:", "Thời gian từ ngày … đến ngày …:", "Phương tiện:"], closing: "", source: "Chỉ dùng cho chuẩn Đảng", sourceParty: PARTY_NOTE },
  { docTypeId: "phieu-chuyen", fields: ["Kính gửi:", "Chuyển kèm theo:", "Nội dung đề nghị:"], closing: "", source: "Chỉ dùng cho chuẩn Đảng", sourceParty: PARTY_NOTE },
  { docTypeId: "phieu-gui", fields: ["Kính gửi:", "Gửi kèm theo:", "Nội dung:"], closing: "", source: "Chỉ dùng cho chuẩn Đảng", sourceParty: PARTY_NOTE },
];

/** Nguồn bố cục hiện cho người dùng, theo kiểu khối đầu của chuẩn đang chọn. */
export function formSource(form: SmallForm, headerKind: "quocHieu" | "dang"): string {
  return headerKind === "dang" ? (form.sourceParty ?? PARTY_NOTE) : form.source;
}

export function findSmallForm(docTypeId: string): SmallForm | undefined {
  return SMALL_FORMS.find((form) => form.docTypeId === docTypeId);
}

/** Nhãn in đậm, trừ "Kính gửi": Nghị định 30 trình bày chữ đứng không đậm, Hướng dẫn 05 trình bày chữ nghiêng. */
function field(label: string, styleId: string, marker: boolean, party: boolean): string {
  const look = !label.startsWith("Kính gửi") ? "<w:rPr><w:b/></w:rPr>" : party ? "<w:rPr><w:i/></w:rPr>" : "";
  const mark = marker ? `<w:r><w:t xml:space="preserve"> </w:t></w:r><w:r><w:t>${BODY_MARKER}</w:t></w:r>` : "";
  return `<w:p><w:pPr><w:pStyle w:val="${styleId}"/></w:pPr><w:r>${look}<w:t xml:space="preserve">${escapeXml(label)}</w:t></w:r>${mark}</w:p>`;
}

/** Câu kết của mẫu; chuẩn Chính quyền kết thúc nội dung bằng "./." như các mẫu ở Phụ lục III. */
export function closingText(form: SmallForm, stylePrefix: string): string {
  return stylePrefix === "ND30_" ? form.closing.replace(/\.$/u, "./.") : form.closing;
}

/** XML các mục của mẫu bằng style nội dung; chữ đánh dấu chỗ nội dung nằm sau nhãn đầu. */
export function buildSmallFormBody(form: SmallForm, stylePrefix: string): string {
  const style = styleIdFromName(`${stylePrefix}NoiDung`);
  const ending = closingText(form, stylePrefix);
  const closing = ending === "" ? "" : `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:t xml:space="preserve">${escapeXml(ending)}</w:t></w:r></w:p>`;
  return form.fields.map((label, index) => field(label, style, index === 0, stylePrefix !== "ND30_")).join("") + closing;
}

/** Các dòng của mẫu gốc ở Phụ lục III, chữ thường, bằng style nội dung. */
export function buildNd30FormLines(lines: readonly FormLine[], issuer: string, stylePrefix: string): string {
  const style = styleIdFromName(`${stylePrefix}NoiDung`);
  return lines
    .map(({ text, cursor, center, leftMm }) => {
      const layout = center ? '<w:ind w:left="0" w:firstLine="0"/><w:jc w:val="center"/>' : leftMm === undefined ? "" : `<w:ind w:left="${mmToTwips(leftMm)}" w:firstLine="0"/><w:jc w:val="left"/>`;
      const words = text.replace("{coQuan}", issuer.replace(/\s+/g, " ").trim());
      const run = words === "" ? "" : `<w:r><w:t xml:space="preserve">${escapeXml(words)}</w:t></w:r>`;
      const mark = cursor ? `<w:r><w:t>${BODY_MARKER}</w:t></w:r>` : "";
      return `<w:p><w:pPr><w:pStyle w:val="${style}"/>${layout}</w:pPr>${cursor === "start" ? mark + run : run + mark}</w:p>`;
    })
    .join("");
}

/** Mẫu 1.10: xác nhận của cơ quan hoặc chính quyền địa phương nơi nghỉ phép, ở nửa trái, dưới khối ký. */
function confirmationXml(width: number): string {
  const half = width / 2;
  const line = (text: string, size: number, style: { bold?: boolean; italic?: boolean; beforePt?: number }): string => textParagraph(text, size, { ...style, rightIndentMm: half });
  return (
    line("Xác nhận của cơ quan (tổ chức) hoặc chính quyền địa phương nơi nghỉ phép (nếu cần)", 11, { italic: true, beforePt: 12 }) +
    line("(Chữ ký, dấu)", 11, { italic: true, beforePt: 6 }) +
    line("Họ và tên", 13, { bold: true, beforePt: 48 })
  );
}

/** Thân văn bản đầy đủ: khối đầu, tên loại và trích yếu, các mục của mẫu, khối cuối. */
export function assembleSmallFormBody(input: AssembleInput, form: SmallForm, stylePrefix: string, contentXml?: string): string {
  if (!input.title || input.title.variant !== "named") throw new Error("Giấy tờ này phải dùng khối tên loại và trích yếu.");
  const title = buildTitleBody(form.nd30NoSubject ? { ...input.title, subject: "", withoutSubject: true } : input.title);
  const body = contentXml ?? (form.nd30Lines ? buildNd30FormLines(form.nd30Lines, input.header.issuer, stylePrefix) : buildSmallFormBody(form, stylePrefix));
  return buildHeaderBlock(input.header) + title + body + buildFooterBlock(input.footer) + (form.nd30Confirmation ? confirmationXml(input.footer.textWidthMm) : "");
}
