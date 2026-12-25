import { flatOpc } from "../ooxml/flatOpc";
import { parseAppendixLabel } from "../ooxml/appendixLabel";
import { APPENDIX_BOOKMARK, appendixBookmarks, describePageNumberState, isPlanEmpty, isPrimaryOk, pageNumberParagraph, pageNumberParagraphByAppendix, pageNumberParagraphHideFirst, planPageNumbers, readPageNumberState, type PageNumberOptions, type SectionPlan, type SectionState } from "../ooxml/pageNumberHeader";

/**
 * Đánh số trang: có WordApiDesktop 1.3 (Microsoft 365) thì đặt "trang đầu khác biệt" qua PageSetup; Word 2016, 2019,
 * 2021 thì ghi header bằng trường IF ẩn số ở trang 1 (chỉ cần WordApi 1.3).
 */
export function isPageNumberSupported(): boolean {
  return Office.context.requirements.isSetSupported("WordApi", "1.3");
}

const hasPageSetupApi = (): boolean => Office.context.requirements.isSetSupported("WordApiDesktop", "1.3");

/** Số trang riêng cho từng phụ lục cần dấu trang (WordApi 1.4: Microsoft 365 bản 2208 trở lên, Office 2024). */
export const isAppendixNumberingSupported = (): boolean => Office.context.requirements.isSetSupported("WordApi", "1.4");

/** Đoạn số trang ghi vào header: chạy liền, hoặc tính theo từng phụ lục nếu tài liệu có dấu trang phụ lục. */
function numberParagraph(options: PageNumberOptions, hideByField: boolean): string {
  if (options.appendices && options.appendices.length > 0) return pageNumberParagraphByAppendix(options.sizePt, options.appendices, hideByField);
  return hideByField ? pageNumberParagraphHideFirst(options.sizePt) : pageNumberParagraph(options.sizePt);
}

async function withAppendices(context: Word.RequestContext, options: PageNumberOptions): Promise<PageNumberOptions> {
  if (options.appendices || !isAppendixNumberingSupported()) return options;
  const names = context.document.body.getRange("Whole").getBookmarks(false, false);
  await context.sync();
  const appendices = appendixBookmarks(names.value);
  return appendices.length === 0 ? options : { ...options, appendices };
}

/**
 * Đặt dấu trang ở đầu từng phụ lục theo thứ tự trong tài liệu (xoá các dấu trang cũ của add-in trước). Phụ lục nhận theo đoạn chỉ có
 * chữ "Phụ lục", "Phụ lục I"... hoặc nhãn tự đánh số "Phụ lục ...". Trả về tên các dấu trang.
 */
async function markAppendices(context: Word.RequestContext): Promise<string[]> {
  const paragraphs = context.document.body.paragraphs;
  paragraphs.load("items/text,items/isListItem,items/tableNestingLevel");
  const old = context.document.body.getRange("Whole").getBookmarks(false, false);
  await context.sync();
  const outside = paragraphs.items.filter((paragraph) => paragraph.tableNestingLevel === 0);
  const auto = outside.filter((paragraph) => paragraph.isListItem && paragraph.text.trim() === "");
  auto.forEach((paragraph) => paragraph.listItem.load("listString"));
  await context.sync();
  const labels = outside.filter((paragraph) => (auto.includes(paragraph) ? paragraph.listItem.listString.startsWith("Phụ lục") : parseAppendixLabel(paragraph.text)?.inline === false));
  for (const name of appendixBookmarks(old.value)) context.document.deleteBookmark(name);
  await context.sync();
  const names = labels.map((paragraph, index) => {
    const name = `${APPENDIX_BOOKMARK}${index + 1}`;
    paragraph.getRange("Whole").insertBookmark(name);
    return name;
  });
  await context.sync();
  return names;
}

async function applyLegacy(context: Word.RequestContext, given: PageNumberOptions): Promise<PageNumberResult> {
  const options = await withAppendices(context, given);
  const collection = context.document.sections;
  collection.load("items");
  await context.sync();
  const headers = collection.items.map((section) => section.getHeader("Primary"));
  const reads = headers.map((header) => header.getOoxml());
  await context.sync();
  let changed = 0;
  headers.forEach((header, index) => {
    if (isPrimaryOk(readPageNumberState(reads[index].value), options)) return;
    // Chỉ phần đầu ẩn số ở trang 1, như bản Microsoft 365.
    const paragraph = numberParagraph(options, index === 0 && options.hideFirst);
    header.insertOoxml(flatOpc({ bodyXml: paragraph }), "Replace");
    changed += 1;
  });
  await context.sync();
  const after = headers.map((header) => header.getOoxml());
  await context.sync();
  const problems = after.flatMap((read, index) => (isPrimaryOk(readPageNumberState(read.value), options) ? [] : [`${headers.length > 1 ? `Phần ${index + 1}: ` : ""}header chưa có số trang đúng (đọc lại: ${describePageNumberState(readPageNumberState(read.value))})`]));
  return { sections: headers.length, changed, appendices: options.appendices?.length ?? 0, problems };
}

