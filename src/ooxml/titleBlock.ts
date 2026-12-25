import type { FormatValues } from "../settings/formatOptions";
import type { StandardProfile } from "../standards/types";
import type { RecipientsRow } from "./headerBlock";
import { mmToTwips } from "./flatOpc";
import { titleLineParagraph } from "./lineShape";
import { lastLineWidthMm, textWidthMm } from "./textWidth";
import { wText } from "./noBreak";

/**
 * Phần tên loại, trích yếu và "Kính gửi" nằm dưới bảng đầu văn bản (T9). Hai biến thể:
 * - có tên loại (quyết định, tờ trình...): tên loại in hoa đậm, trích yếu đậm, đường kẻ dưới trích yếu;
 * - công văn: dòng "V/v ..." nằm trong bảng đầu văn bản (hàng thứ ba, xem `subjectLine`), còn ở đây là "Kính gửi".
 */

const FONT = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';
const KINH_GUI = "Kính gửi:";

export interface TitleBlockInput {
  variant: "named" | "letter";
  /** Tên loại văn bản (biến thể có tên loại). */
  typeName?: string;
  /** Trích yếu: nội dung sau "V/v" của công văn, hoặc dòng trích yếu dưới tên loại. */
  subject: string;
  /** Tên loại không có trích yếu (giấy giới thiệu, giấy nghỉ phép: Mẫu 1.8, 1.10): đường kẻ nằm ngay dưới tên loại. */
  withoutSubject?: boolean;
  /** Các nơi nhận của "Kính gửi": công văn (trong bảng đầu) hoặc văn bản có tên loại như báo cáo gửi cấp trên (dưới trích yếu). */
  recipients: readonly string[];
  sizes: { tenLoai: number; trichYeu: number; kinhGui: number };
  /** Độ dài đường kẻ dưới trích yếu so với độ dài dòng chữ cuối cùng của trích yếu (trích yếu xuống dòng thì tính dòng cuối). */
  titleLineRatio: number;
  textWidthMm: number;
  /** Giãn dòng bội số của dòng "Kính gửi" (theo giãn dòng nội dung). */
  lineMultiple: number;
}

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Dòng "V/v ..." của công văn; không thêm tiền tố nếu người dùng đã gõ. */
export function subjectLine(subject: string): string {
  const text = clean(subject);
  return /^v\/v\b/i.test(text) ? `V/v${text.slice(3)}` : `V/v ${text}`;
}

function recipientsOf(input: TitleBlockInput): string[] {
  return input.recipients.map((name) => clean(name).replace(/^[-–]\s*/, "").replace(/[;.,]+$/, "")).filter((name) => name !== "");
}

export function validateTitleInput(input: TitleBlockInput): string[] {
  const errors: string[] = [];
  if (input.variant === "named" && clean(input.typeName ?? "") === "") errors.push("Hãy nhập tên loại văn bản.");
  if (clean(input.subject) === "" && !input.withoutSubject) errors.push("Hãy nhập trích yếu nội dung.");
  if (input.variant === "letter" && recipientsOf(input).length === 0) errors.push("Hãy nhập ít nhất một nơi nhận (Kính gửi).");
  return errors;
}

export interface ParagraphStyle {
  sizePt: number;
  bold?: boolean;
  italic?: boolean;
  align?: "center" | "left" | "both";
  beforePt?: number;
  afterPt?: number;
  lineMultiple?: number;
  /** Giãn dòng Exactly (pt); có thì thay cho `lineMultiple`. */
  exactPt?: number;
  leftMm?: number;
  hangingMm?: number;
  /** Thụt dòng đầu (mm), như đoạn nội dung; dùng thay cho `leftMm`, `hangingMm`. */
  firstLineMm?: number;
}

/** Một đoạn chữ đã định dạng trực tiếp (Times New Roman); dùng chung cho các khối tên loại của hai chuẩn. */
export function paragraph(text: string, style: ParagraphStyle): string {
  const half = style.sizePt * 2;
  // Word ghi giãn dòng bội số theo 1/240 dòng, cắt phần lẻ (1,17 dòng là 280).
  const line = style.exactPt === undefined ? Math.floor((style.lineMultiple ?? 1) * 240 + 1e-6) : Math.round(style.exactPt * 20);
  const rule = style.exactPt === undefined ? "auto" : "exact";
  const indent =
    style.firstLineMm !== undefined
      ? `<w:ind w:left="0" w:firstLine="${mmToTwips(style.firstLineMm)}"/>`
      : style.leftMm === undefined
      ? ""
      : `<w:ind w:left="${mmToTwips(style.leftMm + (style.hangingMm ?? 0))}"${style.hangingMm ? ` w:hanging="${mmToTwips(style.hangingMm)}"` : ""}/>`;
  return (
    `<w:p><w:pPr><w:spacing w:before="${(style.beforePt ?? 0) * 20}" w:after="${(style.afterPt ?? 0) * 20}" w:line="${line}" w:lineRule="${rule}"/>${indent}<w:jc w:val="${style.align ?? "center"}"/></w:pPr>` +
    `<w:r><w:rPr>${FONT}${style.bold ? "<w:b/>" : ""}${style.italic ? "<w:i/>" : ""}<w:sz w:val="${half}"/><w:szCs w:val="${half}"/></w:rPr>${wText(text)}</w:r></w:p>`
  );
}

