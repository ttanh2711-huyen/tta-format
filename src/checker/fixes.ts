import { parseAppendixLabel } from "../ooxml/appendixLabel";
import { sectionOf } from "./documentModel";
import type { CheckDocument, CheckParagraph, Fix } from "./types";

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

/** Thêm một đoạn ngay sau đoạn `index`, cùng ô bảng (nếu có); chỉ số các đoạn, bảng, phần đứng sau được dồn như trong Word. */
function insertParagraph(doc: CheckDocument, index: number, make: (after: CheckParagraph) => Omit<CheckParagraph, "index">): CheckDocument {
  const shift = (i: number): number => (i > index ? i + 1 : i);
  return {
    ...doc,
    paragraphs: doc.paragraphs.flatMap((p) => (p.index === index ? [p, { ...make(p), index: index + 1 }] : [{ ...p, index: shift(p.index) }])),
    ...(doc.tables ? { tables: doc.tables.map((table) => ({ ...table, firstParagraph: shift(table.firstParagraph) })) } : {}),
    ...(doc.sections ? { sections: doc.sections.map((section) => ({ ...section, first: shift(section.first), last: section.last >= index ? section.last + 1 : section.last })) } : {}),
  };
}

/**
 * Áp một cách sửa lên bản sao của tài liệu kiểm tra: chỉ đoạn có chỉ số `fix.index` (hoặc phần `fix.section`) thay đổi. Dùng để xem
 * trước và để kiểm tra lại sau khi sửa mà không cần gọi Word.
 */
export function applyFix(doc: CheckDocument, fix: Fix): CheckDocument {
  if (fix.kind === "insertAfter") {
    return insertParagraph(doc, fix.index, (p) => ({ inTable: p.inTable, table: p.table, resolved: { kind: "paragraph", text: fix.text, align: fix.align, sizePt: fix.sizePt, bold: fix.bold ?? false, italic: fix.italic ?? false } }));
  }
  if (fix.kind === "split") {
    const target = doc.paragraphs.find((p) => p.index === fix.index);
    const at = target?.resolved.text.indexOf(fix.find) ?? -1;
    if (!target || at < 0) return doc;
    const { text } = target.resolved;
    // Chữ sau tiêu đề giữ định dạng của nó: phần nội dung không đậm.
    const next = insertParagraph(doc, fix.index, (p) => ({ ...p, resolved: { ...p.resolved, text: text.slice(at + fix.find.length), bold: false, boldLead: undefined } }));
    return { ...next, paragraphs: next.paragraphs.map((p) => (p.index === fix.index ? { ...p, resolved: { ...p.resolved, text: text.slice(0, at) + fix.replacement, boldLead: undefined } } : p)) };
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
              ...(fix.bold === undefined ? {} : { bold: fix.bold, boldLead: undefined, boldInside: undefined }),
              ...(fix.italic === undefined ? {} : { italic: fix.italic, italicMixed: undefined }),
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
        case "titleLine":
          return { ...p, resolved: { ...r, floatingLinesMm: [Math.round(fix.lengthMm * 10) / 10] } };
        case "legacy":
          return { ...p, resolved: { ...r, text: r.unicodeText ?? r.text, fontName: "Times New Roman", legacyFonts: undefined, unicodeText: undefined } };
        case "keepNext":
          return { ...p, resolved: { ...r, keepNext: true } };
      }
    }),
  };
}
