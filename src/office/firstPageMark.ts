import { CIRCULATION_NOTES } from "../standards/hd05/extras";
import { isPageSetupSupported } from "./pageSetup";

export interface FirstPageMarkResult {
  verified: boolean;
  note: string;
}

const clean = (text: string): string => text.replace(/\s+/g, " ").trim().toUpperCase();

/** Chỉ dẫn cũ (do add-in ghi hoặc gõ tay) để thay, không chồng hai dòng. */
export const isCirculationNote = (text: string): boolean => (CIRCULATION_NOTES as readonly string[]).includes(clean(text));

/**
 * Ghi chỉ dẫn phạm vi lưu hành ("TÀI LIỆU HỘI NGHỊ", "XEM XONG TRẢ LẠI") ở góc phải trang đầu, cách mép trên 10 mm (Hướng dẫn 05,
 * Phần II, Mục II.4.1): đặt trong đầu trang riêng của trang thứ nhất, vì vùng nội dung bắt đầu ở 20 mm. Bật "trang đầu khác biệt"
 * cho phần đầu tiên nếu chưa bật (trang thứ nhất vốn không hiện số trang).
 */
export async function writeFirstPageMark(text: string, sizePt: number): Promise<FirstPageMarkResult> {
  const value = clean(text);
  if (value === "") return { verified: false, note: "Hãy nhập chỉ dẫn." };
  if (!isPageSetupSupported()) return { verified: false, note: "Bản Word này không cho add-in ghi đầu trang riêng của trang thứ nhất. Hãy bấm đúp vào đầu trang 1, chọn Different First Page rồi gõ chỉ dẫn, căn phải." };
  return Word.run(async (context) => {
    const section = context.document.sections.getFirst();
    section.pageSetup.load("differentFirstPageHeaderFooter,headerDistance");
    await context.sync();
    if (!section.pageSetup.differentFirstPageHeaderFooter) section.pageSetup.differentFirstPageHeaderFooter = true;
    const header = section.getHeader("FirstPage");
    header.paragraphs.load("items/text");
    await context.sync();
    const items = header.paragraphs.items;
    const old = items.find((paragraph) => isCirculationNote(paragraph.text) || clean(paragraph.text) === value);
    const target = old ?? (items.length === 1 && items[0].text.trim() === "" ? items[0] : undefined);
    if (target) target.insertText(value, "Replace");
    const paragraph = target ?? header.insertParagraph(value, "Start");
    paragraph.alignment = "Right";
    paragraph.firstLineIndent = 0;
    paragraph.spaceBefore = 0;
    paragraph.spaceAfter = 0;
    paragraph.font.name = "Times New Roman";
    paragraph.font.size = sizePt;
    paragraph.font.bold = true;
    paragraph.font.italic = false;
    header.load("text");
    await context.sync();
    const distanceMm = (section.pageSetup.headerDistance * 25.4) / 72;
    const far = Math.abs(distanceMm - 10) > 1 ? ` Đầu trang đang cách mép trên ${Math.round(distanceMm)} mm; chạy "Thiết lập trang" để về 10 mm.` : "";
    const ok = header.text.includes(value);
    return { verified: ok && far === "", note: ok ? `Đã ghi "${value}" ở góc phải trang đầu.${far}` : "Đã ghi nhưng đọc lại không thấy; hãy kiểm tra đầu trang 1." };
  });
}
