import { TIEU_NGU } from "../ooxml/headerBlock";
import type { DocType, StandardProfile } from "../standards/types";
import { matchTitle } from "./common";
import { isSignerMissing, typeTitle } from "./componentRules";
import type { CheckDocument, CheckParagraph } from "./types";

/**
 * Tìm các thành phần thể thức trong văn bản: đoạn nào là tên cơ quan, số và ký hiệu, trích yếu, chức vụ người ký… Dùng chung cho quy
 * tắc trình bày (`componentLook.ts`) và bảng đối chiếu (`compliance.ts`) để hai nơi hiểu văn bản như nhau.
 *
 * Khối đầu, ô chữ ký chỉ nhận được khi đặt trong bảng (cách trình bày thông dụng); gõ bằng dấu tab, dấu cách thì không biết chữ nào
 * thuộc cột nào nên để trống và bảng đối chiếu ghi "chưa kiểm tra được".
 */

export interface Components {
  /** Quốc hiệu hoặc tiêu đề Đảng. */
  title?: CheckParagraph;
  tieuNgu?: CheckParagraph;
  /** Tên cơ quan ở cột trái: các dòng trên cùng là cơ quan chủ quản, các dòng dưới là cơ quan ban hành. */
  parents: CheckParagraph[];
  issuer: CheckParagraph[];
  so?: CheckParagraph;
  date?: CheckParagraph;
  /** Trích yếu công văn dưới số và ký hiệu. */
  letterSubject: CheckParagraph[];
  typeTitle?: CheckParagraph;
  subject: CheckParagraph[];
  /** Đoạn có từ "Kính gửi", "Kính trình" và các nơi nhận ở dòng, ô khác. */
  kinhGui?: CheckParagraph;
  kinhGuiNames: CheckParagraph[];
  noiNhan?: CheckParagraph;
  recipients: CheckParagraph[];
  /** Quyền hạn, chức vụ và họ tên người ký ở ô bên phải "Nơi nhận". */
  positions: CheckParagraph[];
  signer?: CheckParagraph;
}

