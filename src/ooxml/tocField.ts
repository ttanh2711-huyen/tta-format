import type { TocEntry } from "../checker/toc";
import { flatOpc } from "./flatOpc";

/**
 * Trường mục lục của Word (`TOC \o "1-3" \h \z \u`, lấy cả đoạn đặt Outline level) kèm sẵn danh sách đề mục. Số trang do
 * Word tính khi cập nhật trường (F9).
 */
const FONT = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>';
const RPR = `<w:rPr>${FONT}<w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>`;

const encode = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const char = (type: string, extra = ""): string => `<w:r>${RPR}<w:fldChar w:fldCharType="${type}"${extra}/></w:r>`;
const text = (value: string): string => `<w:r>${RPR}<w:t xml:space="preserve">${encode(value)}</w:t></w:r>`;

const paragraph = (level: number, content: string): string => `<w:p><w:pPr><w:pStyle w:val="TOC${level}"/></w:pPr>${content}</w:p>`;

// Kiểu "toc 1" đến "toc 3" của Word; khi cập nhật trường Word dựng lại các dòng theo đúng các kiểu này.
const TOC_STYLES = [1, 2, 3]
  .map(
    (level) =>
      `<w:style w:type="paragraph" w:styleId="TOC${level}"><w:name w:val="toc ${level}"/><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9061"/></w:tabs><w:spacing w:before="60" w:after="0"/><w:ind w:left="${(level - 1) * 284}" w:firstLine="0"/><w:jc w:val="left"/></w:pPr>${RPR}</w:style>`,
  )
  .join("");

export function tocBodyXml(entries: readonly TocEntry[]): string {
  const title = `<w:p><w:pPr><w:spacing w:before="120" w:after="120"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr>${FONT}<w:b/><w:sz w:val="28"/></w:rPr><w:t>MỤC LỤC</w:t></w:r></w:p>`;
  const begin = `${char("begin", ' w:dirty="true"')}<w:r>${RPR}<w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r>${char("separate")}`;
  const lines = entries.map((entry, i) => paragraph(entry.level, `${i === 0 ? begin : ""}${text(entry.text)}`));
  return `${title}${lines.join("")}<w:p>${char("end")}</w:p>`;
}

export const tocPackage = (entries: readonly TocEntry[], docDefaultsXml?: string): string => flatOpc({ bodyXml: tocBodyXml(entries), stylesXml: TOC_STYLES, docDefaultsXml });
