import type { Change } from "../compare/soSanh";
import { planSearch, type SearchPiece } from "../compare/timChu";

export const HIGHLIGHT = "#FFFF00";

export interface HighlightResult {
  /** Số chỗ đã tô. */
  done: number;
  /** Thay đổi có chỗ không xác định chắc được nên không tô. */
  uncertain: Change[];
}

/**
 * Tô nền vàng chữ thêm hoặc sửa. Đoạn có chữ khác với lúc so (vừa gõ thêm) hoặc chữ không tìm lại được chắc chắn thì không tô
 * và trả về trong `uncertain`. Ghi trong một lần Word.run.
 */
export async function highlightChanges(changes: readonly Change[]): Promise<HighlightResult> {
  return Word.run(async (context) => {
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load("items/text");
    await context.sync();
    const targets: Array<{ change: Change; first: SearchPiece; firstFound: Word.RangeCollection; last?: SearchPiece; lastFound?: Word.RangeCollection }> = [];
    const uncertain = new Set<Change>();
    const search = (paragraph: Word.Paragraph, piece: SearchPiece): Word.RangeCollection => {
      const found = paragraph.search(piece.text, { matchCase: true });
      found.load("items");
      return found;
    };
    for (const change of changes) {
      const paragraph = change.index === undefined ? undefined : paragraphs.items[change.index];
      for (const span of change.spans) {
        const plan = paragraph && planSearch(paragraph.text, change.after, span);
        if (!paragraph || !plan) uncertain.add(change);
        else targets.push({ change, first: plan.first, firstFound: search(paragraph, plan.first), last: plan.last, lastFound: plan.last && search(paragraph, plan.last) });
      }
    }
    await context.sync();
    let done = 0;
    for (const { change, first, firstFound, last, lastFound } of targets) {
      const sure = firstFound.items.length === first.total && (!last || lastFound?.items.length === last.total);
      if (!sure) {
        uncertain.add(change);
        continue;
      }
      const start = firstFound.items[first.occurrence];
      const range = last && lastFound ? start.expandTo(lastFound.items[last.occurrence]) : start;
      range.font.highlightColor = HIGHLIGHT;
      done += 1;
    }
    await context.sync();
    return { done, uncertain: changes.filter((change) => uncertain.has(change)) };
  });
}

/** Bỏ nền tô của cả thân văn bản trước khi trình. */
export async function clearHighlights(): Promise<void> {
  await Word.run(async (context) => {
    context.document.body.font.highlightColor = null as unknown as string;
    await context.sync();
  });
}
