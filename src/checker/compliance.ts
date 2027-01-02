import type { StandardProfile } from "../standards/types";
import { findBasisBlocks } from "./basisRules";
import { locateComponents, type Components } from "./componentMap";
import { groupTitle } from "./issueGroups";
import type { CheckDocument, Issue } from "./types";

/**
 * Bảng đối chiếu thể thức: mỗi thành phần của chuẩn một dòng, nói rõ đạt, sai, thiếu, hay add-in chưa kiểm tra được. Danh sách lỗi chỉ
 * cho biết chỗ sai; bảng này cho biết thêm chỗ nào đã xét và chỗ nào người trình phải tự xem.
 *
 * Mỗi mã quy tắc về thể thức thuộc đúng một dòng (có phép thử giữ điều này). Mã về nội dung (số liệu, chỗ chưa điền, căn cứ hết hiệu
 * lực…) không thuộc thể thức nên không vào bảng, chỉ đếm ở `outside`.
 */

export type RowStatus = "dat" | "sai" | "xem" | "thieu" | "chuaKiem" | "khongCo";
export const STATUS_LABELS: Record<RowStatus, string> = { dat: "Đạt", sai: "Sai", xem: "Cần xem", thieu: "Thiếu", chuaKiem: "Chưa kiểm tra được", khongCo: "Không có" };

export interface ComplianceRow {
  label: string;
  reference: string;
  status: RowStatus;
  note: string;
}

export interface Compliance {
  rows: ComplianceRow[];
  /** Số lỗi, cảnh báo về nội dung, nằm ngoài bảng thể thức. */
  outside: number;
}

/** Thành phần có mặt trong văn bản hay không: "unknown" là không nhận ra được, "none" là không có và cũng không bắt buộc. */
type Presence = "yes" | "unknown" | "none";

interface RowSpec {
  label: string;
  /** Mục của chuẩn: [Nghị định 30, Hướng dẫn 05]. */
  at: readonly [string, string];
  /** Tiền tố mã quy tắc thuộc dòng này. */
  rules: readonly string[];
  /** Những điểm add-in đã xét khi dòng này đạt. */
  checked: string;
  presence: (context: Context) => Presence;
  /** Phần chưa xét được dù thành phần có mặt và chưa thấy sai. */
  partial?: (context: Context) => string | undefined;
  /** Ghi chú khi không nhận ra hoặc không có. */
  absent: string;
  /** Ghi chú riêng khi không nhận ra, nếu khác với khi không có. */
  unknown?: string;
}

interface Context {
  doc: CheckDocument;
  found: Components;
  state: boolean;
}

const known = (value: unknown): Presence => (value ? "yes" : "unknown");
const optional = (value: unknown): Presence => (value ? "yes" : "none");
const HEADER_ABSENT = "Không nhận ra trong bảng khối đầu. Khối đầu gõ bằng dấu cách, dấu tab thì add-in không biết chữ nào thuộc cột nào; hãy tự xem hoặc dùng Dựng lại khối đầu.";
const says = (doc: CheckDocument, pattern: RegExp): boolean => doc.paragraphs.some((p) => pattern.test(p.resolved.text.trim()));

