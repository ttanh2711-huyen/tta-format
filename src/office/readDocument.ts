import { buildCheckDocument } from "../checker/documentModel";
import type { CheckDocument, PageInfo, PageNumberInfo } from "../checker/types";
import { pageNumberInfo } from "../ooxml/pageNumberHeader";
import { pagesFromOoxml } from "../ooxml/sectionInfo";
import { parseStyleTable } from "../ooxml/styleResolver";
import { extractDocModel } from "../rules/docModel";

const PT_PER_MM = 72 / 25.4;
const PAGE_PROPS = "pageWidth,pageHeight,topMargin,bottomMargin,leftMargin,rightMargin,headerDistance,footerDistance,mirrorMargins";

const mm = (pt: number): number => Math.round((pt / PT_PER_MM) * 100) / 100;

/** Đọc tài liệu cho bộ kiểm tra cần WordApi 1.1 (OOXML của thân); có WordApiDesktop 1.3 thì đọc thiết lập trang qua API. */
export function isReadDocumentSupported(): boolean {
  return Office.context.requirements.isSetSupported("WordApi", "1.1");
}

/**
 * Số trang của từng phần, đọc từ header và footer. Đọc riêng, có lỗi (header được bảo vệ, bản Word cũ) thì trả undefined để bộ
 * kiểm tra bỏ qua mục số trang chứ không dừng cả lượt kiểm tra.
 */
async function readPageNumbers(): Promise<PageNumberInfo[] | undefined> {
  try {
    return await Word.run(async (context) => {
      const sections = context.document.sections;
      sections.load("items");
      await context.sync();
      const firstApi = Office.context.requirements.isSetSupported("WordApiDesktop", "1.3");
      const reads = sections.items.map((section) => {
        if (firstApi) section.pageSetup.load("differentFirstPageHeaderFooter");
        return { section, header: section.getHeader("Primary").getOoxml(), footer: section.getFooter("Primary").getOoxml(), first: section.getHeader("FirstPage").getOoxml() };
      });
      await context.sync();
      return reads.map(({ section, header, footer, first }) =>
        pageNumberInfo({ header: header.value, footer: footer.value, first: first.value, differentFirst: firstApi ? section.pageSetup.differentFirstPageHeaderFooter : undefined }),
      );
    });
  } catch {
    return undefined;
  }
}

export async function readCheckDocument(): Promise<CheckDocument> {
  const doc = await readBody();
  const pageNumbers = await readPageNumbers();
  return pageNumbers ? { ...doc, pageNumbers } : doc;
}

/**
 * Đọc tài liệu đang mở: OOXML của thân (đoạn, bảng, style) và thiết lập trang của từng phần qua API. Chỉ đọc,
 * không sửa gì. Chỉ số đoạn khớp `body.paragraphs` để nhảy tới vị trí lỗi.
 */
async function readBody(): Promise<CheckDocument> {
  return Word.run(async (context) => {
    const ooxml = context.document.body.getOoxml();
    if (!Office.context.requirements.isSetSupported("WordApiDesktop", "1.3")) {
      // Word 2016, 2019, 2021: không có API thiết lập trang, đọc từ các thẻ w:sectPr của OOXML.
      await context.sync();
      const stylesXml = /<w:styles\b[\s\S]*<\/w:styles>/.exec(ooxml.value)?.[0] ?? "";
      return buildCheckDocument(extractDocModel({ documentXml: ooxml.value }), parseStyleTable(stylesXml), pagesFromOoxml(ooxml.value));
    }
    const sections = context.document.sections;
    sections.load("items");
    await context.sync();
    for (const section of sections.items) section.pageSetup.load(PAGE_PROPS);
    await context.sync();

    const pages: PageInfo[] = sections.items.map((section) => {
      const ps = section.pageSetup;
      return {
        widthMm: mm(ps.pageWidth),
        heightMm: mm(ps.pageHeight),
        marginsMm: { top: mm(ps.topMargin), bottom: mm(ps.bottomMargin), left: mm(ps.leftMargin), right: mm(ps.rightMargin) },
        headerDistanceMm: mm(ps.headerDistance),
        footerDistanceMm: mm(ps.footerDistance),
        mirrorMargins: ps.mirrorMargins,
      };
    });
    const stylesXml = /<w:styles\b[\s\S]*<\/w:styles>/.exec(ooxml.value)?.[0] ?? "";
    return buildCheckDocument(extractDocModel({ documentXml: ooxml.value }), parseStyleTable(stylesXml), pages);
  });
}

/** Chọn đoạn thứ `index` của thân văn bản để người dùng thấy ngay chỗ lỗi. */
export async function selectParagraph(index: number): Promise<boolean> {
  return Word.run(async (context) => {
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load("items");
    await context.sync();
    const target = paragraphs.items[index];
    if (!target) return false;
    target.select();
    await context.sync();
    return true;
  });
}
