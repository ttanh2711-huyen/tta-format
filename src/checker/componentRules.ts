import { TIEU_NGU } from "../ooxml/headerBlock";
import { COPY_FORMS } from "../templates/banSao";
import type { StandardProfile } from "../standards/types";
import { matchTitle, paragraphIssue } from "./common";
import type { CheckDocument, CheckParagraph, Issue } from "./types";

/**
 * Thành phần thể thức bị thiếu hẳn (các quy tắc khác chỉ xét thành phần đang có mặt): quốc hiệu và tiêu ngữ hoặc tiêu đề Đảng,
 * số và ký hiệu, địa danh và ngày tháng, tên loại và trích yếu, "Nơi nhận", họ tên người ký, số trang.
 *
 * Tài liệu không có một thành phần nào của khối đầu (phụ lục rời, trích đoạn) chỉ nhận một cảnh báo chung. Văn bản nhiều bên ký
 * (biên bản, hợp đồng…) không đòi "Nơi nhận" và người ký vì khối ký của chúng khác.
 */

const NOI_NHAN = /^nơi nhận\s*:?$/i;
const SO = /^Số\s*:?\s*\d*\s*[/-]|^Số\s*:/u;
const DATE = /^[^,]{1,60},\s*ngày\b.*\btháng\b.*\bnăm\b/u;
const VV = /^V\/v\b/iu;
/** Công văn của Đảng ghi "về việc …" dưới số và ký hiệu, không dùng "V/v". */
const VE_VIEC = /^về việc\b/iu;
const KINH_GUI = /^Kính\s+(?:gửi|trình)\b/iu;
/** Đoạn đứng sau tên loại mà không thể là trích yếu. */
const NOT_SUBJECT = /^(?:Kính\s+(?:gửi|trình)|Căn cứ|Theo đề nghị|Điều\s+\d|Chương\s|Phần\s|[IVX]+\.|\d+\.)/u;
/** Tên loại của mẫu gốc không có trích yếu (Mẫu 1.8, 1.10) hoặc không có mẫu (thư công). */
const NO_SUBJECT = ["GIẤY GIỚI THIỆU", "GIẤY NGHỈ PHÉP", "THƯ CÔNG", "BẢN KIỂM ĐIỂM", "GIẤY CHỨNG NHẬN", "GIẤY ĐI ĐƯỜNG", "PHIẾU"];
export const MULTI_SIGN: readonly string[] = ["BIÊN BẢN", "HỢP ĐỒNG", "BẢN GHI NHỚ", "BẢN THỎA THUẬN"];
const NO_NUMBER = ["BẢN KIỂM ĐIỂM"];
/** Chữ chỉ có trong chức vụ, không có trong họ tên người. */
const POSITION_WORDS = /(?:TRƯỞNG|GIÁM ĐỐC|CHỦ TỊCH|CHỦ NHIỆM|CHÁNH |BÍ THƯ|THỦ TƯỚNG|TỔNG |VIỆN|CỤC|BỘ |BAN |CHỨC VỤ|CHUYÊN VIÊN|ỦY VIÊN|UỶ VIÊN|HIỆU |QUYỀN HẠN)/u;

const textOf = (p: CheckParagraph): string => p.resolved.text.replace(/\s+/g, " ").trim();
const startsWithAny = (text: string, list: readonly string[]): boolean => list.some((item) => text.startsWith(item));

/** Dòng cuối của ô chữ ký vẫn là chức vụ in hoa: chưa có họ tên người ký. */
export function isSignerMissing(signCell: readonly CheckParagraph[]): boolean {
  const last = signCell[signCell.length - 1];
  if (!last) return false;
  const text = textOf(last);
  return text === text.toUpperCase() && POSITION_WORDS.test(`${text} `);
}

/** Các ô chữ ký (đoạn có chữ): cùng hàng với ô "Nơi nhận", hoặc hàng ngay trên khi nhiều cơ quan cùng ký và "Nơi nhận" nằm riêng một hàng. */
function signCellsOf(doc: CheckDocument, noiNhan: CheckParagraph): CheckParagraph[][] {
  const at = noiNhan.table;
  if (!at) return [];
  const cellsOfRow = (row: number): CheckParagraph[][] => {
    const cells = new Map<number, CheckParagraph[]>();
    for (const p of doc.paragraphs) {
      if (p.table?.index !== at.index || p.table.row !== row || (row === at.row && p.table.col === at.col) || textOf(p) === "") continue;
      cells.set(p.table.col, [...(cells.get(p.table.col) ?? []), p]);
    }
    return [...cells.values()];
  };
  const beside = cellsOfRow(at.row);
  return beside.length > 0 ? beside : cellsOfRow(at.row - 1);
}

