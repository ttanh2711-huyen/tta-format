import { bodyPart, hasPageField, readJustification } from "./facts";
import { extractDocDefaults } from "./flatOpc";

/**
 * Đánh số trang (T11): trường PAGE canh giữa ở header mặc định, trang đầu khác biệt để trang 1 không hiện số.
 * Phần thuần ở đây dựng OOXML và lập kế hoạch từng phần; phần gọi Word ở `office/pageNumber.ts`.
 */

const FONT = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';

/** Đoạn canh giữa chứa trường số trang PAGE, cỡ chữ `sizePt`. */
export function pageNumberParagraph(sizePt: number): string {
  const half = sizePt * 2;
  return (
    `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr>` +
    `<w:fldSimple w:instr=" PAGE "><w:r><w:rPr>${FONT}<w:sz w:val="${half}"/><w:szCs w:val="${half}"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple></w:p>`
  );
}

/**
 * Đoạn số trang ẩn số ở trang 1 bằng trường { IF { PAGE } > 1 "{ PAGE }" "" } (T29): dùng cho Word không có API
 * "trang đầu khác biệt" (Word 2016, 2019, 2021) và chạy được trên mọi bản Word.
 */
export function pageNumberParagraphHideFirst(sizePt: number): string {
  const half = sizePt * 2;
  const rPr = `<w:rPr>${FONT}<w:sz w:val="${half}"/><w:szCs w:val="${half}"/></w:rPr>`;
  const run = (inner: string): string => `<w:r>${rPr}${inner}</w:r>`;
  const begin = run('<w:fldChar w:fldCharType="begin"/>');
  const separate = run('<w:fldChar w:fldCharType="separate"/>');
  const end = run('<w:fldChar w:fldCharType="end"/>');
  const instr = (text: string): string => run(`<w:instrText xml:space="preserve">${text}</w:instrText>`);
  const page = begin + instr(" PAGE ") + separate + run("<w:t>2</w:t>") + end;
  return (
    `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr>` +
    begin + instr(" IF ") + page + instr(' &gt; 1 "') + page + instr('" "" ') + separate + run("<w:t></w:t>") + end +
    `</w:p>`
  );
}

/** Mã của mọi trường trong đoạn, nối liền vì Word có thể tách một mã thành nhiều run. */
const instructionsOf = (xml: string): string => [...xml.matchAll(/<w:instrText\b[^>]*>([^<]*)<\/w:instrText>/g)].map((m) => m[1]).join("");

/** Dấu trang đặt ở đầu mỗi phụ lục, đánh số theo thứ tự trong tài liệu: TTA_PhuLuc_1, TTA_PhuLuc_2... */
export const APPENDIX_BOOKMARK = "TTA_PhuLuc_";

/** Các dấu trang phụ lục trong danh sách tên, theo thứ tự số. */
export function appendixBookmarks(names: readonly string[]): string[] {
  const order = (name: string): number => Number(name.slice(APPENDIX_BOOKMARK.length));
  return [...new Set(names.filter((name) => new RegExp(`^${APPENDIX_BOOKMARK}\\d+$`).test(name)))].sort((a, b) => order(a) - order(b));
}

/**
 * Số trang đánh riêng theo từng phụ lục. Word không cho add-in đặt "Bắt đầu từ 1" cho một phần (`w:pgNumType` bị bỏ khi chèn OOXML,
 * phép thử p12), nên số trang tự tính từ dấu trang ở đầu phụ lục:
 *
 *   { IF { PAGE } < { PAGEREF TTA_PhuLuc_1 } "{ PAGE }" "{ = { PAGE } - { PAGEREF TTA_PhuLuc_1 } + 1 }" }
 *
 * lồng nhau khi có nhiều phụ lục. Mọi phần dùng cùng một công thức nên đúng cả khi header liên kết với phần trước, và vẫn đúng
 * nếu người dùng tự đặt "Bắt đầu từ 1" cho phần phụ lục.
 */
export function pageNumberParagraphByAppendix(sizePt: number, bookmarks: readonly string[], hideFirst: boolean): string {
  const half = sizePt * 2;
  const rPr = `<w:rPr>${FONT}<w:sz w:val="${half}"/><w:szCs w:val="${half}"/></w:rPr>`;
  const run = (inner: string): string => `<w:r>${rPr}${inner}</w:r>`;
  const instr = (text: string): string => run(`<w:instrText xml:space="preserve">${text}</w:instrText>`);
  const field = (code: string, result: string): string => run('<w:fldChar w:fldCharType="begin"/>') + code + run('<w:fldChar w:fldCharType="separate"/>') + run(`<w:t>${result}</w:t>`) + run('<w:fldChar w:fldCharType="end"/>');
  const page = field(instr(" PAGE "), "1");
  let code = hideFirst ? field(instr(" IF ") + page + instr(' &gt; 1 "') + page + instr('" "" '), "") : page;
  for (const name of bookmarks) {
    const start = field(instr(` PAGEREF ${name} `), "1");
    code = field(instr(" IF ") + page + instr(" &lt; ") + start + instr(' "') + code + instr('" "') + field(instr(" = ") + page + instr(" - ") + start + instr(" + 1 "), "1") + instr('" '), "1");
  }
  return `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr>${code}</w:p>`;
}

export interface PageNumberState {
  hasPage: boolean;
  centered: boolean;
  sizePt: number | undefined;
  /** Các dấu trang phụ lục mà số trang đang tính theo; không có nếu số trang chạy liền. */
  appendices?: string[];
}

