import { flatOpc } from "../ooxml/flatOpc";
import { readDocDefaults } from "./docDefaults";
import { applyPageNumbers, isAppendixNumberingSupported } from "./pageNumber";
import { isPageSetupSupported, marginsPt } from "./pageSetup";
import { targetForSection, type PageSetupSettings } from "./pageSetupPlan";
import type { PageNumberOptions } from "../ooxml/pageNumberHeader";

/** Chèn dấu khẩn và phụ lục cần WordApi 1.3 (đọc lại kết quả để kiểm tra). */
export function isInsertExtrasSupported(): boolean {
  return Office.context.requirements.isSetSupported("WordApi", "1.3");
}

export interface ExtrasResult {
  verified: boolean;
  note: string;
}

/** Chèn khung dấu tại vị trí con trỏ (thay vùng đang chọn). Một lần Word.run nên Ctrl+Z hoàn tác được. */
export async function insertAtSelection(bodyXml: string, expectedText: string): Promise<ExtrasResult> {
  return Word.run(async (context) => {
    const before = context.document.body.tables;
    before.load("items");
    await context.sync();
    const count = before.items.length;
    context.document.getSelection().insertOoxml(flatOpc({ bodyXml }), "Replace");
    await context.sync();
    const tables = context.document.body.tables;
    tables.load("items/values");
    await context.sync();
    const found = tables.items.some((table) => table.values.some((row) => row.some((text) => text.includes(expectedText))));
    return tables.items.length > count && found ? { verified: true, note: "Đã chèn khung tại con trỏ." } : { verified: false, note: "Đã chèn nhưng đọc lại không thấy khung; hãy kiểm tra tài liệu." };
  });
}

/** Số phụ lục đã có, đếm theo số đoạn mang style nhãn phụ lục của chuẩn. */
export async function countAppendices(labelStyle: string): Promise<number> {
  return Word.run(async (context) => {
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load("items/style");
    await context.sync();
    return paragraphs.items.filter((paragraph) => paragraph.style === labelStyle).length;
  });
}

/** Đếm phụ lục theo nhãn tự đánh số "Phụ lục ..." của các đoạn danh sách không có chữ (phụ lục dựng trực tiếp, không style). */
export async function countAppendicesByLabel(): Promise<number> {
  return Word.run(async (context) => {
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load("items/isListItem,items/text");
    await context.sync();
    const candidates = paragraphs.items.filter((paragraph) => paragraph.isListItem && paragraph.text.trim() === "");
    candidates.forEach((paragraph) => paragraph.listItem.load("listString"));
    await context.sync();
    return candidates.filter((paragraph) => paragraph.listItem.listString.startsWith("Phụ lục")).length;
  });
}

export interface AppendOptions {
  /** Đếm các phụ lục đã có. */
  count: () => Promise<number>;
  /** Đoạn nào chứng tỏ phụ lục mới đã vào tài liệu (so tên phụ lục). */
  matches: (paragraph: { style: string; text: string }) => boolean;
  /** Dựng XML thân và phần numbering cho phụ lục có số thứ tự `number`. */
  build: (number: number, afterSectionBreak: boolean) => { bodyXml: string; numberingXml: string };
  /** Trang ngang cho bảng, biểu nhiều cột; mặc định trang dọc. */
  landscape?: boolean;
  /** Thiết lập trang đang chọn, để đặt lề khi phụ lục đổi hướng giấy so với phần trước. */
  page?: PageSetupSettings;
  /** Có thì đánh số trang riêng cho từng phụ lục sau khi chèn. */
  pageNumber?: PageNumberOptions;
}

/**
 * Phụ lục khác hướng giấy với phần cuối tài liệu thì thêm ngắt phần và đặt hướng, lề cho phần mới (phần trước giữ nguyên). Trả về true
 * nếu đã thêm ngắt phần. Bản Word không có API thiết lập trang chỉ chèn được phụ lục trang dọc nối vào phần cuối.
 */
async function openSection(context: Word.RequestContext, landscape: boolean, page: PageSetupSettings | undefined): Promise<boolean> {
  if (!isPageSetupSupported() || !page) {
    if (landscape) throw new Error("phụ lục trang ngang cần Microsoft 365 bản 2507 trở lên; bản Word khác hãy chèn phụ lục trang dọc, rồi đặt con trỏ trước phụ lục, chọn Layout > Breaks > Next Page và Layout > Orientation > Landscape.");
    return false;
  }
  const sections = context.document.sections;
  sections.load("items");
  await context.sync();
  const last = sections.items[sections.items.length - 1];
  last.pageSetup.load("pageWidth,pageHeight");
  await context.sync();
  if (last.pageSetup.pageWidth > last.pageSetup.pageHeight === landscape) return false;
  context.document.body.insertBreak("SectionNext", "End");
  await context.sync();
  const after = context.document.sections;
  after.load("items");
  await context.sync();
  const added = after.items[after.items.length - 1];
  const target = targetForSection(page, landscape);
  added.pageSetup.set({ paperSize: page.paperSize, orientation: target.orientation, differentFirstPageHeaderFooter: false });
  await context.sync();
  added.pageSetup.set(marginsPt(target));
  await context.sync();
  return true;
}

/** Ngắt phần để lại một đoạn trống ở đầu phần mới; xoá đi để nhãn phụ lục nằm ngay đầu trang. */
async function dropLeadingBlank(context: Word.RequestContext): Promise<void> {
  const sections = context.document.sections;
  sections.load("items");
  await context.sync();
  const paragraphs = sections.items[sections.items.length - 1].body.paragraphs;
  paragraphs.load("items/text,items/isListItem");
  await context.sync();
  const [first, second] = paragraphs.items;
  if (first && second && first.text.trim() === "" && !first.isListItem) first.delete();
  await context.sync();
}

