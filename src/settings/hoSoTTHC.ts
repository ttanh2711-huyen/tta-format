import { cleanText, hasStrings, isRecord, newId, storedList } from "./danhSach";
import { daysBetween, isIsoDay, vnDay } from "./ngay";
import { isWorkingDay, shiftDay, workingDaysBetween, workingDeadline, type SpecialDay } from "./ngayLamViec";
import { SOON_DAYS } from "./soVanBanDen";

/**
 * Sổ theo dõi hồ sơ thủ tục hành chính (TTHC) để tự đối chiếu, không thay Hệ thống thông tin giải quyết TTHC.
 * Quy tắc tính hạn theo Điều 19 khoản 5, 6 Nghị định 118/2025/NĐ-CP (đã sửa đổi bởi Nghị định 367/2025/NĐ-CP, 309/2026/NĐ-CP).
 */
export interface Supplement {
  /** Ngày thông báo yêu cầu bổ sung. */
  thongBao: string;
  /** Ngày nhận đủ hồ sơ; trống khi còn chờ. */
  nhanDu: string;
}

export type Channel = "toanTrinh" | "motPhan" | "buuChinh" | "trucTiep";
export const CHANNEL_LABELS: Record<Channel, string> = {
  toanTrinh: "Trực tuyến toàn trình",
  motPhan: "Trực tuyến một phần",
  buuChinh: "Qua dịch vụ bưu chính",
  trucTiep: "Trực tiếp",
};

/** `dangGiai`: chưa xong; `traKetQua`: đã trả kết quả; `dong`: đóng vì không bổ sung; `dung`: dừng theo đề nghị của người nộp. */
export type Outcome = "dangGiai" | "traKetQua" | "dong" | "dung";
export const OUTCOME_LABELS: Record<Outcome, string> = {
  dangGiai: "Đang giải quyết",
  traKetQua: "Đã trả kết quả",
  dong: "Đóng hồ sơ (không bổ sung)",
  dung: "Dừng theo đề nghị của người nộp",
};

export type DayUnit = "lamViec" | "lich";
/** `lai`: tính lại từ đầu khi nhận đủ hồ sơ (quy định chung); `tiep`: trừ thời gian chờ bổ sung, chỉ khi pháp luật chuyên ngành quy định. */
export type ResumeMode = "lai" | "tiep";

export interface TthcFile {
  id: string;
  maHoSo: string;
  tenTTHC: string;
  linhVuc: string;
  nguoiNop: string;
  coQuan: string;
  hinhThuc: Channel;
  ngayNhan: string;
  /** Thời hạn giải quyết; 0 nếu chỉ theo ngày ghi trên giấy hẹn. */
  soNgay: number;
  donVi: DayUnit;
  cachTinh: ResumeMode;
  /** Ngày hẹn trả ghi trên giấy hẹn; có thì dùng thay ngày tự tính. */
  hanGiay: string;
  boSung: Supplement[];
  /** Hẹn lại: ngày gửi văn bản xin lỗi (có nghĩa là đã dùng lần hẹn lại duy nhất) và ngày hẹn mới. */
  ngayGiaHan: string;
  hanGiaHan: string;
  ketQua: Outcome;
  ngayXong: string;
  cachNhan: string;
  ghiChu: string;
}

const TEXT_KEYS = ["maHoSo", "tenTTHC", "linhVuc", "nguoiNop", "coQuan", "cachNhan", "ghiChu"] as const;
const day = (value: unknown): value is string => value === "" || (typeof value === "string" && isIsoDay(value));
const isSupplement = (v: unknown): v is Supplement => isRecord(v) && typeof v.thongBao === "string" && isIsoDay(v.thongBao) && day(v.nhanDu);
export const MAX_DAYS = 1000;

