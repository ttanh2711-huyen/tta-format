import type { TocEntry } from "../checker/toc";
import { tocPackage } from "../ooxml/tocField";
import { readDocDefaults } from "./docDefaults";

export interface TocResult {
  marked: number;
  /** Số trang đã được Word tính; false thì người dùng bấm F9 trong mục lục. */
  updated: boolean;
  problems: string[];
}

export function isTocSupported(): boolean {
  return Office.context.requirements.isSetSupported("WordApi", "1.3");
}

/**
 * Đặt Outline level cho các đề mục đã chọn rồi chèn mục lục ở vị trí con trỏ. Bản Word có API trường thì cập nhật luôn số
 * trang.
 */
export async function insertToc(entries: readonly TocEntry[]): Promise<TocResult> {
  return Word.run(async (context) => {
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load("items/text");
    const selection = context.document.getSelection();
    selection.load("isEmpty");
    selection.paragraphs.load("items/tableNestingLevel");
    await context.sync();
    // Chèn là thay vùng chọn: đang bôi đen chữ thì dừng để không mất chữ.
    if (!selection.isEmpty) throw new Error("Đang bôi đen chữ. Bấm vào một dòng trống ở chỗ muốn có mục lục rồi thử lại.");
    if (selection.paragraphs.items.some((p) => p.tableNestingLevel > 0)) throw new Error("Con trỏ đang ở trong bảng. Đặt con trỏ vào một dòng trống ở chỗ muốn có mục lục.");
    const problems: string[] = [];
    const clean = (s: string): string => s.replace(/\s+/g, " ").trim();
    let marked = 0;
    for (const entry of entries) {
      const paragraph = paragraphs.items[entry.index];
      if (!paragraph || clean(paragraph.text) !== entry.text) {
        problems.push(`"${entry.text}": đoạn đã đổi sau lúc dò`);
        continue;
      }
      paragraph.outlineLevel = entry.level;
      marked += 1;
    }
    if (marked === 0) throw new Error("Không còn đề mục nào khớp; hãy dò lại.");
    const defaults = await readDocDefaults(context);
    context.document.getSelection().insertOoxml(tocPackage(entries, defaults), "Replace");
    await context.sync();

    let updated = false;
    if (Office.context.requirements.isSetSupported("WordApi", "1.5")) {
      try {
        const fields = context.document.body.fields;
        fields.load("items/code");
        await context.sync();
        const toc = fields.items.find((field) => /^\s*TOC\b/.test(field.code));
        if (toc) {
          toc.updateResult();
          await context.sync();
          updated = true;
        }
      } catch {
        updated = false;
      }
    }
    return { marked, updated, problems };
  });
}
