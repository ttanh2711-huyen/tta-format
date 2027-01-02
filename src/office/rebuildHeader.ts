import { planHeaderRebuild, type HeaderRebuildPlan } from "../checker/headerRebuild";
import { QUOC_HIEU } from "../ooxml/headerBlock";
import { recipientKey } from "../rules/reportRecipients";
import type { StandardProfile } from "../standards/types";
import { insertHeaderBlock, type InsertResult } from "./insertHeader";
import { readCheckDocument } from "./readDocument";
import { assertNoLegacy } from "./legacyGuard";

/** Chỉ đọc: nội dung khối đầu cũ đã tách và chuẩn hoá, kèm vùng sẽ xoá. */
export async function previewHeaderRebuild(profile: StandardProfile): Promise<HeaderRebuildPlan | { error: string }> {
  return planHeaderRebuild(await readCheckDocument(), profile);
}

/**
 * Xoá khối đầu cũ (từ đầu văn bản tới hết trích yếu, "Kính gửi"; bảng xoá cả bảng) rồi chèn khối đầu mới `bodyXml`.
 * Vùng cũ được đọc lại ngay trước khi xoá, để không xoá nhầm nếu văn bản đã đổi sau lúc xem trước.
 * `noiNhan`: cơ quan nhận đưa xuống "Nơi nhận" của khối cuối có sẵn (báo cáo gửi ngang cấp).
 */
export async function rebuildHeader(profile: StandardProfile, bodyXml: string, noiNhan: readonly string[] = []): Promise<InsertResult & { noiNhanMoved: boolean }> {
  const doc = await readCheckDocument();
  const plan = planHeaderRebuild(doc, profile);
  if ("error" in plan) throw new Error(plan.error);
  const clean = (s: string): string => s.replace(/\s+/g, " ").trim();
  const expected = doc.paragraphs.slice(0, plan.end + 1).map((p) => clean(p.resolved.text));
  await Word.run(async (context) => {
    await assertNoLegacy(context, context.document.body);
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load("items/text,items/tableNestingLevel");
    await context.sync();
    const range = paragraphs.items.slice(0, plan.end + 1);
    // An toàn: chữ từng đoạn trong Word phải khớp với nội dung đã đọc (hộp chữ, đối tượng lồng làm lệch thứ tự đoạn).
    if (range.length !== expected.length || range.some((p, i) => clean(p.text) !== expected[i])) {
      throw new Error("Đầu văn bản có hộp chữ hoặc đối tượng lồng nên không xác định chắc vùng khối đầu cũ; chưa xoá gì. Hãy chèn khối đầu mới ở mục Khối đầu rồi xoá khối cũ bằng tay.");
    }
    // Bảng: xoá một lần qua đoạn đầu tiên của mỗi bảng; đoạn ngoài bảng xoá từng đoạn, từ dưới lên.
    const tables = range.filter((p, i) => p.tableNestingLevel > 0 && (i === 0 || range[i - 1].tableNestingLevel === 0)).map((p) => p.parentTable);
    for (const p of [...range].reverse()) if (p.tableNestingLevel === 0) p.delete();
    for (const table of tables) table.delete();
    await context.sync();
  });
  const result = await insertHeaderBlock(bodyXml, profile.headerKind === "dang" ? profile.identifyingTitle : QUOC_HIEU);
  return { ...result, noiNhanMoved: noiNhan.length === 0 || (await moveToNoiNhan(noiNhan)) };
}

/**
 * Thêm cơ quan nhận vào danh sách "Nơi nhận" (bảng cuối văn bản): thay mục "Như trên" (không còn "Kính gửi") hoặc
 * chèn lên đầu danh sách, mỗi nơi "- Tên;", bỏ nơi đã có. Không thấy "Nơi nhận" thì trả false để báo người dùng.
 */
async function moveToNoiNhan(names: readonly string[]): Promise<boolean> {
  return Word.run(async (context) => {
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load("items/text,items/tableNestingLevel");
    await context.sync();
    const items = paragraphs.items;
    let labelIndex = -1;
    for (let i = items.length - 1; i >= 0; i--) {
      if (items[i].tableNestingLevel > 0 && /^\s*Nơi nhận/u.test(items[i].text)) {
        labelIndex = i;
        break;
      }
    }
    if (labelIndex < 0) return false;
    const list: Word.Paragraph[] = [];
    for (let i = labelIndex + 1; i < items.length && /^\s*[-–—+•]/u.test(items[i].text); i++) list.push(items[i]);
    const lines = names.filter((name) => !list.some((p) => recipientKey(p.text) === recipientKey(name))).map((name) => `- ${name};`);
    const nhuTren = list.find((p) => recipientKey(p.text) === "như trên");
    if (nhuTren) {
      if (lines.length === 0) nhuTren.delete();
      else {
        nhuTren.insertText(lines[0], "Replace");
        let previous = nhuTren;
        for (const line of lines.slice(1)) previous = previous.insertParagraph(line, "After");
      }
    } else if (list.length > 0) {
      // Chèn trước mục đầu tiên để mang đúng định dạng của danh sách.
      for (const line of lines) list[0].insertParagraph(line, "Before");
    } else {
      let previous = items[labelIndex];
      for (const line of lines) {
        previous = previous.insertParagraph(line, "After");
        previous.font.set({ bold: false, italic: false, underline: "None" });
      }
    }
    await context.sync();
    return true;
  });
}