async function readStates(context: Word.RequestContext): Promise<{ sections: Word.Section[]; states: SectionState[] }> {
  const collection = context.document.sections;
  collection.load("items");
  await context.sync();
  const sections = collection.items;
  const reads = sections.map((section) => {
    section.pageSetup.load("differentFirstPageHeaderFooter");
    const first = section.getHeader("FirstPage");
    first.load("text");
    return { primary: section.getHeader("Primary").getOoxml(), first, firstXml: first.getOoxml() };
  });
  await context.sync();
  const states: SectionState[] = sections.map((section, index) => {
    const read = reads[index];
    return {
      differentFirst: section.pageSetup.differentFirstPageHeaderFooter,
      primary: readPageNumberState(read.primary.value),
      first: { hasPage: readPageNumberState(read.firstXml.value).hasPage, empty: read.first.text.trim() === "" },
    };
  });
  return { sections, states };
}

/** Chỉ đọc: việc cần làm cho từng phần của tài liệu. */
export async function planPageNumberDocument(options: PageNumberOptions): Promise<SectionPlan[]> {
  if (!hasPageSetupApi()) {
    return Word.run(async (context) => {
      const actual = await withAppendices(context, options);
      const collection = context.document.sections;
      collection.load("items");
      await context.sync();
      const reads = collection.items.map((section) => section.getHeader("Primary").getOoxml());
      await context.sync();
      return reads.map((read) => ({ setDifferentFirst: undefined, writePrimary: !isPrimaryOk(readPageNumberState(read.value), actual), clearFirst: false }));
    });
  }
  return Word.run(async (context) => planPageNumbers((await readStates(context)).states, await withAppendices(context, options)));
}

export interface PageNumberResult {
  sections: number;
  /** Số phần đã được sửa. */
  changed: number;
  /** Số phụ lục có số trang bắt đầu lại từ 1. */
  appendices: number;
  /** Điểm chưa đúng sau khi ghi và đọc lại; rỗng nếu đã đúng. */
  problems: string[];
}

/**
 * Áp dụng đánh số trang cho mọi phần rồi đọc lại để kiểm tra. Idempotent. Tài liệu đã có dấu trang phụ lục thì số trang của mỗi phụ
 * lục bắt đầu lại từ 1; `markAppendices` tìm các phụ lục trong tài liệu và đặt lại dấu trang trước khi đánh số.
 */
export async function applyPageNumbers(given: PageNumberOptions, actions: { markAppendices?: boolean } = {}): Promise<PageNumberResult> {
  if (actions.markAppendices) {
    if (!isAppendixNumberingSupported()) {
      return { sections: 0, changed: 0, appendices: 0, problems: ["bản Word này không cho add-in đặt dấu trang (cần Microsoft 365 bản 2208 trở lên hoặc Office 2024); hãy bấm đúp vào số trang của phụ lục, bỏ Link to Previous, rồi chọn Page Number > Format Page Numbers > Start at 1"] };
    }
    const names = await Word.run(markAppendices);
    if (names.length === 0) return { sections: 0, changed: 0, appendices: 0, problems: ["không thấy phụ lục nào; mỗi phụ lục cần một dòng riêng ghi \"Phụ lục\" hoặc \"Phụ lục\" kèm số thứ tự"] };
  }
  if (!hasPageSetupApi()) return Word.run((context) => applyLegacy(context, given));
  return Word.run(async (context) => {
    const options = await withAppendices(context, given);
    const { sections, states } = await readStates(context);
    const plan = planPageNumbers(states, options);
    plan.forEach((item, index) => {
      const section = sections[index];
      if (item.setDifferentFirst !== undefined) section.pageSetup.differentFirstPageHeaderFooter = item.setDifferentFirst;
      if (item.clearFirst) section.getHeader("FirstPage").clear();
      if (item.writePrimary) section.getHeader("Primary").insertOoxml(flatOpc({ bodyXml: numberParagraph(options, false) }), "Replace");
    });
    await context.sync();

    // insertOoxml có thể làm mất thuộc tính của đoạn (căn giữa, giãn đoạn; quy tắc đoạn đơn của spike T3) và
    // giữ lại đoạn trống cũ: đặt lại bằng API và bỏ đoạn trống thừa.
    const written = plan.flatMap((item, index) => (item.writePrimary ? [sections[index].getHeader("Primary")] : []));
    const lists = written.map((header) => {
      header.paragraphs.load("items/text");
      return header.paragraphs;
    });
    await context.sync();
    lists.forEach((list) => {
      const withText = list.items.filter((paragraph) => paragraph.text.trim() !== "");
      const keep = withText.length > 0 ? withText : list.items.slice(0, 1);
      for (const paragraph of list.items) {
        if (!keep.includes(paragraph) && list.items.length > 1) paragraph.delete();
      }
      for (const paragraph of keep) {
        paragraph.alignment = "Centered";
        paragraph.firstLineIndent = 0;
        paragraph.spaceBefore = 0;
        paragraph.spaceAfter = 0;
      }
    });
    await context.sync();

    const afterStates = (await readStates(context)).states;
    const after = planPageNumbers(afterStates, options);
    const problems = after.flatMap((item, index) => {
      const where = sections.length > 1 ? `Phần ${index + 1}: ` : "";
      const found: string[] = [];
      if (item.writePrimary) found.push(`${where}header chưa có số trang đúng (cần căn giữa, ${options.sizePt} pt; đọc lại: ${describePageNumberState(afterStates[index].primary)})`);
      if (item.setDifferentFirst !== undefined) found.push(`${where}chưa đặt được "trang đầu khác biệt"`);
      if (item.clearFirst) found.push(`${where}header trang đầu vẫn còn số trang`);
      return found;
    });
    return { sections: sections.length, changed: plan.filter((item) => !isPlanEmpty([item])).length, appendices: options.appendices?.length ?? 0, problems };
  });
}
