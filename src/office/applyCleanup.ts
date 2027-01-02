import { cleanupBlocks, type CleanupItem } from "../checker/cleanup";
import type { Fix } from "../checker/types";
import { rewriteCleanup } from "../ooxml/cleanupRewrite";
import { stripBodySectPr } from "../ooxml/exactSpacing";
import { applyFixes, type ApplyFixResult } from "./applyFix";

/**
 * Áp các chỗ dọn đã chọn: chuyển mã và dấu cách trước (không đổi số đoạn), rồi gộp, sửa, xoá đoạn từ cuối văn bản lên.
 */
export async function applyCleanup(items: readonly CleanupItem[]): Promise<ApplyFixResult> {
  const fixes = items.map((item) => item.fix).filter((fix): fix is Fix => fix !== undefined);
  const first = fixes.length === 0 ? { applied: 0, skipped: [] } : await applyFixes(fixes);
  const blocks = cleanupBlocks(items);
  if (blocks.length === 0) return first;

  return Word.run(async (context) => {
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load("items/text");
    await context.sync();
    const skipped = [...first.skipped];
    const countBefore = paragraphs.items.length;
    let applied = 0;
    let removed = 0;
    for (const block of blocks) {
      const start = paragraphs.items[block.index];
      const end = paragraphs.items[block.end];
      if (!start || !end) {
        skipped.push(`Đoạn số ${block.index + 1}: không còn trong văn bản`);
        continue;
      }
      if (block.remove) {
        if (start.text.trim() !== "") {
          skipped.push(`Đoạn số ${block.index + 1}: không còn là dòng trống`);
          continue;
        }
        start.delete();
        applied += 1;
        removed += 1;
        continue;
      }
      const range = block.end === block.index ? start.getRange("Whole") : start.getRange("Whole").expandTo(end.getRange("Whole"));
      const ooxml = range.getOoxml();
      await context.sync();
      const result = rewriteCleanup(stripBodySectPr(ooxml.value), block);
      if (result.changed === 0) {
        skipped.push(`Đoạn số ${block.index + 1}: không đọc được cấu trúc đoạn`);
        continue;
      }
      range.insertOoxml(result.xml, "Replace");
      applied += 1;
      removed += block.end - block.index;
    }
    await context.sync();
    const after = context.document.body.paragraphs;
    after.load("items");
    await context.sync();
    if (after.items.length !== countBefore - removed) {
      skipped.push(`Số đoạn sau khi dọn là ${after.items.length}, dự kiến ${countBefore - removed}: kiểm tra lại văn bản, cần thì bấm "Hoàn tác"`);
    }
    return { applied: first.applied + applied, skipped };
  });
}
