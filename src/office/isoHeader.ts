import { isIsoLine } from "../ooxml/isoLine";

const SIZE_PT = 11;

/**
 * Ghi (hoặc bỏ, khi `line` là null) dòng thông tin ISO ở đầu trang của mọi phần, căn phải, dưới số trang nếu có. Dòng cũ do add-in
 * ghi được thay, chữ khác ở đầu trang giữ nguyên. Trả về số đầu trang đã ghi hoặc đã bỏ.
 */
export async function writeIsoLine(line: string | null): Promise<{ headers: number; firstPageUnknown: boolean }> {
  const canReadFirst = Office.context.requirements.isSetSupported("WordApiDesktop", "1.3");
  return Word.run(async (context) => {
    const sections = context.document.sections;
    sections.load("items");
    await context.sync();
    if (canReadFirst) {
      sections.items.forEach((section) => section.pageSetup.load("differentFirstPageHeaderFooter"));
      await context.sync();
    }
    const headers = sections.items.flatMap((section) => [section.getHeader("Primary"), ...(canReadFirst && section.pageSetup.differentFirstPageHeaderFooter ? [section.getHeader("FirstPage")] : [])]);
    headers.forEach((header) => header.paragraphs.load("items/text"));
    await context.sync();
    let changed = 0;
    for (const header of headers) {
      const own = header.paragraphs.items.filter((paragraph) => isIsoLine(paragraph.text));
      if (line === null) {
        // Đoạn duy nhất của đầu trang không xoá được, chỉ xoá chữ.
        own.forEach((paragraph) => (header.paragraphs.items.length === 1 ? paragraph.clear() : paragraph.delete()));
        changed += own.length > 0 ? 1 : 0;
        continue;
      }
      const only = header.paragraphs.items.length === 1 && header.paragraphs.items[0].text.trim() === "" ? header.paragraphs.items[0] : undefined;
      const target = own[0] ?? only;
      if (target) target.insertText(line, "Replace");
      const paragraph = target ?? header.insertParagraph(line, "End");
      own.slice(1).forEach((extra) => extra.delete());
      paragraph.alignment = "Right";
      paragraph.firstLineIndent = 0;
      paragraph.spaceBefore = 0;
      paragraph.spaceAfter = 0;
      paragraph.font.name = "Times New Roman";
      paragraph.font.size = SIZE_PT;
      paragraph.font.bold = false;
      paragraph.font.italic = false;
      changed += 1;
    }
    await context.sync();
    return { headers: changed, firstPageUnknown: !canReadFirst };
  });
}