/** "Kính gửi" dưới trích yếu của văn bản có tên loại (báo cáo gửi cấp trên, tờ trình): một nơi nhận cùng dòng, nhiều nơi gạch đầu dòng. */
function namedRecipients(input: TitleBlockInput): string {
  const names = recipientsOf(input);
  const size = input.sizes.kinhGui;
  if (names.length === 0) return "";
  if (names.length === 1) return paragraph(`${KINH_GUI} ${names[0]}`, { sizePt: size, beforePt: 6, afterPt: 6 });
  const lines = names.map((name, index) => `- ${name}${index === names.length - 1 ? "." : ";"}`);
  // Mục II.9.d: các gạch đầu dòng thẳng hàng với nhau dưới dấu hai chấm; nhãn "Kính gửi:" canh giữa vùng chữ.
  const colonMm = input.textWidthMm / 2 + textWidthMm(KINH_GUI, size, false) / 2 - textWidthMm(":", size, false);
  return paragraph(KINH_GUI, { sizePt: size, beforePt: 6 }) + lines.map((line) => paragraph(line, { sizePt: size, align: "left", leftMm: colonMm, hangingMm: 4 })).join("");
}

function namedBody(input: TitleBlockInput): string {
  const subject = clean(input.subject);
  const typeName = clean(input.typeName ?? "").toUpperCase();
  if (input.withoutSubject) {
    return [
      paragraph(typeName, { sizePt: input.sizes.tenLoai, bold: true, beforePt: 12 }),
      titleLineParagraph(Math.min(textWidthMm(typeName, input.sizes.tenLoai, true), input.textWidthMm) * input.titleLineRatio),
      namedRecipients(input),
    ].join("");
  }
  // Trích yếu dài xuống dòng: đường kẻ bằng tỉ lệ (mặc định 1/2) độ dài dòng chữ cuối cùng.
  const width = lastLineWidthMm(subject, input.sizes.trichYeu, true, input.textWidthMm);
  return [
    paragraph(typeName, { sizePt: input.sizes.tenLoai, bold: true, beforePt: 12 }),
    paragraph(subject, { sizePt: input.sizes.trichYeu, bold: true }),
    titleLineParagraph(width * input.titleLineRatio),
    namedRecipients(input),
  ].join("");
}

/**
 * Hàng "Kính gửi" của công văn, đặt trong bảng đầu văn bản (ô dưới dòng V/v): nhãn canh phải ở ô trái, nơi nhận
 * canh trái ở ô phải. Một nơi nhận ghi nguyên tên; nhiều nơi nhận mỗi nơi một dòng gạch đầu dòng, cuối dòng ";",
 * dòng cuối ".". Biến thể có tên loại không có hàng này.
 */
export function recipientsRowOf(input: TitleBlockInput): RecipientsRow | undefined {
  if (input.variant !== "letter") return undefined;
  const names = recipientsOf(input);
  const lines = names.length === 1 ? names : names.map((name, index) => `- ${name}${index === names.length - 1 ? "." : ";"}`);
  return { label: KINH_GUI, lines, sizePt: input.sizes.kinhGui };
}

/** XML thân văn bản (các đoạn) nằm ngay sau bảng đầu văn bản. */
export function buildTitleBody(input: TitleBlockInput): string {
  const problems = validateTitleInput(input);
  if (problems.length > 0) throw new Error(problems.join(" "));
  return input.variant === "named" ? namedBody(input) : "";
}

/** Dựng thông số tên loại, trích yếu, "Kính gửi" từ Tuỳ chọn nhanh. */
export function titleInputFromOptions(
  profile: StandardProfile,
  values: FormatValues,
  text: { variant: "named" | "letter"; typeName?: string; subject: string; recipients: readonly string[] },
): TitleBlockInput {
  const num = (id: string, fallback: number): number => (typeof values[id] === "number" ? (values[id] as number) : fallback);
  const fixed = profile.pageDefaults.marginsMm;
  return {
    ...text,
    sizes: { tenLoai: num("size.tenLoai", 14), trichYeu: num("size.trichYeu", 14), kinhGui: num("fontSize", 14) },
    titleLineRatio: num("titleLineRatio", profile.titleLineRatio?.max ?? 0.5),
    textWidthMm: profile.page.paper.widthMm - num("marginLeft", fixed.left) - num("marginRight", fixed.right),
    lineMultiple: profile.content.lineSpacing.kind === "multiple" ? num("lineSpacing", 1) : 1,
  };
}
