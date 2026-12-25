import { TIEU_NGU } from "../ooxml/headerBlock";
import { lastLineWidthMm, textWidthMm } from "../ooxml/textWidth";
import { LINE_RULES } from "../standards/nd30/rules";
import type { StandardProfile } from "../standards/types";
import { matchTitle, paragraphIssue } from "./common";
import { columnTop } from "./componentMap";
import { typeTitle } from "./componentRules";
import type { CheckDocument, CheckParagraph, Fix, Issue } from "./types";

/**
 * Đường kẻ ngang ở khối đầu. Nghị định 30: dưới tiêu ngữ, dài bằng dòng chữ (Mục II.1.b); dưới tên cơ quan ban hành (II.2.b) và dưới
 * trích yếu của văn bản có tên loại (II.5.b), dài 1/3 đến 1/2 dòng chữ. Hướng dẫn 05: dưới tiêu đề Đảng, dài bằng tiêu đề
 * (Phần II, Mục I.1.2); dưới tên cơ quan và trích yếu là dấu sao, dấu gạch nối, đã có quy tắc riêng.
 *
 * Đường kẻ vẽ bằng Shapes có thể neo ở đoạn khác trong khối đầu, nên chỉ báo thiếu khi không còn đường kẻ nào chưa rõ chỗ và khối
 * đầu không có hình vẽ lạ. Độ dài chữ là ước tính (`textWidth.ts`) nên lệch độ dài chỉ là cảnh báo. Khối đầu không đặt trong
 * bảng thì không xét.
 */

/** Phần sai số cho phép của độ dài so với quy định: chữ chỉ ước tính được, và người dùng kéo đường kẻ bằng tay. */
const TOLERANCE = 0.12;
/** Tên cơ quan dài hơn mức này (mm) thường xuống dòng trong cột trái, không biết dòng nào dài bao nhiêu. */
const AGENCY_WRAP_MM = 85;

/** Đường kẻ gõ bằng phím: gạch dưới liền nét được, dấu gạch nối, dấu sao thì không phải nét liền. */
const TYPED_SOLID = /[_—]{3,}$/u;
const TYPED_BROKEN = /[-–*=~]{3,}$/u;

const textOf = (p: CheckParagraph): string => p.resolved.text.replace(/\s+/g, " ").trim();
const vn = (n: number): string => String(Math.round(n)).replace(".", ",");

interface Region {
  ruleId: string;
  /** Tên dòng chữ phía trên đường kẻ, để ghi vào câu báo. */
  what: string;
  reference: string;
  /** Đoạn để báo lỗi (dòng chữ ngay trên đường kẻ). */
  at: CheckParagraph;
  /** Các đoạn mà đường kẻ có thể neo. */
  paragraphs: readonly CheckParagraph[];
  ratio: { min: number; max: number };
  /** Độ dài ngắn nhất và dài nhất của các dòng chữ (mm); không có nếu không ước tính được. */
  width?: { min: number; max: number };
  /** Dòng cuối của trích yếu (mm) và cỡ chữ, để vẽ lại đường kẻ dài bằng 1/2 dòng này. */
  redraw?: { lastMm: number; sizePt: number };
}

const floating = (list: readonly CheckParagraph[]): number[] => list.flatMap((p) => p.resolved.floatingLinesMm ?? []);
const drawn = (list: readonly CheckParagraph[]): number => floating(list).length + list.filter((p) => p.resolved.borderBottom || TYPED_SOLID.test(textOf(p))).length;

function widthOf(lines: readonly CheckParagraph[], maxMm: number): Region["width"] {
  if (lines.length === 0 || lines.some((p) => p.resolved.sizePt === undefined)) return undefined;
  const full = lines.map((p) => textWidthMm(textOf(p), p.resolved.sizePt!, p.resolved.bold === true));
  const last = lines.map((p) => lastLineWidthMm(textOf(p), p.resolved.sizePt!, p.resolved.bold === true, maxMm));
  return { min: Math.min(...last), max: Math.min(maxMm, Math.max(...full)) };
}

/** Trích yếu dưới tên loại và các đoạn trống sau đó, tới hết đoạn có chữ kế tiếp (đường kẻ có thể neo ở đoạn này). */
function titleRegion(doc: CheckDocument, profile: StandardProfile, after: number): Region | undefined {
  const title = typeTitle(doc, profile);
  if (!title || title.index < after) return undefined;
  const page = doc.pages[0];
  const maxMm = page ? page.widthMm - page.marginsMm.left - page.marginsMm.right : 160;
  const following = doc.paragraphs.filter((p) => p.index > title.index);
  const subject: CheckParagraph[] = [];
  const paragraphs: CheckParagraph[] = [title];
  for (const p of following) {
    if (p.inTable) break;
    paragraphs.push(p);
    const text = textOf(p);
    if (!/[\p{L}\p{N}]/u.test(text)) {
      if (subject.length > 0 && drawn([p]) > 0) break;
      continue;
    }
    if (p.resolved.align !== "center" || p.resolved.bold !== true || /^(?:Kính|Căn cứ)(?!\p{L})/u.test(text)) break;
    subject.push(p);
  }
  if (subject.length === 0) return undefined;
  const at = subject[subject.length - 1];
  const { sizePt } = at.resolved;
  const redraw = sizePt === undefined || at.resolved.otherDrawing ? undefined : { lastMm: lastLineWidthMm(textOf(at), sizePt, true, maxMm), sizePt };
  return { redraw, ruleId: "header.line.trichYeu", what: "trích yếu", reference: LINE_RULES.trichYeu.source, at, paragraphs, ratio: LINE_RULES.trichYeu.lengthRatio, width: widthOf(subject, maxMm) };
}