/** Chèn phụ lục vào cuối tài liệu và đọc lại để kiểm tra. */
export async function appendAppendix(options: AppendOptions): Promise<ExtrasResult & { number: number }> {
  const number = (await options.count()) + 1;
  const inserted = await Word.run(async (context) => {
    const sectioned = await openSection(context, options.landscape === true, options.page);
    const { bodyXml, numberingXml } = options.build(number, sectioned);
    context.document.body.insertOoxml(flatOpc({ bodyXml, numberingXml }), "End");
    await context.sync();
    if (sectioned) await dropLeadingBlank(context);
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load("items/style,items/text");
    await context.sync();
    const ok = paragraphs.items.some((paragraph) => options.matches({ style: paragraph.style, text: paragraph.text }));
    return { number, verified: ok, note: ok ? `Đã chèn phụ lục số ${number} ở cuối tài liệu.` : "Đã chèn nhưng đọc lại không thấy tên phụ lục; hãy kiểm tra tài liệu." };
  });
  if (!inserted.verified || !options.pageNumber || !isAppendixNumberingSupported()) return inserted;
  const numbered = await applyPageNumbers(options.pageNumber, { markAppendices: true });
  if (numbered.problems.length > 0) return { ...inserted, verified: false, note: `${inserted.note} Chưa đánh được số trang riêng: ${numbered.problems.join("; ")}.` };
  return { ...inserted, note: `${inserted.note} ${appendixNumberNote(numbered.appendices)}` };
}

/** Câu báo sau khi đánh số trang riêng: Word chỉ tính lại công thức số trang khi trình bày lại trang. */
export const appendixNumberNote = (count: number): string => `Số trang của ${count} phụ lục bắt đầu lại từ 1; mở File > Print (hoặc Ctrl+F2) một lần để Word tính lại số trang.`;

/** Chèn đoạn chữ tại con trỏ rồi đọc lại thân văn bản xem có chữ mong đợi không. */
export async function insertTextAtSelection(bodyXml: string, expectedText: string): Promise<ExtrasResult> {
  return Word.run(async (context) => {
    context.document.getSelection().insertOoxml(flatOpc({ bodyXml }), "Replace");
    await context.sync();
    context.document.body.load("text");
    await context.sync();
    const ok = context.document.body.text.includes(expectedText);
    return { verified: ok, note: ok ? "Đã chèn tại con trỏ." : "Đã chèn nhưng đọc lại không thấy chữ; hãy kiểm tra tài liệu." };
  });
}

/**
 * Chèn khung nội dung hoặc bảng tại con trỏ, kèm định nghĩa style nếu tài liệu chưa có. Đang bôi đen chữ thì không chèn, để không
 * thay mất phần đang chọn.
 */
export async function insertStyledAtCursor(bodyXml: string, stylesXml: string, expectedText: string): Promise<ExtrasResult> {
  return Word.run(async (context) => {
    const selection = context.document.getSelection();
    selection.load("isEmpty");
    const docDefaultsXml = await readDocDefaults(context);
    await context.sync();
    if (!selection.isEmpty) return { verified: false, note: "Đang bôi đen chữ nên chưa chèn; hãy đặt con trỏ ở một dòng trống rồi bấm lại." };
    selection.insertOoxml(flatOpc({ bodyXml, stylesXml, docDefaultsXml }), "Replace");
    await context.sync();
    context.document.body.load("text");
    await context.sync();
    const ok = context.document.body.text.includes(expectedText);
    return { verified: ok, note: ok ? "Đã chèn tại con trỏ. Điền các chỗ ghi […]." : "Đã chèn nhưng đọc lại không thấy; hãy kiểm tra tài liệu." };
  });
}

/**
 * Thêm các dòng thành đoạn mới ngay dưới đoạn chứa con trỏ. Đoạn mới lấy định dạng của đoạn đó (phông, cỡ, thụt dòng), chỉ đặt
 * lại chữ thường, nghiêng hay đứng.
 */
export async function insertLinesAfterSelection(lines: readonly string[], options: { italic: boolean }): Promise<ExtrasResult> {
  if (lines.length === 0) return { verified: false, note: "Chưa có dòng nào để chèn." };
  return Word.run(async (context) => {
    let last = context.document.getSelection().paragraphs.getLast();
    for (const line of lines) {
      last = last.insertParagraph(line, "After");
      last.font.bold = false;
      last.font.italic = options.italic;
    }
    last.load("text");
    await context.sync();
    const ok = last.text.trim() === lines[lines.length - 1].trim();
    return { verified: ok, note: ok ? `Đã chèn ${lines.length} dòng dưới đoạn đang đặt con trỏ.` : "Đã chèn nhưng đọc lại không khớp; hãy kiểm tra tài liệu." };
  });
}

/** Chèn vào cuối tài liệu rồi đọc lại xem có chữ mong đợi không. */
export async function appendToEnd(bodyXml: string, expectedText: string): Promise<ExtrasResult> {
  return Word.run(async (context) => {
    context.document.body.insertOoxml(flatOpc({ bodyXml }), "End");
    await context.sync();
    context.document.body.load("text");
    await context.sync();
    const ok = context.document.body.text.includes(expectedText);
    return { verified: ok, note: ok ? "Đã chèn ở cuối tài liệu." : "Đã chèn nhưng đọc lại không thấy chữ; hãy kiểm tra tài liệu." };
  });
}
