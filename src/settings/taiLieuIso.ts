import { cleanText, hasStrings, isRecord, newId, storedList } from "./danhSach";
import { isIsoDay, isoDay, vnDay } from "./ngay";

/** Danh mục tài liệu nội bộ của hệ thống quản lý chất lượng (ISO 9001:2015): lần ban hành, ngày hiệu lực, lịch rà soát, lịch sử sửa đổi. */
export interface IsoIssue {
  lan: string;
  ngayHieuLuc: string;
  noiDung: string;
}

export interface IsoDoc {
  id: string;
  maHieu: string;
  ten: string;
  loai: string;
  donVi: string;
  /** Các lần ban hành, cũ trước mới sau; lần cuối là lần đang dùng. */
  banHanh: IsoIssue[];
  /** Ngày rà soát gần nhất và ngày rà soát tới. */
  ngayRaSoat: string;
  hanRaSoat: string;
  /** Chu kỳ rà soát theo tháng; 0 nếu tự đặt ngày từng lần. */
  chuKy: number;
  /** Ngày hết hiệu lực; trống khi còn dùng. */
  hetHieuLuc: string;
  ghiChu: string;
}

export const ISO_KINDS = ["Quy trình", "Hướng dẫn", "Biểu mẫu", "Quy định", "Chính sách", "Mục tiêu", "Tài liệu bên ngoài"] as const;
const TEXT_KEYS = ["maHieu", "ten", "loai", "donVi", "ghiChu"] as const;
const day = (value: unknown): value is string => value === "" || (typeof value === "string" && isIsoDay(value));
const isIssue = (v: unknown): v is IsoIssue => isRecord(v) && hasStrings(v, ["lan", "noiDung"]) && v.lan !== "" && typeof v.ngayHieuLuc === "string" && isIsoDay(v.ngayHieuLuc);
export const MAX_CYCLE = 120;
const isCycle = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_CYCLE;

export const isoDocs = storedList<IsoDoc>(
  "nd30.tailieuiso",
  (v): v is IsoDoc =>
    isRecord(v) && hasStrings(v, ["id", ...TEXT_KEYS]) && v.maHieu !== "" && v.ten !== "" && Array.isArray(v.banHanh) && v.banHanh.length > 0 && v.banHanh.every(isIssue) && day(v.ngayRaSoat) && day(v.hanRaSoat) && day(v.hetHieuLuc) && isCycle(v.chuKy),
);

export const newIsoDoc = (): IsoDoc => ({ id: newId(), maHieu: "", ten: "", loai: "", donVi: "", banHanh: [{ lan: "", ngayHieuLuc: "", noiDung: "" }], ngayRaSoat: "", hanRaSoat: "", chuKy: 0, hetHieuLuc: "", ghiChu: "" });

export const currentIssue = (doc: IsoDoc): IsoIssue => doc.banHanh[doc.banHanh.length - 1];
export const cleanIssue = (issue: IsoIssue): IsoIssue => ({ lan: cleanText(issue.lan), ngayHieuLuc: issue.ngayHieuLuc, noiDung: cleanText(issue.noiDung) });

export function cleanIsoDoc(doc: IsoDoc): IsoDoc {
  const copy = { ...doc, banHanh: doc.banHanh.map(cleanIssue) };
  for (const key of TEXT_KEYS) copy[key] = cleanText(copy[key]);
  return copy;
}

const sameText = (a: string, b: string): boolean => cleanText(a).toLowerCase() === cleanText(b).toLowerCase();

export function validateIssue(issue: IsoIssue, before: readonly IsoIssue[]): string[] {
  const errors: string[] = [];
  if (cleanText(issue.lan) === "") errors.push("Hãy nhập lần ban hành.");
  else if (before.some((b) => sameText(b.lan, issue.lan))) errors.push("Lần ban hành này đã có.");
  if (!isIsoDay(issue.ngayHieuLuc)) errors.push("Hãy chọn ngày hiệu lực.");
  else if (before.some((b) => b.ngayHieuLuc > issue.ngayHieuLuc)) errors.push("Ngày hiệu lực không được trước lần ban hành cũ.");
  return errors;
}