export const tthcFiles = storedList<TthcFile>(
  "nd30.tthc",
  (v): v is TthcFile =>
    isRecord(v) &&
    hasStrings(v, ["id", ...TEXT_KEYS]) &&
    v.tenTTHC !== "" &&
    typeof v.ngayNhan === "string" &&
    isIsoDay(v.ngayNhan) &&
    Number.isInteger(v.soNgay) &&
    (v.soNgay as number) >= 0 &&
    (v.soNgay as number) <= MAX_DAYS &&
    day(v.hanGiay) &&
    day(v.ngayGiaHan) &&
    day(v.hanGiaHan) &&
    day(v.ngayXong) &&
    (v.soNgay !== 0 || v.hanGiay !== "") &&
    (v.donVi === "lamViec" || v.donVi === "lich") &&
    (v.cachTinh === "lai" || v.cachTinh === "tiep") &&
    Object.keys(CHANNEL_LABELS).includes(v.hinhThuc as string) &&
    Object.keys(OUTCOME_LABELS).includes(v.ketQua as string) &&
    (v.ketQua === "dangGiai") === (v.ngayXong === "") &&
    Array.isArray(v.boSung) &&
    v.boSung.every(isSupplement),
);

export const newTthc = (today: string): TthcFile => ({
  id: newId(),
  maHoSo: "",
  tenTTHC: "",
  linhVuc: "",
  nguoiNop: "",
  coQuan: "",
  hinhThuc: "toanTrinh",
  ngayNhan: today,
  soNgay: 0,
  donVi: "lamViec",
  cachTinh: "lai",
  hanGiay: "",
  boSung: [],
  ngayGiaHan: "",
  hanGiaHan: "",
  ketQua: "dangGiai",
  ngayXong: "",
  cachNhan: "",
  ghiChu: "",
});

export function cleanTthc(file: TthcFile): TthcFile {
  const copy = { ...file };
  for (const key of TEXT_KEYS) copy[key] = cleanText(copy[key]);
  return copy;
}

/** Lấy lại lĩnh vực, thời hạn, cơ quan của hồ sơ gần nhất cùng thủ tục. */
export function sameProcedure(list: readonly TthcFile[], tenTTHC: string): Pick<TthcFile, "linhVuc" | "coQuan" | "soNgay" | "donVi" | "cachTinh"> | undefined {
  const name = cleanText(tenTTHC).toLowerCase();
  const found = [...list].reverse().find((f) => name !== "" && f.tenTTHC.toLowerCase() === name);
  return found && { linhVuc: found.linhVuc, coQuan: found.coQuan, soNgay: found.soNgay, donVi: found.donVi, cachTinh: found.cachTinh };
}

/* ---------------------------------------------------------------- Kiểm tra khi nhập */

const LONG_NUMBER = /(?<!\d)(?:\d[ .]?){11}\d(?!\d)/u;

export function validateTthc(file: TthcFile, others: readonly TthcFile[]): string[] {
  const errors: string[] = [];
  if (cleanText(file.tenTTHC) === "") errors.push("Hãy nhập tên thủ tục.");
  if (cleanText(file.linhVuc) === "") errors.push("Hãy nhập lĩnh vực, bảng tổng hợp chia theo lĩnh vực.");
  if (!isIsoDay(file.ngayNhan)) errors.push("Hãy chọn ngày nhận hồ sơ.");
  if (!Number.isInteger(file.soNgay) || file.soNgay < 0 || file.soNgay > MAX_DAYS) errors.push(`Thời hạn giải quyết là số ngày từ 1 đến ${MAX_DAYS}.`);
  else if (file.soNgay === 0 && file.hanGiay === "") errors.push("Hãy nhập số ngày giải quyết hoặc ngày hẹn trả trên giấy hẹn.");
  if (file.hanGiay !== "" && file.hanGiay < file.ngayNhan) errors.push("Ngày hẹn trả không được trước ngày nhận.");
  if (file.ketQua !== "dangGiai" && !isIsoDay(file.ngayXong)) errors.push("Đã kết thúc thì hãy chọn ngày trả, đóng hoặc dừng.");
  if (file.ngayXong !== "" && file.ngayXong < file.ngayNhan) errors.push("Ngày kết thúc không được trước ngày nhận.");
  if (file.ketQua === "traKetQua" && waitingFor(file)) errors.push("Hồ sơ đang chờ bổ sung; hãy ghi ngày nhận đủ trước khi ghi đã trả kết quả.");
  const code = cleanText(file.maHoSo).toLowerCase();
  if (code !== "" && others.some((f) => f.id !== file.id && f.maHoSo.toLowerCase() === code)) errors.push("Mã hồ sơ này đã có trong sổ.");
  if ([file.nguoiNop, file.ghiChu].some((text) => LONG_NUMBER.test(text))) errors.push("Có dãy 12 chữ số giống số căn cước. Sổ này không mã hoá, đừng ghi số giấy tờ của người dân.");
  return errors;
}