/** Cách sửa: vẽ đường thẳng dài 1/2 dòng cuối, thay đường cũ nếu nó neo ở đoạn trích yếu hoặc đoạn trống ngay dưới. */
function redrawFix({ redraw, at, paragraphs }: Region): Fix | undefined {
  if (!redraw) return undefined;
  const holder = paragraphs.find((p) => (p.resolved.floatingLinesMm ?? []).length > 0) ?? at;
  if (holder !== at && (holder.index < at.index || textOf(holder) !== "")) return undefined;
  return { kind: "titleLine", index: holder.index, lengthMm: redraw.lastMm / 2, sizePt: redraw.sizePt, label: "Kẻ đường thẳng dài bằng 1/2 dòng cuối của trích yếu" };
}

function checkRegions(regions: readonly Region[], all: readonly CheckParagraph[]): Issue[] {
  const issues: Issue[] = [];
  const counts = regions.map((region) => drawn(region.paragraphs));
  const extra = drawn(all) - counts.filter((count) => count > 0).length;
  const strange = all.some((p) => p.resolved.otherDrawing === true);
  regions.forEach((region, i) => {
    const { ruleId, what, reference, at, ratio, width } = region;
    const howLong = ratio.min === 1 ? "dài bằng dòng chữ" : "dài từ 1/3 đến 1/2 dòng chữ, đặt cân đối";
    if (counts[i] === 0) {
      if (extra > 0 || strange || at.resolved.underline === true) return;
      const typed = region.paragraphs.some((p) => TYPED_BROKEN.test(textOf(p)));
      issues.push(
        paragraphIssue(at, {
          ruleId,
          severity: "error",
          message: `${typed ? `Dưới ${what} đang gõ dấu gạch, dấu sao thay cho đường kẻ` : `Không thấy đường kẻ dưới ${what}`}; phải là đường kẻ ngang, nét liền, ${howLong}. Vào Khối > Sửa khối đầu để dựng lại, hoặc vẽ bằng Insert > Shapes > Line.`,
          reference,
          fix: typed ? undefined : redrawFix(region),
        }),
      );
      return;
    }
    const lengths = floating(region.paragraphs);
    if (counts[i] !== 1 || lengths.length !== 1 || width === undefined || lengths[0] <= 0) return;
    const min = width.min * ratio.min;
    const max = width.max * ratio.max;
    if (lengths[0] >= min * (1 - TOLERANCE) && lengths[0] <= max * (1 + TOLERANCE)) return;
    const expected = ratio.min === 1 ? `khoảng ${vn(max)} mm` : `khoảng ${vn(min)} đến ${vn(max)} mm`;
    issues.push(
      paragraphIssue(at, {
        ruleId,
        severity: "warning",
        message: `Đường kẻ dưới ${what} dài ${vn(lengths[0])} mm; phải ${howLong}, tức ${expected} (độ dài chữ là ước tính). Kéo lại đường kẻ hoặc vào Khối > Sửa khối đầu.`,
        reference,
        actual: `${vn(lengths[0])} mm`,
        expected,
        fix: redrawFix(region),
      }),
    );
  });
  return issues;
}

export function checkHeaderLines(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const state = profile.headerKind === "quocHieu";
  const canonical = state ? TIEU_NGU : profile.identifyingTitle;
  // Quốc hiệu và tiêu ngữ gõ chung một đoạn (xuống dòng bằng Shift+Enter) thì tiêu ngữ chỉ là một phần chữ của đoạn.
  const main = doc.paragraphs.find((p) => p.inTable && (matchTitle(p.resolved.text, canonical) !== "no" || textOf(p).includes(canonical)));
  if (!main?.table) return [];
  const table = doc.paragraphs.filter((p) => p.table?.index === main.table!.index);
  const end = table[table.length - 1].index;
  // Đường kẻ của khối đầu có thể neo ở đoạn trống trước hoặc ngay sau bảng.
  const around: CheckParagraph[] = doc.paragraphs.filter((p) => p.index < table[0].index);
  for (const p of doc.paragraphs) {
    if (p.index <= end) continue;
    if (p.inTable || textOf(p) !== "") break;
    around.push(p);
  }
  const right = columnTop(table, main.table.col);
  const regions: Region[] = [
    {
      ruleId: state ? "header.line.tieuNgu" : "header.line.tieuDe",
      what: state ? "tiêu ngữ" : "tiêu đề \"ĐẢNG CỘNG SẢN VIỆT NAM\"",
      reference: state ? LINE_RULES.tieuNgu.source : "HD 05, Phần II, Mục I.1.2",
      at: main,
      paragraphs: right,
      ratio: { min: 1, max: 1 },
      width: main.resolved.sizePt === undefined ? undefined : { min: textWidthMm(canonical, main.resolved.sizePt, true), max: textWidthMm(canonical, main.resolved.sizePt, true) },
    },
  ];
  if (state && main.table.col > 0) {
    const left = columnTop(table, 0);
    const names = left.filter((p) => /\p{L}/u.test(textOf(p)));
    const bold = names.filter((p) => p.resolved.bold === true);
    const issuer = bold.length > 0 ? bold : names.slice(-1);
    if (issuer.length > 0) {
      const width = widthOf(issuer, 200);
      regions.push({ ruleId: "header.line.coQuan", what: "tên cơ quan ban hành", reference: LINE_RULES.tenCoQuanBanHanh.source, at: issuer[issuer.length - 1], paragraphs: left, ratio: LINE_RULES.tenCoQuanBanHanh.lengthRatio, width: width && width.max <= AGENCY_WRAP_MM ? width : undefined });
    }
  }
  const issues = checkRegions(regions, [...around, ...table]);
  const title = state ? titleRegion(doc, profile, end) : undefined;
  return title ? [...issues, ...checkRegions([title], title.paragraphs)] : issues;
}