export function validateIsoDoc(doc: IsoDoc, others: readonly IsoDoc[]): string[] {
  const errors: string[] = [];
  if (cleanText(doc.maHieu) === "") errors.push("Hãy nhập mã hiệu.");
  else if (others.some((d) => d.id !== doc.id && sameText(d.maHieu, doc.maHieu))) errors.push("Mã hiệu này đã có trong danh mục.");
  if (cleanText(doc.ten) === "") errors.push("Hãy nhập tên tài liệu.");
  if (!isCycle(doc.chuKy)) errors.push(`Chu kỳ rà soát là số tháng từ 1 đến ${MAX_CYCLE}, hoặc để trống.`);
  return [...errors, ...validateIssue(currentIssue(doc), doc.banHanh.slice(0, -1))];
}

/** Cộng tháng; ngày không có trong tháng đích thì lấy ngày cuối tháng. */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const last = new Date(y, m - 1 + months + 1, 0).getDate();
  return isoDay(new Date(y, m - 1 + months, Math.min(d, last)));
}

/** Ghi đã rà soát, giữ nguyên nội dung; ngày rà soát tới tính theo chu kỳ, không có chu kỳ thì để trống. */
export const reviewed = (doc: IsoDoc, today: string): IsoDoc => ({ ...doc, ngayRaSoat: today, hanRaSoat: doc.chuKy > 0 ? addMonths(today, doc.chuKy) : "" });

/** Thêm lần ban hành mới; ban hành lại cũng là một lần rà soát. */
export const reissued = (doc: IsoDoc, issue: IsoIssue): IsoDoc => ({ ...doc, banHanh: [...doc.banHanh, cleanIssue(issue)], ngayRaSoat: issue.ngayHieuLuc, hanRaSoat: doc.chuKy > 0 ? addMonths(issue.ngayHieuLuc, doc.chuKy) : "" });

export const isoReview = (doc: IsoDoc): { thoiHan: string; xong: boolean } => ({ thoiHan: doc.hanRaSoat, xong: doc.hetHieuLuc !== "" });

/** Còn hiệu lực đứng trước, theo mã hiệu. */
export const orderedDocs = (list: readonly IsoDoc[]): IsoDoc[] =>
  [...list].sort((a, b) => Number(a.hetHieuLuc !== "") - Number(b.hetHieuLuc !== "") || a.maHieu.localeCompare(b.maHieu, "vi", { numeric: true }));

export const LIST_HEADER = ["TT", "Mã hiệu", "Tên tài liệu", "Loại", "Lần ban hành", "Ngày hiệu lực", "Đơn vị giữ", "Rà soát tới", "Tình trạng, ghi chú"] as const;

export const listRows = (list: readonly IsoDoc[]): string[][] => [
  [...LIST_HEADER],
  ...orderedDocs(list).map((d, i) => {
    const { lan, ngayHieuLuc } = currentIssue(d);
    return [String(i + 1), d.maHieu, d.ten, d.loai, lan, vnDay(ngayHieuLuc), d.donVi, d.hetHieuLuc === "" ? vnDay(d.hanRaSoat) : "", [d.hetHieuLuc === "" ? "Còn hiệu lực" : `Hết hiệu lực từ ngày ${vnDay(d.hetHieuLuc)}`, d.ghiChu].filter(Boolean).join("; ")];
  }),
];

export const HISTORY_HEADER = ["TT", "Mã hiệu", "Tên tài liệu", "Lần ban hành", "Ngày hiệu lực", "Nội dung sửa đổi"] as const;

export const historyRows = (list: readonly IsoDoc[]): string[][] => [
  [...HISTORY_HEADER],
  ...orderedDocs(list)
    .flatMap((d) => d.banHanh.map((b) => [d.maHieu, d.ten, b.lan, vnDay(b.ngayHieuLuc), b.noiDung]))
    .map((row, i) => [String(i + 1), ...row]),
];