/** Lỗi của một lần yêu cầu bổ sung so với hồ sơ và lần trước đó. */
export function validateSupplement(file: TthcFile, at: number, entry: Supplement): string[] {
  const errors: string[] = [];
  const before = file.boSung[at - 1];
  const start = before?.nhanDu || file.ngayNhan;
  if (!isIsoDay(entry.thongBao)) errors.push("Hãy chọn ngày thông báo yêu cầu bổ sung.");
  else if (entry.thongBao < start) errors.push(`Ngày thông báo không được trước ngày nhận hồ sơ (${vnDay(start)}).`);
  if (entry.nhanDu !== "" && entry.nhanDu < entry.thongBao) errors.push("Ngày nhận đủ không được trước ngày thông báo.");
  return errors;
}

/** Lỗi khi hẹn lại ngày trả kết quả. */
export function validateExtension(file: TthcFile, ngay: string, hanMoi: string, special: readonly SpecialDay[]): string[] {
  if (!isIsoDay(ngay) || !isIsoDay(hanMoi)) return ["Hãy chọn ngày gửi văn bản xin lỗi và ngày hẹn mới."];
  const { han } = dueOf(file, special);
  return [
    ...(ngay < file.ngayNhan ? ["Ngày gửi văn bản không được trước ngày nhận hồ sơ."] : []),
    ...(hanMoi <= han ? [`Ngày hẹn mới phải sau hạn hiện tại (${vnDay(han)}).`] : []),
  ];
}

/** Ghi nhận đủ hồ sơ bổ sung: bỏ ngày hẹn cũ, hạn tính lại (hoặc theo giấy hẹn mới). Lần hẹn lại đã dùng vẫn được nhớ. */
export const supplementReceived = (file: TthcFile, nhanDu: string, hanGiay: string): TthcFile => ({ ...file, boSung: file.boSung.map((s, i) => (i === file.boSung.length - 1 ? { ...s, nhanDu } : s)), hanGiay, hanGiaHan: "" });

/* ---------------------------------------------------------------- Tính hạn */

export const waitingFor = (file: Pick<TthcFile, "boSung">): Supplement | undefined => {
  const last = file.boSung[file.boSung.length - 1];
  return last && last.nhanDu === "" ? last : undefined;
};

export interface DueInfo {
  /** Hạn trả kết quả; trống khi đang chờ bổ sung. */
  han: string;
  nguon: "hen" | "giay" | "tinh" | "cho";
  /** Năm trong khoảng tính chưa nhập ngày nghỉ lễ. */
  missingYears: number[];
  /** Hạn tính theo ngày lịch mà rơi vào ngày nghỉ. */
  roiNgayNghi: boolean;
}

function count(from: string, amount: number, unit: DayUnit, special: readonly SpecialDay[]): { han: string; missingYears: number[] } {
  if (unit === "lich") return { han: shiftDay(from, amount), missingYears: [] };
  const deadline = workingDeadline(from, amount, special);
  return deadline ? { han: deadline.han, missingYears: deadline.missingYears } : { han: from, missingYears: [] };
}