export const ROWS: readonly RowSpec[] = [
  {
    label: "Khổ giấy, lề trang, phông chữ, màu chữ",
    at: ["Mục I.1 đến I.4", "Mục IV.1 đến IV.4"],
    rules: ["page.paper", "page.orientation", "page.margin", "page.headerDistance", "font.name", "font.color", "font.legacy", "table.font"],
    checked: "khổ A4, bốn lề, phông Times New Roman, chữ màu đen",
    presence: ({ doc }) => known(doc.pages.length),
    absent: "Word không trả về thông số trang.",
  },
  {
    label: "Số trang",
    at: ["Mục I.7", "Mục IV.5"],
    rules: ["page.number"],
    checked: "giữa lề trên, cỡ chữ, không hiện ở trang thứ nhất",
    presence: ({ doc }) => (doc.pageNumbers === undefined ? "unknown" : doc.pageNumbers.some((page) => page.inHeader || page.inFooter) ? "yes" : "none"),
    absent: "Văn bản chưa đánh số trang. Văn bản một trang thì không cần.",
    unknown: "Không đọc được đầu trang, chân trang của tài liệu; hãy tự xem ở File > Print.",
  },
  {
    label: "Quốc hiệu và Tiêu ngữ, hoặc tiêu đề Đảng",
    at: ["Mục II.1", "Mục I.1"],
    rules: ["header.quocHieu", "header.tieuNgu", "header.tieuDe", "header.tieuNguChinhQuyen", "header.line.tieuNgu", "header.line.tieuDe", "header.mixed", "header.otherStandard", "missing.title", "missing.tieuNgu", "missing.header"],
    checked: "đúng chữ, in hoa, đậm, cỡ chữ, canh giữa, đường kẻ",
    presence: ({ found }) => known(found.title),
    absent: "Không thấy dòng này trong văn bản.",
  },
  {
    label: "Tên cơ quan, tổ chức ban hành",
    at: ["Mục II.2", "Mục I.2"],
    rules: ["header.coQuan", "header.star", "header.line.coQuan"],
    checked: "in hoa, đậm hoặc không đậm theo cấp, cỡ chữ, canh giữa, đường kẻ hoặc dấu sao. Add-in không biết tên có đúng với quyết định thành lập hay không",
    presence: ({ found }) => known(found.issuer.length),
    partial: ({ found }) => ([...found.parents, ...found.issuer].some((p) => p.resolved.softBreak === true) ? "Hai cấp cơ quan gõ chung một đoạn (Shift+Enter) nên chưa xét được cấp nào in đậm; hãy tự xem." : undefined),
    absent: HEADER_ABSENT,
  },
  {
    label: "Số, ký hiệu",
    at: ["Mục II.3", "Mục I.3"],
    rules: ["header.so", "missing.so"],
    checked: "cách ghi, chữ viết tắt tên loại, cỡ chữ, canh giữa",
    presence: ({ found }) => known(found.so),
    absent: HEADER_ABSENT,
  },
  {
    label: "Địa danh và thời gian ban hành",
    at: ["Mục II.4", "Mục I.4"],
    rules: ["header.date", "header.place", "missing.date"],
    checked: "cách ghi ngày, tháng, năm; in nghiêng, cỡ chữ, canh giữa",
    presence: ({ found }) => known(found.date),
    absent: HEADER_ABSENT,
  },
  {
    label: "Tên loại và trích yếu nội dung",
    at: ["Mục II.5", "Mục I.5"],
    rules: ["title", "header.vv", "header.line.trichYeu", "missing.tenLoai", "missing.trichYeu"],
    checked: "in hoa tên loại, đậm, cỡ chữ, canh giữa, dấu cuối, đường kẻ hoặc gạch nối. Trích yếu có đúng nội dung hay không thì bạn đọc lại",
    presence: ({ found }) => known(found.typeTitle ?? found.letterSubject[0]),
    absent: "Không nhận ra tên loại hoặc trích yếu công văn.",
  },
  {
    label: "Căn cứ ban hành",
    at: ["Mục II.6.a", "Mục I.6.2.3"],
    rules: ["basis.dash", "basis.italic", "basis.upright", "basis.size", "basis.punctuation", "basis.verdict", "basis.order", "basis.law", "basis.proposal", "basis.authority"],
    checked: "chữ nghiêng hoặc đứng, dấu cuối dòng, thứ tự hiệu lực",
    presence: ({ doc }) => optional(findBasisBlocks(doc).length),
    absent: "Văn bản không có khối căn cứ.",
  },
  {
    label: "Bố cục và trình bày nội dung",
    at: ["Mục II.6", "Mục I.6"],
    rules: ["font.size", "paragraph", "structure", "list", "body", "punct"],
    checked: "cỡ chữ, kiểu chữ, canh đều, thụt đầu dòng, giãn đoạn, giãn dòng, đề mục, số thứ tự",
    presence: ({ doc }) => known(doc.paragraphs.some((p) => !p.inTable && p.resolved.text.trim() !== "")),
    absent: "Không thấy nội dung ngoài bảng.",
  },
  {
    label: "Viết hoa, viện dẫn văn bản",
    at: ["Mục II.6.b và Phụ lục II", "Mục I.6.1"],
    rules: ["cap", "cite", "text.sohieu", "text.abbreviation"],
    checked: "các mẫu viết hoa và viện dẫn thường gặp; không thay được việc đọc lại",
    presence: ({ doc }) => known(doc.paragraphs.some((p) => !p.inTable && p.resolved.text.trim() !== "")),
    absent: "Không thấy nội dung ngoài bảng.",
  },
  {
    label: "Kính gửi, Kính trình",
    at: ["Mục II.9.a, II.9.b", "Mục I.9.2.3 đến I.9.2.5"],
    rules: ["header.kinhGui", "missing.kinhGui"],
    checked: "kiểu chữ, cỡ chữ, dấu hai chấm, gạch đầu dòng, dấu cuối dòng",
    presence: ({ found }) => optional(found.kinhGui),
    absent: "Văn bản không có Kính gửi.",
  },
  {
    label: "Chức vụ, họ tên người ký",
    at: ["Mục II.7", "Mục I.7"],
    rules: ["footer.quyenHan", "footer.chucVu", "footer.hoTen", "footer.kyTen", "footer.keepWithBody", "missing.nguoiKy", "missing.hoTen"],
    checked: "cách ghi quyền hạn, in hoa, đậm, cỡ chữ, canh giữa, học hàm học vị. Đúng thẩm quyền ký hay không thì add-in không kết luận",
    presence: ({ found }) => known(found.positions.length || found.signer),
    absent: "Không nhận ra khối ký cạnh Nơi nhận (văn bản nhiều bên ký, hoặc khối ký không đặt trong bảng); hãy tự xem.",
  },
  {
    label: "Nơi nhận",
    at: ["Mục II.9", "Mục I.9"],
    rules: ["footer.noiNhan", "missing.noiNhan"],
    checked: "kiểu chữ, cỡ chữ, gạch đầu dòng, dấu cuối dòng, Như trên, nơi lưu. Đủ đơn vị nhận hay chưa thì bạn xem lại",
    presence: ({ found }) => optional(found.noiNhan),
    absent: "Văn bản không có Nơi nhận.",
  },
  {
    label: "Phụ lục",
    at: ["Mục III.1", "Mục II.1"],
    rules: ["appendix"],
    checked: "số thứ tự, tên, dòng chỉ dẫn kèm theo, số trang riêng",
    presence: ({ doc }) => optional(says(doc, /^phụ lục(?:\s+[IVXLC\d]+)?(?:\s*[.:]|$)/iu)),
    absent: "Văn bản không có phụ lục.",
  },
  {
    label: "Dấu khẩn, chỉ dẫn phạm vi lưu hành, dự thảo",
    at: ["Mục III.2", "Mục II.3, II.4"],
    rules: ["urgency", "extras"],
    checked: "vị trí, kiểu chữ, cỡ chữ",
    presence: ({ doc }) => optional(says(doc, /^(?:HỎA TỐC|HOẢ TỐC|THƯỢNG KHẨN|KHẨN|DỰ THẢO.*|LƯU HÀNH NỘI BỘ|XEM XONG TRẢ LẠI|XONG HỘI NGHỊ TRẢ LẠI|KHÔNG PHỔ BIẾN.*)$/u)),
    absent: "Văn bản không có các chỉ dẫn này (chỉ ghi khi cần).",
  },
];

