import { cleanNguoiSoan, hasNguoiSoan, isLuuLine } from "../ooxml/nguoiSoan";

/**
 * Hạ chữ viết tắt người soạn ở dòng "Lưu: ..." của văn bản đang mở xuống dưới (như chọn chữ rồi bấm Home > Subscript). Chỉ đổi kiểu chữ,
 * không thêm chữ. Trả về số dòng đã sửa và số dòng Lưu tìm thấy.
 */
export async function lowerNguoiSoan(nguoiSoan: string): Promise<{ lines: number; changed: number }> {
  const name = cleanNguoiSoan(nguoiSoan);
  return Word.run(async (context) => {
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load("items/text");
    await context.sync();
    const lines = paragraphs.items.filter((p) => isLuuLine(p.text));
    const found = lines.filter((p) => hasNguoiSoan(p.text, name)).map((p) => p.search(name, { matchCase: true }));
    for (const ranges of found) ranges.load("items");
    await context.sync();
    let changed = 0;
    for (const { items } of found) {
      if (items.length === 0) continue;
      // Chữ viết tắt đứng cuối dòng nên lấy chỗ khớp cuối cùng.
      items[items.length - 1].font.subscript = true;
      changed += 1;
    }
    await context.sync();
    return { lines: lines.length, changed };
  });
}
