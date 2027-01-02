import type { Fix } from "../checker/types";
import { rewriteKeepNext } from "../ooxml/keepNext";
import { rewriteLegacy } from "../ooxml/legacyRewrite";
import { rewriteTitleLine } from "../ooxml/lineShape";
import { rewriteNoBreak } from "../ooxml/noBreak";
import { stripBodySectPr } from "../ooxml/exactSpacing";
import { mmToPt } from "../standards/units";
import { rewriteWithExact } from "./formatBody";
import { applyPageNumbers } from "./pageNumber";

export interface ApplyFixResult {
  applied: number;
  /** Cách sửa không áp dụng được, kèm lý do. */
  skipped: string[];
}

/**
 * Áp dụng các cách sửa lên tài liệu trong một lần Word.run (nên Ctrl+Z hoàn tác được trọn một lần). Cách sửa trên
 * đoạn chỉ đụng đoạn có chỉ số `index`; cách sửa trang chỉ đụng phần có số thứ tự `section`. Giãn dòng Exactly phải
 * ghi lại đoạn bằng OOXML (API không đặt được), nên bình luận gắn trong đoạn đó có thể không còn.
 */
export async function applyFixes(fixes: readonly Fix[]): Promise<ApplyFixResult> {
  const pageNumber = fixes.find((fix) => fix.kind === "pageNumber");
  const rest = fixes.filter((fix) => fix.kind !== "pageNumber");
  const result = rest.length === 0 ? { applied: 0, skipped: [] } : await applyDocumentFixes(rest);
  if (pageNumber?.kind !== "pageNumber") return result;
  // Số trang nằm ở header nên chạy riêng, sau các cách sửa trên thân văn bản.
  const numbered = await applyPageNumbers({ sizePt: pageNumber.sizePt, hideFirst: true }, { markAppendices: pageNumber.appendices });
  return { applied: result.applied + (numbered.changed > 0 ? 1 : 0), skipped: [...result.skipped, ...numbered.problems.map((problem) => `${pageNumber.label}: ${problem}`)] };
}