/** Tên loại gõ chữ thường chỉ được nhận khi nằm trong bấy nhiêu đoạn có chữ đầu tiên của phần ngoài bảng. */
const LOWER_TITLE_WITHIN = 4;

/**
 * Tên loại: dòng in hoa ngoài bảng, bắt đầu bằng một tên loại của chuẩn. Dòng chữ thường chỉ có đúng tên loại ("Báo cáo"), canh giữa hoặc
 * in đậm ở đầu văn bản cũng là tên loại, chỉ sai kiểu chữ.
 */
export function typeTitle(doc: CheckDocument, profile: StandardProfile): CheckParagraph | undefined {
  // Danh mục ghi "Quyết định (cá biệt)", văn bản chỉ ghi "QUYẾT ĐỊNH".
  const names = [...profile.docTypes.map((type) => type.name.replace(/\s*\(.*\)$/u, "").toUpperCase()), "BẢN KIỂM ĐIỂM", "BẢN THOẢ THUẬN"];
  const outside = doc.paragraphs.filter((p) => !p.inTable && textOf(p) !== "");
  return outside.find((p, i) => {
    const text = textOf(p);
    if (text === text.toUpperCase()) return startsWithAny(text, names);
    return i < LOWER_TITLE_WITHIN && names.includes(text.toUpperCase()) && (p.resolved.align === "center" || p.resolved.bold === true);
  });
}

export function checkMissingComponents(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const filled = doc.paragraphs.filter((p) => textOf(p) !== "");
  if (filled.length === 0) return [];
  const gov = profile.headerKind === "quocHieu";
  const has = (test: (text: string) => boolean): boolean => filled.some((p) => test(textOf(p)));
  // Tệp chỉ có khối bản sao (văn bản gốc là bản giấy) không có khối đầu.
  if (gov && filled.some((p) => p.inTable && (Object.values(COPY_FORMS) as string[]).includes(textOf(p))) && !has((t) => matchTitle(t, profile.identifyingTitle) !== "no")) return [];

  const issues: Issue[] = [];
  const add = (at: CheckParagraph, ruleId: string, message: string, reference: string, severity: Issue["severity"] = "error"): void => {
    issues.push(paragraphIssue(at, { ruleId: `missing.${ruleId}`, severity, message, reference }));
  };
  const first = filled[0];
  const el = profile.elements;
  const source = (id: string): string => el[id]?.source ?? "";

  const title = typeTitle(doc, profile);
  const titleText = title ? textOf(title).toUpperCase() : "";
  // Nhiều dòng gõ chung một đoạn (xuống dòng bằng Shift+Enter) thì tiêu đề chỉ là một phần chữ của đoạn.
  const shows = (canonical: string): boolean => has((t) => matchTitle(t, canonical) !== "no" || t.includes(canonical));
  const hasTitle = shows(profile.identifyingTitle);
  const hasSo = has((t) => SO.test(t));
  const hasDate = has((t) => DATE.test(t));
  const letter = filled.some((p) => VV.test(textOf(p)) || (!gov && p.inTable && VE_VIEC.test(textOf(p))));

  if (!hasTitle && !hasSo && !hasDate) {
    add(first, "header", "Không thấy khối đầu văn bản (quốc hiệu hoặc tiêu đề, tên cơ quan, số, ngày tháng). Nếu đây là phụ lục hoặc văn bản ban hành kèm theo để ở tệp riêng thì bỏ qua.", source(gov ? "quocHieu" : "tieuDe"), "warning");
  } else {
    if (!hasTitle) add(first, "title", `Thiếu dòng "${profile.identifyingTitle}" ở đầu văn bản.`, source(gov ? "quocHieu" : "tieuDe"));
    if (gov && !shows(TIEU_NGU)) add(first, "tieuNgu", `Thiếu tiêu ngữ "${TIEU_NGU}".`, source("tieuNgu"));
    if (!hasSo && !startsWithAny(titleText, NO_NUMBER)) add(first, "so", `Thiếu số và ký hiệu văn bản (${gov ? '"Số: …/…"' : '"Số …-…/…"'}). Chưa có số thì vẫn phải có dòng này để điền khi phát hành.`, source(gov ? "so" : "soKyHieu"));
    if (!hasDate) add(first, "date", 'Thiếu địa danh và thời gian ban hành ("Địa danh, ngày … tháng … năm …").', source("diaDanhNgayThang"));
    if (!title && !letter) {
      add(first, "tenLoai", 'Không thấy tên loại văn bản (dòng in hoa như "BÁO CÁO", "QUYẾT ĐỊNH") và cũng không có trích yếu của công văn.', source(gov ? "tenLoai" : "theLoai"));
    } else if (title && titleText.length < 40 && !startsWithAny(titleText, NO_SUBJECT)) {
      const next = doc.paragraphs.find((p) => p.index > title.index && textOf(p) !== "");
      if (!next || next.inTable || NOT_SUBJECT.test(textOf(next))) add(title, "trichYeu", `Thiếu trích yếu nội dung dưới tên loại "${titleText}".`, source("trichYeu"));
    }
    if (!title && letter && !has((t) => KINH_GUI.test(t))) add(first, "kinhGui", 'Công văn thiếu "Kính gửi".', source(gov ? "kinhGui" : "kinhGuiTu"));
  }

  if (!startsWithAny(titleText, MULTI_SIGN)) {
    const noiNhan = filled.find((p) => NOI_NHAN.test(textOf(p)));
    // Tài liệu không có khối đầu thì đã có cảnh báo chung ở trên, không đòi khối cuối.
    if (!noiNhan && (hasTitle || hasSo || hasDate) && !startsWithAny(titleText, NO_NUMBER)) {
      add(filled[filled.length - 1], "noiNhan", 'Thiếu "Nơi nhận" ở cuối văn bản.', source(gov ? "noiNhanTieuDe" : "noiNhanTu"));
    }
    if (noiNhan?.table) {
      const cells = signCellsOf(doc, noiNhan);
      if (cells.length === 0) add(noiNhan, "nguoiKy", "Thiếu chức vụ và họ tên người ký bên cạnh nơi nhận.", source(gov ? "quyenHanChucVu" : "chucVu"));
      for (const sign of cells) if (isSignerMissing(sign)) add(sign[sign.length - 1], "hoTen", "Thiếu họ và tên người ký dưới chức vụ.", source(gov ? "hoTenNguoiKy" : "hoTen"));
    }
  }
  return issues;
}

