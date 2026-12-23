import { cleanText, hasStrings, isRecord, storedList } from "./danhSach";
import { isIsoDay, vnDay } from "./ngay";
import { workingDaysBetween, type SpecialDay } from "./ngayLamViec";

/**
 * Hồ sơ trình duyệt: mỗi văn bản có các lần trình (cấp duyệt, ngày trình, ngày trả, kết quả, lý do trả) và các ý kiến góp ý
 * kèm việc tiếp thu, giải trình. Người dùng tự nhập, dữ liệu chỉ nằm trên máy này.
 */
export type StepResult = "" | "dat" | "tra";
export interface SubmitStep {
  cap: string;
  ngayTrinh: string;
  ngayTra: string;
  ketQua: StepResult;
  lyDo: string;
}

export type OpinionHandling = "" | "tiepThu" | "motPhan" | "giaiTrinh";
export interface Opinion {
  coQuan: string;
  noiDung: string;
  xuLy: OpinionHandling;
  giaiTrinh: string;
}

export interface Dossier {
  id: string;
  ten: string;
  soKyHieu: string;
  /** Hạn phải trình xong hoặc phải phát hành; trống nếu không có. */
  han: string;
  xong: boolean;
  buoc: SubmitStep[];
  yKien: Opinion[];
}

/** Các cấp gợi ý theo thứ tự trình; người dùng gõ tên khác được. */
export const LEVELS = ["Lãnh đạo phòng", "Lãnh đạo Chi cục", "Sở"] as const;
export const RESULT_LABELS: Record<StepResult, string> = { "": "Đang chờ", dat: "Đồng ý", tra: "Trả lại" };
export const HANDLING_LABELS: Record<OpinionHandling, string> = { "": "Chưa xử lý", tiepThu: "Tiếp thu", motPhan: "Tiếp thu một phần", giaiTrinh: "Giải trình" };

const day = (value: unknown): boolean => value === "" || (typeof value === "string" && isIsoDay(value));
const isStep = (v: unknown): v is SubmitStep => isRecord(v) && hasStrings(v, ["cap", "ngayTrinh", "ngayTra", "ketQua", "lyDo"]) && isIsoDay(v.ngayTrinh as string) && day(v.ngayTra) && (v.ketQua as string) in RESULT_LABELS;
const isOpinion = (v: unknown): v is Opinion => isRecord(v) && hasStrings(v, ["coQuan", "noiDung", "xuLy", "giaiTrinh"]) && (v.xuLy as string) in HANDLING_LABELS;

export const dossiers = storedList<Dossier>(
  "nd30.hosotrinh",
  (v): v is Dossier =>
    isRecord(v) && hasStrings(v, ["id", "ten", "soKyHieu", "han"]) && day(v.han) && typeof v.xong === "boolean" && Array.isArray(v.buoc) && v.buoc.every(isStep) && Array.isArray(v.yKien) && v.yKien.every(isOpinion),
);

export const lastStep = (dossier: Dossier): SubmitStep | undefined => dossier.buoc[dossier.buoc.length - 1];

/** Cấp nên trình tiếp: được đồng ý thì lên cấp sau; bị trả lại thì trình lại cấp đó. */
export function nextLevel(dossier: Dossier): string {
  const last = lastStep(dossier);
  if (!last) return LEVELS[0];
  if (last.ketQua !== "dat") return last.cap;
  const at = (LEVELS as readonly string[]).indexOf(last.cap);
  return at < 0 ? "" : (LEVELS[at + 1] ?? "");
}

export const emptyStep = (dossier: Dossier, today: string): SubmitStep => ({ cap: nextLevel(dossier), ngayTrinh: today, ngayTra: "", ketQua: "", lyDo: "" });

