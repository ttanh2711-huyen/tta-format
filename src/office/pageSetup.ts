import { mmToPt } from "../standards/units";
import { findPageSetupMismatches, targetForSection, type PageSetupSettings, type SectionTarget } from "./pageSetupPlan";
import { assertNoLegacy } from "./legacyGuard";

export interface ApplyOptions {
  /** Đặt phông mặc định (style Normal) thành tên này; bỏ qua nếu không truyền. */
  defaultFontName?: string;
}

export interface ApplyResult {
  sections: number;
  /** Số phần đang để ngang, được giữ nguyên hướng. */
  landscape: number;
  /** Chênh lệch giữa giá trị đã đặt và giá trị Word đọc lại; rỗng nếu khớp. */
  mismatches: string[];
  /** Ghi chú về bước đặt phông mặc định (bước phụ, lỗi ở bước này không làm hỏng thiết lập trang). */
  fontNote?: string;
}

/** Thiết lập trang cần WordApiDesktop 1.3 (Microsoft 365 bản 2507 trở lên). */
export function isPageSetupSupported(): boolean {
  return Office.context.requirements.isSetSupported("WordApiDesktop", "1.3");
}

async function setDefaultFont(context: Word.RequestContext, fontName: string): Promise<string> {
  try {
    const normal = context.document.getStyles().getByNameOrNullObject("Normal");
    normal.load("isNullObject");
    await context.sync();
    if (normal.isNullObject) {
      return "Chưa đặt phông mặc định: không tìm thấy style Normal.";
    }
    await assertNoLegacy(context, context.document.body);
    normal.font.name = fontName;
    await context.sync();
    normal.font.load("name");
    await context.sync();
    return normal.font.name === fontName
      ? `Phông mặc định: ${fontName}.`
      : `Chưa đặt được phông mặc định: đọc lại là ${normal.font.name}.`;
  } catch (error) {
    return `Chưa đặt phông mặc định: ${error instanceof Error ? error.message : String(error)}`;
  }
}

async function readMismatches(context: Word.RequestContext, items: Word.Section[], settings: PageSetupSettings): Promise<string[]> {
  for (const section of items) {
    section.pageSetup.load(
      "pageWidth,pageHeight,topMargin,bottomMargin,leftMargin,rightMargin,headerDistance,footerDistance,mirrorMargins",
    );
  }
  await context.sync();

  const mismatches: string[] = [];
  items.forEach((section, index) => {
    const ps = section.pageSetup;
    const found = findPageSetupMismatches(settings, {
      widthPt: ps.pageWidth,
      heightPt: ps.pageHeight,
      topPt: ps.topMargin,
      bottomPt: ps.bottomMargin,
      leftPt: ps.leftMargin,
      rightPt: ps.rightMargin,
      headerDistancePt: ps.headerDistance,
      footerDistancePt: ps.footerDistance,
      mirrorMargins: ps.mirrorMargins,
    });
    const prefix = items.length > 1 ? `Phần ${index + 1}: ` : "";
    mismatches.push(...found.map((m) => `${prefix}${m}`));
  });
  return mismatches;
}

/** Hướng giấy đang có của từng phần: trang rộng hơn cao là trang ngang. */
async function readLandscape(context: Word.RequestContext, items: Word.Section[]): Promise<boolean[]> {
  for (const section of items) section.pageSetup.load("pageWidth,pageHeight");
  await context.sync();
  return items.map((section) => section.pageSetup.pageWidth > section.pageSetup.pageHeight);
}

/** Lề của một phần theo hướng giấy của phần đó. */
export function marginsPt(target: SectionTarget): { topMargin: number; bottomMargin: number; leftMargin: number; rightMargin: number } {
  const m = target.marginsMm;
  return { topMargin: mmToPt(m.top), bottomMargin: mmToPt(m.bottom), leftMargin: mmToPt(m.left), rightMargin: mmToPt(m.right) };
}

/** Chỉ đọc: trang hiện tại có khớp thiết lập không (mỗi phần một lần so). Rỗng nghĩa là đã đúng. */
export async function checkPageSetup(settings: PageSetupSettings): Promise<{ sections: number; landscape: number; mismatches: string[] }> {
  return Word.run(async (context) => {
    const sections = context.document.sections;
    sections.load("items");
    await context.sync();
    const landscape = (await readLandscape(context, sections.items)).filter(Boolean).length;
    return { sections: sections.items.length, landscape, mismatches: await readMismatches(context, sections.items, settings) };
  });
}

/**
 * Áp dụng kế hoạch lên **mọi phần** của tài liệu rồi đọc lại để xác nhận. Khổ giấy đặt và đồng bộ
 * trước, lề đặt sau, vì đổi khổ giấy có thể làm Word tính lại lề (kết quả spike T3, phép thử p02).
 * Phần đang để ngang (bảng, biểu nhiều cột) giữ nguyên hướng, chỉ xoay lề theo.
 */
export async function applyPageSetup(settings: PageSetupSettings, options: ApplyOptions = {}): Promise<ApplyResult> {
  return Word.run(async (context) => {
    const sections = context.document.sections;
    sections.load("items");
    await context.sync();
    const items = sections.items;

    const landscape = await readLandscape(context, items);
    const targets = landscape.map((wide) => targetForSection(settings, wide));
    items.forEach((section, index) => section.pageSetup.set({ paperSize: settings.paperSize, orientation: targets[index].orientation }));
    await context.sync();

    items.forEach((section, index) => {
      section.pageSetup.set({
        ...marginsPt(targets[index]),
        headerDistance: mmToPt(settings.headerDistanceMm),
        footerDistance: mmToPt(settings.footerDistanceMm),
        mirrorMargins: settings.mirrorMargins,
      });
    });
    await context.sync();

    const mismatches = await readMismatches(context, items, settings);

    const fontNote = options.defaultFontName ? await setDefaultFont(context, options.defaultFontName) : undefined;
    return { sections: items.length, landscape: landscape.filter(Boolean).length, mismatches, fontNote };
  });
}