/** Những điểm add-in không đọc được hoặc không đủ căn cứ để kết luận. */
const MANUAL: ReadonlyArray<{ label: string; at: readonly [string, string]; note: string }> = [
  { label: "Dấu, chữ ký số của cơ quan", at: ["Mục II.8", "Mục I.8"], note: "Đóng dấu, ký số sau khi trình ký; add-in không xét hình ảnh và chữ ký số." },
  { label: "Dấu chỉ độ mật", at: ["Mục III.2.a", "Mục II.2"], note: "Xác định độ mật theo pháp luật về bảo vệ bí mật nhà nước; add-in không xét." },
];

const belongs = (ruleId: string, prefix: string): boolean => ruleId === prefix || ruleId.startsWith(`${prefix}.`) || (prefix === "header.coQuan" && ruleId.startsWith(prefix));

/** Dòng của bảng mà một mã quy tắc thuộc về; tiền tố dài hơn được ưu tiên. */
export function rowOf(ruleId: string): RowSpec | undefined {
  let best: { row: RowSpec; length: number } | undefined;
  for (const row of ROWS) for (const prefix of row.rules) if (belongs(ruleId, prefix) && prefix.length > (best?.length ?? 0)) best = { row, length: prefix.length };
  return best?.row;
}

const reference = (at: readonly [string, string], state: boolean): string => (state ? `Nghị định 30, Phụ lục I, ${at[0]}` : `Hướng dẫn 05, Phần II, ${at[1]}`);