async function applyDocumentFixes(fixes: readonly Exclude<Fix, { kind: "pageNumber" }>[]): Promise<ApplyFixResult> {
  return Word.run(async (context) => {
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load("items/text");
    const pageApi = Office.context.requirements.isSetSupported("WordApiDesktop", "1.3");
    const sections = context.document.sections;
    sections.load("items");
    await context.sync();
    const skipped: string[] = [];
    let applied = 0;

    const searches = fixes.map((fix) => {
      if (fix.kind !== "replace") return undefined;
      const paragraph = paragraphs.items[fix.index];
      if (!paragraph) return undefined;
      const found = paragraph.search(fix.find, { matchCase: true });
      found.load("items");
      return found;
    });
    await context.sync();

    // Nhiều chỗ thay chữ trên một đoạn: tìm và thay lần lượt, mỗi chỗ một lượt tìm sau khi chỗ trước đã thay.
    for (const fix of fixes) {
      if (fix.kind !== "edits") continue;
      const paragraph = paragraphs.items[fix.index];
      if (!paragraph) continue;
      let done = 0;
      for (const edit of fix.edits) {
        const found = paragraph.search(edit.find, { matchCase: true });
        found.load("items");
        await context.sync();
        if (found.items.length === 0) continue;
        found.items[0].insertText(edit.replacement, "Replace");
        await context.sync();
        done += 1;
      }
      if (done < fix.edits.length) skipped.push(`${fix.label}: ${fix.edits.length - done} chỗ không tìm thấy chữ cần sửa (có thể đã được sửa)`);
    }

    const exact: Array<{ paragraph: Word.Paragraph; pt: number }> = [];
    const rewrites: OoxmlRewriteItem[] = [];
    fixes.forEach((fix, i) => {
      if (fix.kind === "page") {
        // Word 2016, 2019, 2021 không có API thiết lập trang: không sửa được khổ giấy, lề bằng add-in.
        if (!pageApi) {
          skipped.push(`${fix.label}: bản Word này không cho add-in đặt khổ giấy, lề (cần Microsoft 365); hãy đặt trong Layout > Margins hoặc dùng bộ macro VBA`);
          return;
        }
        const section = sections.items[fix.section - 1];
        if (!section) {
          skipped.push(`${fix.label}: không còn phần ${fix.section}`);
          return;
        }
        if (fix.paper) section.pageSetup.set({ paperSize: fix.paper, orientation: fix.landscape ? "Landscape" : "Portrait" });
        applied += 1;
        return;
      }
      const paragraph = paragraphs.items[fix.index];
      if (!paragraph) {
        skipped.push(`${fix.label}: không còn đoạn số ${fix.index + 1}`);
        return;
      }
      if (fix.kind === "font") {
        if (fix.name !== undefined) paragraph.font.name = fix.name;
        if (fix.bold !== undefined) paragraph.font.bold = fix.bold;
        if (fix.italic !== undefined) paragraph.font.italic = fix.italic;
        if (fix.underline !== undefined) paragraph.font.underline = fix.underline ? "Single" : "None";
        if (fix.sizePt !== undefined) paragraph.font.size = fix.sizePt;
        if (fix.color !== undefined) paragraph.font.color = fix.color;
        applied += 1;
      } else if (fix.kind === "paragraph") {
        if (fix.align) paragraph.alignment = fix.align === "center" ? "Centered" : "Justified";
        if (fix.firstLineIndentMm !== undefined) paragraph.firstLineIndent = mmToPt(fix.firstLineIndentMm);
        if (fix.spaceBeforePt !== undefined) paragraph.spaceBefore = fix.spaceBeforePt;
        if (fix.spaceAfterPt !== undefined) paragraph.spaceAfter = fix.spaceAfterPt;
        if (fix.lineMultiple !== undefined) paragraph.lineSpacing = fix.lineMultiple * 12;
        applied += 1;
      } else if (fix.kind === "exact") {
        exact.push({ paragraph, pt: fix.pt });
        applied += 1;
      } else if (fix.kind === "fitTable") {
        // Layout > AutoFit > AutoFit Window; cần WordApi 1.3.
        paragraph.parentTable.autoFitWindow();
        applied += 1;
      } else if (fix.kind === "repeatHeader") {
        // Layout > Repeat Header Rows; cần WordApi 1.3.
        paragraph.parentTable.headerRowCount = fix.rows;
        applied += 1;
      } else if (fix.kind === "legacy") {
        rewrites.push({ index: fix.index, label: fix.label, rewrite: rewriteLegacy, unchangedNote: LEGACY_UNCHANGED });
      } else if (fix.kind === "noBreak" || fix.kind === "keepNext") {
        rewrites.push({ index: fix.index, label: fix.label, rewrite: fix.kind === "noBreak" ? rewriteNoBreak : rewriteKeepNext, unchangedNote: fix.kind === "noBreak" ? NO_BREAK_UNCHANGED : KEEP_NEXT_UNCHANGED });
      } else if (fix.kind === "titleLine") {
        rewrites.push({ index: fix.index, label: fix.label, rewrite: (xml) => rewriteTitleLine(xml, fix.lengthMm, fix.sizePt), unchangedNote: TITLE_LINE_UNCHANGED });
      } else if (fix.kind === "edits") {
        applied += 1;
      } else if (fix.kind === "insertAfter" || fix.kind === "split") {
        // Cách sửa làm lệch chỉ số các đoạn sau: chạy sau cùng, xem `addParagraphs`.
        return;
      } else {
        const found = searches[i];
        if (found && found.items.length > 0) {
          found.items[0].insertText(fix.replacement, "Replace");
          applied += 1;
        } else {
          skipped.push(`${fix.label}: không tìm thấy chữ cần sửa (có thể đã được sửa)`);
        }
      }
    });
    await context.sync();

    // Lề đặt sau khổ giấy: đổi khổ giấy có thể làm Word tính lại lề.
    for (const fix of fixes) {
      if (fix.kind !== "page" || !pageApi) continue;
      const section = sections.items[fix.section - 1];
      if (!section) continue;
      const m = fix.marginsMm ?? {};
      section.pageSetup.set({
        ...(m.top === undefined ? {} : { topMargin: mmToPt(m.top) }),
        ...(m.bottom === undefined ? {} : { bottomMargin: mmToPt(m.bottom) }),
        ...(m.left === undefined ? {} : { leftMargin: mmToPt(m.left) }),
        ...(m.right === undefined ? {} : { rightMargin: mmToPt(m.right) }),
        ...(fix.headerDistanceMm === undefined ? {} : { headerDistance: mmToPt(fix.headerDistanceMm) }),
      });
    }
    await context.sync();

    for (const { paragraph, pt } of exact) await rewriteWithExact(context, [paragraph], pt);
    applied += await rewriteParagraphsOoxml(context, rewrites, skipped);
    applied += await addParagraphs(context, fixes, skipped);
    return { applied, skipped };
  });
}

/**
 * Thêm đoạn, tách đoạn: chạy sau mọi cách sửa khác vì các cách đó tìm đoạn theo chỉ số; đi từ cuối văn bản lên để chỗ chưa xử lý không
 * bị lệch. Trả về số cách sửa đã áp.
 */