export function validateStep(step: SubmitStep, previous?: SubmitStep): string[] {
  const errors: string[] = [];
  if (cleanText(step.cap) === "") errors.push("Hãy nhập cấp duyệt.");
  if (!isIsoDay(step.ngayTrinh)) errors.push("Hãy chọn ngày trình.");
  if (previous && isIsoDay(step.ngayTrinh) && step.ngayTrinh < (previous.ngayTra || previous.ngayTrinh)) errors.push("Ngày trình không được trước lần trình liền trước.");
  if (step.ketQua !== "" && !isIsoDay(step.ngayTra)) errors.push("Hãy chọn ngày trả.");
  if (step.ketQua === "" && step.ngayTra !== "") errors.push("Đã có ngày trả thì hãy chọn kết quả.");
  if (isIsoDay(step.ngayTra) && isIsoDay(step.ngayTrinh) && step.ngayTra < step.ngayTrinh) errors.push("Ngày trả không được trước ngày trình.");
  if (step.ketQua === "tra" && cleanText(step.lyDo) === "") errors.push("Hãy ghi lý do trả lại.");
  return errors;
}

/** Hồ sơ đang ở đâu, bao nhiêu ngày làm việc. */
export function dossierState(dossier: Dossier, today: string, special: readonly SpecialDay[]): string {
  if (dossier.xong) return "Đã xong";
  const last = lastStep(dossier);
  if (!last) return "Chưa trình";
  if (last.ketQua === "tra") return `${last.cap} trả lại ngày ${vnDay(last.ngayTra)}, chờ sửa và trình lại`;
  if (last.ketQua === "dat") return `${last.cap} đã đồng ý ngày ${vnDay(last.ngayTra)}`;
  return `Đang ở ${last.cap} từ ${vnDay(last.ngayTrinh)}, ${workingDaysBetween(last.ngayTrinh, today, special)} ngày làm việc`;
}

/** Ý kiến chưa đủ thông tin để đưa vào bảng tiếp thu, giải trình. */
export function opinionProblems(opinions: readonly Opinion[]): string[] {
  return opinions.flatMap((o, i) => {
    const missing = [
      o.coQuan === "" ? "cơ quan góp ý" : "",
      o.noiDung === "" ? "nội dung góp ý" : "",
      o.xuLy === "" ? "tiếp thu hay giải trình" : "",
      (o.xuLy === "giaiTrinh" || o.xuLy === "motPhan") && o.giaiTrinh === "" ? "lý do giải trình" : "",
    ].filter((text) => text !== "");
    return missing.length === 0 ? [] : [`Ý kiến ${i + 1} thiếu ${missing.join(", ")}.`];
  });
}

export const PROGRESS_HEADER = ["TT", "Văn bản", "Số, ký hiệu", "Lần trình", "Cấp duyệt", "Ngày trình", "Ngày trả", "Số ngày làm việc", "Kết quả", "Lý do trả"] as const;
export const OPINION_HEADER = ["TT", "Cơ quan, đơn vị góp ý", "Nội dung góp ý", "Tiếp thu, giải trình", "Nội dung tiếp thu hoặc lý do giải trình"] as const;

/** Mỗi lần trình một dòng; lần trình đếm riêng cho từng cấp. */
export function progressRows(list: readonly Dossier[], special: readonly SpecialDay[]): string[][] {
  const rows = list.flatMap((d) =>
    d.buoc.length === 0
      ? [[d.ten, d.soKyHieu, "", "", "", "", "", "Chưa trình", ""]]
      : d.buoc.map((step, i) => [
          d.ten,
          d.soKyHieu,
          String(d.buoc.slice(0, i + 1).filter((other) => other.cap === step.cap).length),
          step.cap,
          vnDay(step.ngayTrinh),
          vnDay(step.ngayTra),
          step.ngayTra === "" ? "" : String(workingDaysBetween(step.ngayTrinh, step.ngayTra, special)),
          RESULT_LABELS[step.ketQua],
          step.lyDo,
        ]),
  );
  return [[...PROGRESS_HEADER], ...rows.map((row, i) => [String(i + 1), ...row])];
}

/** Chỗ còn thiếu ghi "[…]" để không bị bỏ sót khi trình. */
export function opinionRows(opinions: readonly Opinion[]): string[][] {
  const need = (text: string): string => (text === "" ? "[…]" : text);
  return [
    [...OPINION_HEADER],
    ...opinions.map((o, i) => [String(i + 1), need(o.coQuan), need(o.noiDung), o.xuLy === "" ? "[…]" : HANDLING_LABELS[o.xuLy], o.xuLy === "tiepThu" ? o.giaiTrinh : need(o.giaiTrinh)]),
  ];
}
