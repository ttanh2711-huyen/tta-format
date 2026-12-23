import { parseAppendixLabel } from "../ooxml/appendixLabel";
import { sectionOf } from "./documentModel";
import type { CheckDocument, Fix } from "./types";

/** Sửa chỉ định dạng, không đổi chữ: được phép chạy tự động trong "Chỉnh toàn bộ". */
export function isFormatOnly(fix: Fix): boolean {
  return fix.kind === "font" || fix.kind === "fitTable" || fix.kind === "repeatHeader";
}

const countAppendixLabels = (doc: CheckDocument): number =>
  doc.paragraphs.filter((p) => !p.inTable && (p.resolved.text.trim() === "" ? p.resolved.autoAppendix === true || /PhuLucSo$/u.test(p.styleName ?? "") : parseAppendixLabel(p.resolved.text)?.inline === false)).length;

/** Chỉ số đoạn mà cách sửa tác động; không có với cách sửa trang. */
export function fixIndex(fix: Fix): number | undefined {
  return fix.kind === "page" || fix.kind === "pageNumber" ? undefined : fix.index;
}

/**
 * Áp một cách sửa lên bản sao của tài liệu kiểm tra: chỉ đoạn có chỉ số `fix.index` (hoặc phần `fix.section`) thay đổi. Dùng để xem
 * trước và để kiểm tra lại sau khi sửa mà không cần gọi Word.
 */
export function applyFix(doc: CheckDocument, fix: Fix): CheckDocument {
  if (fix.kind === "insertAfter") {
    // Đoạn mới nằm cùng ô bảng (nếu có) với đoạn đứng trước; các đoạn sau được dồn chỉ số như trong Word.
    const paragraphs: CheckDocument["paragraphs"] = [];
    for (const p of doc.paragraphs) {
      if (p.index > fix.index) paragraphs.push({ ...p, index: p.index + 1 });
      else paragraphs.push(p);
      if (p.index === fix.index) {
        paragraphs.push({
          index: p.index + 1,
          inTable: p.inTable,
          table: p.table,
          resolved: { kind: "paragraph", text: fix.text, align: fix.align, sizePt: fix.sizePt, bold: fix.bold ?? false, italic: fix.italic ?? false },
        });
      }
    }
    return { ...doc, paragraphs };
  }
  if (fix.kind === "fitTable") {
    const page = doc.pages[sectionOf(doc, fix.index) ?? 0];
    const textWidth = page ? page.widthMm - page.marginsMm.left - page.marginsMm.right : undefined;
    return { ...doc, tables: doc.tables?.map((table) => (table.firstParagraph === fix.index && textWidth !== undefined ? { ...table, widthMm: textWidth, indentMm: 0 } : table)) };
  }
  if (fix.kind === "repeatHeader") {
    return { ...doc, tables: doc.tables?.map((table) => (table.firstParagraph === fix.index ? { ...table, repeatedRows: fix.rows } : table)) };
  }
  if (fix.kind === "pageNumber") {
    const labels = countAppendixLabels(doc);
    const appendicesOf = (page: { appendices?: number }): number | undefined => (labels === 0 ? undefined : fix.appendices ? labels : page.appendices);
    return { ...doc, pageNumbers: doc.pageNumbers?.map((page, i) => ({ inHeader: true, centered: true, sizePt: fix.sizePt, inFooter: false, firstPageShown: i > 0, ...(appendicesOf(page) ? { appendices: appendicesOf(page) } : {}) })) };
  }
  if (fix.kind === "page") {
    return {
      ...doc,
      pages: doc.pages.map((page, i) => {
        if (i !== fix.section - 1) return page;
        const paper = fix.paper ? (fix.landscape ? { widthMm: 297, heightMm: 210 } : { widthMm: 210, heightMm: 297 }) : {};
        return {
          ...page,
          ...paper,
          marginsMm: { ...page.marginsMm, ...fix.marginsMm },
          headerDistanceMm: fix.headerDistanceMm ?? page.headerDistanceMm,
        };
      }),
    };
  }
  return {
    ...doc,
    paragraphs: doc.paragraphs.map((p) => {
      if (p.index !== fix.index) return p;
      const r = p.resolved;
      switch (fix.kind) {
        case "replace":
          return { ...p, resolved: { ...r, text: r.text.replace(fix.find, fix.replacement) } };
        case "edits":
          return { ...p, resolved: { ...r, text: fix.edits.reduce((text, edit) => text.replace(edit.find, edit.replacement), r.text) } };
        case "font":
          return {
            ...p,
            resolved: {
              ...r,
              ...(fix.name === undefined ? {} : { fontName: fix.name }),
              ...(fix.bold === undefined ? {} : { bold: fix.bold }),
              ...(fix.italic === undefined ? {} : { italic: fix.italic }),
              ...(fix.underline === undefined ? {} : { underline: fix.underline }),
              ...(fix.sizePt === undefined ? {} : { sizePt: fix.sizePt }),
              ...(fix.color === undefined ? {} : { color: fix.color.replace("#", "").toUpperCase(), textColors: undefined }),
            },
          };
        case "paragraph": {
          const next = {
            ...r,
            ...(fix.align === undefined ? {} : { align: fix.align }),
            ...(fix.firstLineIndentMm === undefined ? {} : { firstLineIndentMm: fix.firstLineIndentMm }),
            ...(fix.spaceBeforePt === undefined ? {} : { spaceBeforePt: fix.spaceBeforePt }),
            ...(fix.spaceAfterPt === undefined ? {} : { spaceAfterPt: fix.spaceAfterPt }),
          };
          if (fix.lineMultiple !== undefined) return { ...p, resolved: { ...next, lineMultiple: fix.lineMultiple, lineExactPt: undefined, lineAtLeastPt: undefined } };
          return { ...p, resolved: next };
        }
        case "exact":
          return { ...p, resolved: { ...r, lineExactPt: fix.pt, lineMultiple: undefined, lineAtLeastPt: undefined } };
        case "noBreak":
          return { ...p, resolved: { ...r, breakableSoHieu: undefined } };
        case "keepNext":
          return { ...p, resolved: { ...r, keepNext: true } };
      }
    }),
  };
}