export const plain = (p: CheckParagraph): string => p.resolved.text.replace(/\s+/g, " ").trim();
const SO = /^Số(?!\p{L})/u;
const DATE = /ngày.*tháng.*năm/u;
const LETTER_SUBJECT = /^(?:V\/v|về việc)(?!\p{L})/iu;
const KINH_GUI = /^Kính\s+(?:gửi|trình)(?!\p{L})/iu;
const NOI_NHAN = /^nơi nhận\s*:?$/iu;
/** Đoạn không thể là trích yếu của văn bản có tên loại. */
const NOT_SUBJECT = /^(?:Kính\s+(?:gửi|trình)|Căn cứ|Theo đề nghị|Điều\s+\d|Chương\s|Phần\s|[IVX]+\.|\d+\.|[-–—_*.]+$|\()/u;
const NO_SUBJECT = /^(?:GIẤY GIỚI THIỆU|GIẤY NGHỈ PHÉP|THƯ CÔNG|BẢN KIỂM ĐIỂM|GIẤY CHỨNG NHẬN|GIẤY ĐI ĐƯỜNG|PHIẾU)/u;
/** Trích yếu dài hơn mức này mà không canh giữa là đoạn văn của nội dung. */
const SUBJECT_MAX = 250;
const TYPE_TITLE_WITHIN = 8;
/** Chỉ tìm "Kính gửi" trong bấy nhiêu đoạn có chữ đầu tiên của phần nội dung. */
const KINH_GUI_WITHIN = 8;

/** Đoạn của một cột trong bảng khối đầu, từ trên xuống, dừng ở dòng số, ngày tháng hoặc trích yếu. */
export function columnTop(table: readonly CheckParagraph[], col: number): CheckParagraph[] {
  const column = table.filter((p) => p.table?.col === col);
  const end = column.findIndex((p) => SO.test(plain(p)) || DATE.test(plain(p)) || LETTER_SUBJECT.test(plain(p)));
  return end < 0 ? column : column.slice(0, end);
}

const sameCell = (a: CheckParagraph, b: CheckParagraph): boolean => a.table !== undefined && a.table.index === b.table?.index && a.table.row === b.table.row && a.table.col === b.table.col;

/** Loại văn bản theo dòng tên loại; tên dài khớp trước. */
export function docTypeOf(title: CheckParagraph | undefined, profile: StandardProfile): DocType | undefined {
  if (!title) return undefined;
  const text = plain(title).toUpperCase();
  const names = profile.docTypes.map((type) => ({ type, name: type.name.replace(/\s*\(.*\)$/u, "").toUpperCase() }));
  return names.filter(({ name }) => text.startsWith(name)).sort((a, b) => b.name.length - a.name.length)[0]?.type;
}

function subjectOf(doc: CheckDocument, title: CheckParagraph): CheckParagraph[] {
  if (NO_SUBJECT.test(plain(title))) return [];
  const lines: CheckParagraph[] = [];
  for (const p of doc.paragraphs) {
    if (p.index <= title.index) continue;
    const text = plain(p);
    if (text === "" && lines.length === 0) continue;
    if (p.inTable || text === "" || NOT_SUBJECT.test(text)) break;
    const { align } = p.resolved;
    if (lines.length === 0 ? align !== "center" && text.length > SUBJECT_MAX : align !== "center" || text === text.toUpperCase()) break;
    lines.push(p);
  }
  return lines;
}

/** Các dòng trên cùng của cột trái, tách cơ quan chủ quản (không đậm) với cơ quan ban hành (đậm). */
function splitAgencies(lines: CheckParagraph[]): Pick<Components, "parents" | "issuer"> {
  const firstBold = lines.findIndex((p) => p.resolved.bold === true);
  // Không dòng nào đậm: dòng cuối là cơ quan ban hành.
  const at = firstBold < 0 ? lines.length - 1 : firstBold;
  return { parents: lines.slice(0, Math.max(0, at)), issuer: lines.slice(Math.max(0, at)) };
}

export function locateComponents(doc: CheckDocument, profile: StandardProfile): Components {
  const state = profile.headerKind === "quocHieu";
  const filled = doc.paragraphs.filter((p) => plain(p) !== "");
  const isTitle = (p: CheckParagraph): boolean => matchTitle(p.resolved.text, profile.identifyingTitle) !== "no" || plain(p).includes(profile.identifyingTitle);
  const title = filled.find((p) => p.inTable && isTitle(p)) ?? filled.find(isTitle);
  const found: Components = { title, parents: [], issuer: [], letterSubject: [], subject: [], kinhGuiNames: [], recipients: [], positions: [] };
  if (state) found.tieuNgu = filled.find((p) => matchTitle(p.resolved.text, TIEU_NGU) !== "no" || plain(p).includes(TIEU_NGU));

  const bodyStart = filled.find((p) => !p.inTable && p.index > (title?.index ?? -1))?.index ?? Infinity;
  if (title?.table) {
    const { index: table, col } = title.table;
    const header = filled.filter((p) => p.inTable && p.index < bodyStart && p.table!.index >= table);
    if (col > 0) Object.assign(found, splitAgencies(columnTop(header.filter((p) => p.table!.index === table), 0).filter((p) => /\p{L}/u.test(plain(p)))));
    found.so = header.find((p) => SO.test(plain(p)));
    found.date = header.find((p) => !SO.test(plain(p)) && DATE.test(plain(p)));
    const vv = header.find((p) => LETTER_SUBJECT.test(plain(p)));
    if (vv) found.letterSubject = [vv, ...takeWhile(header.filter((p) => p.index > vv.index && sameCell(p, vv)), (p) => plain(p) !== plain(p).toUpperCase())];
  }

  // Tên loại ở xa đầu văn bản là của một biểu mẫu, một văn bản đính kèm, không phải của văn bản này.
  const main = typeTitle(doc, profile);
  if (main && filled.filter((p) => !p.inTable).slice(0, TYPE_TITLE_WITHIN).includes(main)) found.typeTitle = main;
  if (found.typeTitle) found.subject = subjectOf(doc, found.typeTitle);

  const body = filled.filter((p) => !p.inTable && p.index >= bodyStart).slice(0, KINH_GUI_WITHIN);
  const kinhGui = filled.find((p) => KINH_GUI.test(plain(p)) && (p.inTable ? p.index < (body[KINH_GUI_WITHIN - 1]?.index ?? Infinity) : body.includes(p)));
  if (kinhGui) {
    found.kinhGui = kinhGui;
    if (kinhGui.table) {
      const { index, row, col } = kinhGui.table;
      found.kinhGuiNames = filled.filter((p) => p.table?.index === index && p.table.row === row && (p.table.col > col || (p.table.col === col && p.index > kinhGui.index)));
    } else found.kinhGuiNames = takeWhile(filled.filter((p) => p.index > kinhGui.index), (p) => !p.inTable && /^[-–—]/u.test(plain(p)));
  }

  const noiNhan = filled.find((p) => p.inTable && NOI_NHAN.test(plain(p))) ?? filled.find((p) => NOI_NHAN.test(plain(p)));
  if (noiNhan) {
    found.noiNhan = noiNhan;
    if (noiNhan.table) {
      const { index, row, col } = noiNhan.table;
      found.recipients = filled.filter((p) => p.index > noiNhan.index && sameCell(p, noiNhan));
      const beside = filled.filter((p) => p.table?.index === index && p.table.row === row && p.table.col !== col);
      const cell = beside.filter((p) => p.table!.col === beside[0].table!.col);
      const confirmed = cell.findIndex((p) => /^Xác nhận/u.test(plain(p)));
      const sign = confirmed < 0 ? cell : cell.slice(0, confirmed);
      if (sign.length > 0 && isSignerMissing(sign)) found.positions = sign;
      else {
        found.positions = sign.slice(0, -1);
        found.signer = sign[sign.length - 1];
      }
      // "(Ký tên, đóng dấu)" là lời nhắc của biểu mẫu, không phải chức vụ.
      found.positions = found.positions.filter((p) => !plain(p).startsWith("("));
    } else found.recipients = takeWhile(filled.filter((p) => p.index > noiNhan.index), (p) => !p.inTable && /^[-–—]/u.test(plain(p)));
  }
  return found;
}

function takeWhile<T>(list: readonly T[], test: (item: T) => boolean): T[] {
  const end = list.findIndex((item) => !test(item));
  return end < 0 ? [...list] : list.slice(0, end);
}