/** Hạn hiện tại của hồ sơ. Không tính ngày nhận; ngày thông báo bổ sung tính là đã dùng, ngày nhận đủ không tính. */
export function dueOf(file: TthcFile, special: readonly SpecialDay[]): DueInfo {
  const plain = { missingYears: [] as number[], roiNgayNghi: false };
  if (waitingFor(file)) return { han: "", nguon: "cho", ...plain };
  if (file.hanGiaHan !== "") return { han: file.hanGiaHan, nguon: "hen", ...plain };
  if (file.hanGiay !== "") return { han: file.hanGiay, nguon: "giay", ...plain };
  let start = file.ngayNhan;
  let left = file.soNgay;
  const missing = new Set<number>();
  let result = count(start, left, file.donVi, special);
  for (const entry of file.boSung) {
    if (file.cachTinh === "tiep") {
      // Thông báo sau khi đã hết hạn thì hạn cũ giữ nguyên, không được cộng thêm ngày.
      if (entry.thongBao > result.han) continue;
      left -= file.donVi === "lich" ? daysBetween(start, entry.thongBao) : workingDaysBetween(start, entry.thongBao, special);
      result.missingYears.forEach((year) => missing.add(year));
    }
    start = entry.nhanDu;
    result = left > 0 ? count(start, left, file.donVi, special) : { han: start, missingYears: [] };
  }
  result.missingYears.forEach((year) => missing.add(year));
  return { han: result.han, nguon: "tinh", missingYears: [...missing].sort(), roiNgayNghi: file.donVi === "lich" && !isWorkingDay(result.han, special) };
}

export type FileStatus = "truocHan" | "dungHan" | "quaHan" | "trongHan" | "treHan" | "choBoSung" | "ketThucKhac";

/** Tình trạng tính tới ngày `today`: ba loại đầu là hồ sơ đã trả kết quả. */
export function fileStatus(file: TthcFile, special: readonly SpecialDay[], today: string): FileStatus {
  if (file.ketQua === "dong" || file.ketQua === "dung") return "ketThucKhac";
  const { han, nguon } = dueOf(file, special);
  if (nguon === "cho") return "choBoSung";
  if (file.ketQua === "traKetQua") return file.ngayXong < han ? "truocHan" : file.ngayXong === han ? "dungHan" : "quaHan";
  return today > han ? "treHan" : "trongHan";
}

export function statusLine(file: TthcFile, special: readonly SpecialDay[], today: string): string {
  const { han } = dueOf(file, special);
  switch (fileStatus(file, special, today)) {
    case "truocHan":
      return `Đã trả ngày ${vnDay(file.ngayXong)}, trước hạn ${daysBetween(file.ngayXong, han)} ngày`;
    case "dungHan":
      return `Đã trả ngày ${vnDay(file.ngayXong)}, đúng hạn`;
    case "quaHan":
      return `Đã trả ngày ${vnDay(file.ngayXong)}, quá hạn ${daysBetween(han, file.ngayXong)} ngày`;
    case "ketThucKhac":
      return `${file.ketQua === "dong" ? "Đã đóng" : "Đã dừng"} ngày ${vnDay(file.ngayXong)}`;
    case "choBoSung":
      return `Chờ bổ sung từ ngày ${vnDay(waitingFor(file)?.thongBao ?? "")}, chưa tính hạn`;
    case "treHan":
      return `Quá hạn ${daysBetween(han, today)} ngày`;
    default: {
      const left = daysBetween(today, han);
      return left === 0 ? "Đến hạn hôm nay" : `Còn ${left} ngày`;
    }
  }
}

export const NOTICE_WORKING_DAYS = 3;
export const SUPPLEMENT_WAIT_DAYS = 15;

