import { textParagraphs, type TextParagraph } from "../compare/soSanh";
import { extractDocModel } from "../rules/docModel";

/** Chữ của từng đoạn trong thân văn bản đang mở; chỉ đọc. */
export async function readOpenText(): Promise<TextParagraph[]> {
  return Word.run(async (context) => {
    const ooxml = context.document.body.getOoxml();
    await context.sync();
    return textParagraphs(extractDocModel({ documentXml: ooxml.value }));
  });
}