/**
 * Đọc trạng thái số trang từ OOXML của một header. Chỉ đọc phần thân của gói (nội dung header); gói Word trả
 * về còn kèm phần styles, nếu quét cả gói sẽ đọc nhầm cỡ chữ và căn lề của style.
 */
export function readPageNumberState(headerXml: string): PageNumberState {
  const xml = bodyPart(headerXml) || headerXml;
  // Đánh giá đúng đoạn chứa trường PAGE, để đoạn trống đứng trước hoặc sau không làm sai cỡ chữ và căn lề.
  const paragraphs = xml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g) ?? [];
  const holder = paragraphs.find((paragraph) => hasPageField(paragraph));
  const scope = holder ?? xml;
  // Word bỏ cỡ chữ trực tiếp khi bằng cỡ mặc định của tài liệu (docDefaults), nên lấy cỡ mặc định thay cho "không rõ".
  const defaults = extractDocDefaults(headerXml);
  const size = /<w:sz\s+w:val="(\d+)"/.exec(scope)?.[1] ?? (defaults === undefined ? undefined : /<w:sz\s+w:val="(\d+)"/.exec(defaults)?.[1]);
  const appendices = appendixBookmarks([...instructionsOf(scope).matchAll(/PAGEREF\s+(\S+)/g)].map((m) => m[1]));
  return {
    ...(appendices.length > 0 ? { appendices } : {}),
    hasPage: holder !== undefined || hasPageField(xml),
    centered: readJustification(scope) === "center",
    sizePt: size === undefined ? undefined : Number(size) / 2,
  };
}

/**
 * Số trang của một phần cho bộ kiểm tra. Trang đầu có hiện số không: phần đặt "trang đầu khác biệt" thì xem header trang đầu;
 * không đặt thì hiện như các trang khác, trừ khi trường số trang tự ẩn ở trang 1 bằng IF. Không đọc được thiết lập "trang đầu
 * khác biệt" (Word 2016 đến 2021) thì coi là không hiện, để không báo nhầm.
 */
export function pageNumberInfo(read: { header: string; footer: string; first: string; differentFirst: boolean | undefined }): { inHeader: boolean; centered: boolean; sizePt?: number; inFooter: boolean; firstPageShown: boolean; appendices?: number } {
  const primary = readPageNumberState(read.header);
  // Trường tự ẩn ở trang 1: IF { PAGE } > 1; công thức số trang theo phụ lục cũng dùng IF nhưng so với dấu trang.
  const hiddenByField = /(?:&gt;|>)\s*1\s*"/.test(instructionsOf(bodyPart(read.header) || read.header));
  const firstPageShown = read.differentFirst === undefined ? false : read.differentFirst ? readPageNumberState(read.first).hasPage : primary.hasPage && !hiddenByField;
  return { inHeader: primary.hasPage, centered: primary.centered, sizePt: primary.sizePt, inFooter: readPageNumberState(read.footer).hasPage, firstPageShown, ...(primary.appendices ? { appendices: primary.appendices.length } : {}) };
}

/** Mô tả ngắn trạng thái đọc được, dùng trong thông báo khi đọc lại chưa đúng. */
export function describePageNumberState(state: PageNumberState): string {
  return `có trường PAGE: ${state.hasPage ? "có" : "không"}, căn giữa: ${state.centered ? "có" : "không"}, cỡ: ${state.sizePt ?? "không rõ"}`;
}

export interface SectionState {
  differentFirst: boolean;
  primary: PageNumberState;
  /** Header trang đầu: có trường PAGE không, và có trống không. */
  first: { hasPage: boolean; empty: boolean };
}

export interface PageNumberOptions {
  sizePt: number;
  /** Trang 1 không hiện số. */
  hideFirst: boolean;
  /** Các dấu trang phụ lục trong tài liệu; có thì số trang của mỗi phụ lục bắt đầu lại từ 1. */
  appendices?: readonly string[];
}

/** Số trang ở header đã đúng: có trường PAGE, canh giữa, đúng cỡ và tính theo đúng các phụ lục đang có. */
export function isPrimaryOk(state: PageNumberState, options: PageNumberOptions): boolean {
  return state.hasPage && state.centered && state.sizePt === options.sizePt && (state.appendices ?? []).join() === (options.appendices ?? []).join();
}

export interface SectionPlan {
  /** Đặt lại "trang đầu khác biệt"; undefined nếu đã đúng. */
  setDifferentFirst: boolean | undefined;
  /** Ghi lại số trang ở header mặc định. */
  writePrimary: boolean;
  /** Xoá số trang đang nằm ở header trang đầu. */
  clearFirst: boolean;
}

/**
 * Việc cần làm cho từng phần. Chỉ phần đầu tiên ẩn số ở trang đầu; các phần sau luôn hiện số từ trang
 * đầu của phần. Mỗi phần chỉ bị ghi khi chưa đúng, nên chạy lại không đổi gì và không tạo trùng trường số trang.
 */
export function planPageNumbers(sections: readonly SectionState[], options: PageNumberOptions): SectionPlan[] {
  return sections.map((section, index) => {
    const wantDifferent = index === 0 && options.hideFirst;
    return {
      setDifferentFirst: section.differentFirst === wantDifferent ? undefined : wantDifferent,
      writePrimary: !isPrimaryOk(section.primary, options),
      clearFirst: wantDifferent && section.first.hasPage,
    };
  });
}

export function isPlanEmpty(plan: readonly SectionPlan[]): boolean {
  return plan.every((item) => item.setDifferentFirst === undefined && !item.writePrimary && !item.clearFirst);
}