/** Ước lượng số dòng của thân văn bản, chỉ để biết chắc văn bản có từ hai trang trở lên hay không. */
const CHARS_PER_LINE = 80;
const TWO_PAGES_LINES = 45;

export function looksMultiPage(doc: CheckDocument): boolean {
  let lines = 0;
  for (const p of doc.paragraphs) lines += p.inTable ? 0.5 : Math.max(1, Math.ceil(p.resolved.text.length / CHARS_PER_LINE));
  return lines > TWO_PAGES_LINES;
}

/** Số trang: giữa lề trên, đúng cỡ, không hiện ở trang 1. Văn bản ngắn một trang không cần số trang nên không báo thiếu. */
export function checkPageNumber(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const sections = doc.pageNumbers;
  if (!sections || sections.length === 0) return [];
  const { sizePt, source: reference } = profile.pageNumber;
  const fix = { kind: "pageNumber" as const, sizePt: sizePt.max, label: "Đánh số trang giữa lề trên, ẩn trang 1" };
  const issues: Issue[] = [];
  const add = (section: number, ruleId: string, message: string, actual?: string, expected?: string): void => {
    issues.push({ ruleId: `page.number.${ruleId}`, severity: "error", message, reference, actual, expected, location: { kind: "page", section }, fix });
  };
  sections.forEach((info, i) => {
    const section = i + 1;
    if (!info.inHeader) {
      if (info.inFooter) add(section, "position", "Số trang đang ở lề dưới; phải đặt ở giữa lề trên. Bấm Sửa để thêm số trang ở lề trên, rồi tự xoá số trang ở lề dưới.", "lề dưới", "giữa lề trên");
      else if (looksMultiPage(doc)) add(section, "missing", "Văn bản nhiều trang nhưng chưa có số trang ở giữa lề trên.");
      return;
    }
    if (info.inFooter) issues.push({ ruleId: "page.number.double", severity: "error", message: "Số trang có ở cả lề trên và lề dưới; hãy xoá số trang ở lề dưới.", reference, location: { kind: "page", section } });
    const sizeBad = info.sizePt !== undefined && (info.sizePt < sizePt.min || info.sizePt > sizePt.max);
    if (!info.centered || sizeBad) add(section, "format", `Số trang phải canh giữa, cỡ ${sizePt.min === sizePt.max ? sizePt.max : `${sizePt.min} đến ${sizePt.max}`} pt.`, `${info.centered ? "canh giữa" : "không canh giữa"}${info.sizePt === undefined ? "" : `, ${info.sizePt} pt`}`);
    if (i === 0 && info.firstPageShown) add(section, "first", "Trang thứ nhất không hiện số trang.");
  });
  return issues;
}