/** Việc cần lưu ý theo Điều 19 khoản 5, 6 Nghị định 118/2025/NĐ-CP. */
export function fileWarnings(file: TthcFile, special: readonly SpecialDay[], today: string): string[] {
  const out: string[] = [];
  const first = file.boSung[0];
  if (first && workingDaysBetween(file.ngayNhan, first.thongBao, special) > NOTICE_WORKING_DAYS)
    out.push(`Thông báo bổ sung sau ${workingDaysBetween(file.ngayNhan, first.thongBao, special)} ngày làm việc kể từ ngày nhận; quy định chung là không quá 03 ngày làm việc, trừ khi pháp luật chuyên ngành quy định khác.`);
  if (file.ketQua !== "dangGiai") return out;
  const waiting = waitingFor(file);
  if (waiting && daysBetween(waiting.thongBao, today) > SUPPLEMENT_WAIT_DAYS)
    out.push(`Đã ${daysBetween(waiting.thongBao, today)} ngày kể từ ngày thông báo mà chưa nhận đủ; quá 15 ngày hoặc thời hạn của pháp luật chuyên ngành thì đóng hồ sơ.`);
  if (waiting) return out;
  const { han, roiNgayNghi } = dueOf(file, special);
  const left = daysBetween(today, han);
  if (file.ngayGiaHan === "" && left >= 1 && left <= SOON_DAYS) out.push(`Nếu dự kiến quá hạn thì chậm nhất ngày ${vnDay(shiftDay(han, -1))} phải gửi văn bản xin lỗi và hẹn lại; chỉ được hẹn lại một lần.`);
  if (roiNgayNghi) out.push("Hạn tính theo ngày lịch rơi vào ngày nghỉ; hãy đối chiếu giấy hẹn.");
  return out;
}

/** Năm chưa nhập ngày nghỉ lễ mà hạn của hồ sơ đang giải quyết có tính tới. */
export const missingHolidayYears = (list: readonly TthcFile[], special: readonly SpecialDay[]): number[] =>
  [...new Set(list.filter((f) => f.ketQua === "dangGiai").reduce<number[]>((all, f) => all.concat(dueOf(f, special).missingYears), []))].sort();

/** Hạn để nhắc ở tab Nhanh: hạn trả, hoặc ngày thứ 15 khi chờ bổ sung. */
export function reminderOf(file: TthcFile, special: readonly SpecialDay[]): { thoiHan: string; xong: boolean; cho: boolean } {
  const waiting = waitingFor(file);
  return { thoiHan: waiting ? shiftDay(waiting.thongBao, SUPPLEMENT_WAIT_DAYS) : dueOf(file, special).han, xong: file.ketQua !== "dangGiai", cho: waiting !== undefined };
}

/** Hồ sơ chưa xong đứng trước theo hạn; hồ sơ đã xong theo ngày xong mới nhất. */
export function orderedFiles(list: readonly TthcFile[], special: readonly SpecialDay[]): TthcFile[] {
  const key = new Map(list.map((f) => [f.id, reminderOf(f, special).thoiHan]));
  return [...list].sort((a, b) => Number(a.ngayXong !== "") - Number(b.ngayXong !== "") || (a.ngayXong !== "" ? b.ngayXong.localeCompare(a.ngayXong) : (key.get(a.id) ?? "").localeCompare(key.get(b.id) ?? "")));
}

/* ---------------------------------------------------------------- Sổ theo Mẫu số 08, Thông tư 13/2026/TT-BTP */

export const BOOK_HEADER = ["STT", "Mã hồ sơ", "Tên TTHC", "Tên tổ chức, cá nhân", "Địa chỉ, số điện thoại", "Cơ quan chủ trì giải quyết", "Nhận hồ sơ", "Hẹn trả kết quả", "Trả kết quả", "Phương thức nhận kết quả", "Ký nhận"] as const;

/** Địa chỉ, số điện thoại và ô ký nhận để trống: add-in không giữ dữ liệu cá nhân đó. */
export function bookRows(list: readonly TthcFile[], special: readonly SpecialDay[]): string[][] {
  const rows = [...list].sort((a, b) => a.ngayNhan.localeCompare(b.ngayNhan) || a.maHoSo.localeCompare(b.maHoSo));
  return [
    [...BOOK_HEADER],
    ...rows.map((f, i) => {
      const { han } = dueOf(f, special);
      return [String(i + 1), f.maHoSo, f.tenTTHC, f.nguoiNop, "", f.coQuan, vnDay(f.ngayNhan), han !== "" ? vnDay(han) : f.ketQua === "dangGiai" ? "Chờ bổ sung" : "", f.ketQua === "traKetQua" ? vnDay(f.ngayXong) : f.ketQua === "dangGiai" ? "" : statusLine(f, special, f.ngayXong), f.cachNhan, ""];
    }),
  ];
}