async function addParagraphs(context: Word.RequestContext, fixes: readonly Fix[], skipped: string[]): Promise<number> {
  const items = fixes.flatMap((fix) => (fix.kind === "insertAfter" || fix.kind === "split" ? [fix] : [])).sort((a, b) => b.index - a.index);
  if (items.length === 0) return 0;
  const fresh = context.document.body.paragraphs;
  fresh.load("items/text");
  await context.sync();
  const found = items.map((fix) => {
    const paragraph = fresh.items[fix.index];
    if (!paragraph || fix.kind !== "split") return undefined;
    const matches = paragraph.search(fix.find, { matchCase: true });
    matches.load("items");
    return matches;
  });
  await context.sync();
  let done = 0;
  items.forEach((fix, i) => {
    const paragraph = fresh.items[fix.index];
    if (!paragraph) return; // Đã ghi lý do ở vòng chính.
    if (fix.kind === "split") {
      const match = found[i]?.items[0];
      if (!match) {
        skipped.push(`${fix.label}: không tìm thấy chữ cần sửa (có thể đã được sửa)`);
        return;
      }
      // Ký tự xuống dòng trong insertText tạo đoạn mới, giữ định dạng đoạn; chữ đứng sau giữ định dạng chữ của nó.
      match.insertText(`${fix.replacement}\n`, "Replace");
    } else {
      const added = paragraph.insertParagraph(fix.text, "After");
      added.alignment = fix.align === "center" ? "Centered" : "Left";
      added.firstLineIndent = 0;
      added.font.name = "Times New Roman";
      added.font.bold = fix.bold ?? false;
      added.font.italic = fix.italic ?? false;
      added.font.underline = "None";
      if (fix.sizePt !== undefined) added.font.size = fix.sizePt;
    }
    done += 1;
  });
  await context.sync();
  return done;
}

const LEGACY_UNCHANGED = "không chuyển mã được (không đọc được phông của đoạn); chuyển bằng công cụ chuyển mã của bộ gõ (Unikey, EVKey)";
const NO_BREAK_UNCHANGED = 'không đổi được tự động (số hiệu bị chia qua nhiều đoạn chữ định dạng khác nhau); bôi đen dấu "-" rồi bấm Ctrl+Shift+-';
const KEEP_NEXT_UNCHANGED = 'không đặt được tự động (đoạn đã có "Keep with next" hoặc không đọc được đoạn); đặt trong Paragraph > Line and Page Breaks';

const TITLE_LINE_UNCHANGED = "không vẽ được tự động (đoạn có hình khác hoặc không đọc được đoạn); vẽ bằng Insert > Shapes > Line, giữ Shift khi kéo";

interface OoxmlRewriteItem {
  index: number;
  label: string;
  /** Sửa gói OOXML của đoạn; `changed` là số chỗ đã sửa (0 nghĩa là không sửa được). */
  rewrite: (xml: string) => { xml: string; changed: number };
  /** Lý do ghi vào `skipped` khi không sửa được. */
  unchangedNote: string;
}

/**
 * Sửa đoạn bằng cách đọc OOXML của đoạn, sửa, rồi ghi lại đoạn (cùng cách với giãn dòng Exactly: bình luận gắn trong đoạn
 * đó có thể không còn). Dùng cho thay thế gạch nối không ngắt và "Keep with next", những thứ API Word không đặt được cho
 * một đoạn. Đọc lại danh sách đoạn sau các bước trước vì ghi lại đoạn có thể làm đối tượng đoạn cũ không còn dùng được.
 * Số đoạn phải giữ nguyên; nếu đổi thì báo. Trả về số đoạn đã sửa.
 */
async function rewriteParagraphsOoxml(context: Word.RequestContext, items: readonly OoxmlRewriteItem[], skipped: string[]): Promise<number> {
  if (items.length === 0) return 0;
  const fresh = context.document.body.paragraphs;
  fresh.load("items/text");
  await context.sync();
  const countBefore = fresh.items.length;
  // Nhiều cách sửa trên cùng một đoạn phải nối tiếp nhau trên một bản OOXML, nếu không lần ghi sau xoá mất lần trước.
  const targets = [...new Set(items.map((item) => item.index))].flatMap((index) => {
    const group = items.filter((item) => item.index === index);
    const paragraph = fresh.items[index];
    if (!paragraph) for (const item of group) skipped.push(`${item.label}: không còn đoạn số ${index + 1}`);
    return paragraph ? [{ group, paragraph }] : [];
  });
  const ooxmls = targets.map(({ paragraph }) => paragraph.getOoxml());
  await context.sync();
  let done = 0;
  targets.forEach(({ group, paragraph }, i) => {
    let xml = stripBodySectPr(ooxmls[i].value);
    let changed = 0;
    for (const item of group) {
      const result = item.rewrite(xml);
      if (result.changed === 0) {
        skipped.push(`${item.label}: ${item.unchangedNote}`);
        continue;
      }
      xml = result.xml;
      changed += 1;
    }
    if (changed === 0) return;
    paragraph.getRange("Whole").insertOoxml(xml, "Replace");
    done += changed;
  });
  await context.sync();
  const after = context.document.body.paragraphs;
  after.load("items");
  await context.sync();
  if (after.items.length !== countBefore) skipped.push(`Ghi lại đoạn bằng OOXML: số đoạn đổi từ ${countBefore} thành ${after.items.length}; kiểm tra lại văn bản (Ctrl+Z hoàn tác được)`);
  return done;
}