/** Tên các loại lỗi của một dòng, mỗi loại một lần, kèm số chỗ. */
function describe(issues: readonly Issue[]): string {
  const groups = new Map<string, Issue[]>();
  for (const issue of issues) groups.set(issue.ruleId, [...(groups.get(issue.ruleId) ?? []), issue]);
  return [...groups].map(([ruleId, list]) => `${groupTitle(ruleId, list).replace(/[.;:\s]+$/u, "")}${list.length > 1 ? ` (${list.length} chỗ)` : ""}`).join("; ");
}

export function buildCompliance(doc: CheckDocument, issues: readonly Issue[], profile: StandardProfile): Compliance {
  const state = profile.headerKind === "quocHieu";
  const context: Context = { doc, found: locateComponents(doc, profile), state };
  const byRow = new Map<RowSpec, Issue[]>();
  let outside = 0;
  for (const issue of issues) {
    const row = rowOf(issue.ruleId);
    if (row) byRow.set(row, [...(byRow.get(row) ?? []), issue]);
    else outside += 1;
  }

  const rows = ROWS.map((spec): ComplianceRow => {
    const base = { label: spec.label, reference: reference(spec.at, state) };
    const found = byRow.get(spec) ?? [];
    if (found.length > 0) {
      const missing = found.some((issue) => issue.ruleId.startsWith("missing.") || issue.ruleId.endsWith(".missing"));
      const errors = found.filter((issue) => issue.severity === "error");
      return { ...base, status: missing ? "thieu" : errors.length > 0 ? "sai" : "xem", note: `${describe(errors.length > 0 ? errors : found)}.${errors.length > 0 && errors.length < found.length ? ` Thêm ${found.length - errors.length} cảnh báo.` : ""}` };
    }
    const presence = spec.presence(context);
    const partial = presence === "yes" ? spec.partial?.(context) : undefined;
    if (partial) return { ...base, status: "xem", note: partial };
    if (presence === "yes") return { ...base, status: "dat", note: `Đã xét: ${spec.checked}.` };
    return { ...base, status: presence === "none" ? "khongCo" : "chuaKiem", note: presence === "unknown" ? (spec.unknown ?? spec.absent) : spec.absent };
  });
  return { rows: [...rows, ...MANUAL.map(({ label, at, note }): ComplianceRow => ({ label, reference: reference(at, state), status: "chuaKiem", note }))], outside };
}

/** "9 đạt, 2 sai, 1 thiếu…" theo thứ tự cần chú ý trước. */
export function complianceSummary(rows: readonly ComplianceRow[]): string {
  const order: readonly RowStatus[] = ["thieu", "sai", "xem", "dat", "chuaKiem", "khongCo"];
  return order.flatMap((status) => {
    const count = rows.filter((row) => row.status === status).length;
    return count === 0 ? [] : [`${count} ${STATUS_LABELS[status].toLowerCase()}`];
  }).join(", ");
}

/** Bảng dạng chữ, dùng cho báo cáo và tệp Word. */
export const complianceTable = (rows: readonly ComplianceRow[]): string[][] => [["STT", "Thành phần", "Kết quả", "Ghi chú", "Quy định"], ...rows.map((row, i) => [String(i + 1), row.label, STATUS_LABELS[row.status], row.note, row.reference])];
