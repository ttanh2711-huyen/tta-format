import { fitSteps } from "../checker/fitPage";
import type { StandardProfile } from "../standards/types";
import { applyFixes } from "./applyFix";
import { countLegacy, LEGACY_BLOCKED } from "./legacyGuard";
import { readCheckDocument } from "./readDocument";
import { restoreSnapshot, takeSnapshot, type DocumentSnapshot } from "./snapshot";

export type FitResult =
  | { kind: "already" }
  | { kind: "tooLong"; pages: number }
  | { kind: "done"; steps: string[]; snapshot: DocumentSnapshot }
  | { kind: "failed"; tried: string[]; problems: string[] };

export function isFitPageSupported(): boolean {
  return Office.context.requirements.isSetSupported("WordApiDesktop", "1.2");
}

async function pageCount(): Promise<number> {
  return Word.run(async (context) => {
    const pages = context.document.body.getRange("Whole").pages;
    pages.load("items");
    await context.sync();
    return pages.items.length;
  });
}

/**
 * Thử lần lượt từng bước thu gọn, đếm lại số trang sau mỗi bước và dừng khi còn một trang. Không đạt thì đưa văn bản về như
 * trước khi bấm.
 */
export async function fitToOnePage(profile: StandardProfile): Promise<FitResult> {
  const pages = await pageCount();
  if (pages <= 1) return { kind: "already" };
  if (pages > 2) return { kind: "tooLong", pages };
  await Word.run(async (context) => {
    const ooxml = context.document.body.getOoxml();
    await context.sync();
    if (countLegacy(ooxml.value) > 0) throw new Error(LEGACY_BLOCKED);
  });
  const snapshot = await takeSnapshot();
  const done: string[] = [];
  try {
    for (const step of fitSteps(profile)) {
      // Đổi lề cần API thiết lập trang; Word chưa có thì bỏ bước này.
      if (step.id === "margins" && !Office.context.requirements.isSetSupported("WordApiDesktop", "1.3")) continue;
      const fixes = step.fixes(await readCheckDocument());
      if (fixes.length === 0) continue;
      await applyFixes(fixes);
      done.push(step.label);
      if ((await pageCount()) <= 1) return { kind: "done", steps: done, snapshot };
    }
  } catch (error) {
    await restoreSnapshot(snapshot);
    throw error;
  }
  const problems = done.length === 0 ? [] : (await restoreSnapshot(snapshot)).problems;
  return { kind: "failed", tried: done, problems };
}
