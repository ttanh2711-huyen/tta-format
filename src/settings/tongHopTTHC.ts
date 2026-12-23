import { fileStatus, waitingFor, type Channel, type TthcFile } from "./hoSoTTHC";
import { isIsoDay, vnDay } from "./ngay";
import type { SpecialDay } from "./ngayLamViec";

/**
 * Bảng tổng hợp theo Biểu số 07a/BTP/KSTT (Thông tư 09/2026/TT-BTP). Kỳ báo cáo theo Điều 9 của thông tư; mốc chốt số liệu theo
 * Điều 12 Nghị định 09/2019/NĐ-CP: từ ngày 15 tháng trước kỳ đến ngày 14 tháng cuối kỳ.
 */
export interface Period {
  id: string;
  ten: string;
  tu: string;
  den: string;
}

const pad = (n: number): string => String(n).padStart(2, "0");

/** Mười hai kỳ báo cáo trong năm: tám tháng, quý I, 6 tháng đầu năm, quý III, năm. */
export function periodsOf(year: number): Period[] {
  const firstMonth: Record<number, number> = { 3: 1, 6: 1, 9: 7, 12: 1 };
  const names: Record<number, string> = { 3: "Quý I", 6: "06 tháng đầu", 9: "Quý III", 12: "Năm" };
  return Array.from({ length: 12 }, (_, i) => {
    const month = i + 1;
    const first = firstMonth[month] ?? month;
    const tu = first === 1 ? `${year - 1}-12-15` : `${year}-${pad(first - 1)}-15`;
    return { id: `${year}-${pad(month)}`, ten: names[month] === "Năm" ? `Năm ${year}` : `${names[month] ?? `Tháng ${month}`} năm ${year}`, tu, den: `${year}-${pad(month)}-14` };
  });
}

/** Kỳ vừa chốt số gần nhất: kỳ đang phải báo cáo. */
export function lastClosed(today: string): Period {
  const year = Number(today.slice(0, 4));
  const closed = [...periodsOf(year - 1), ...periodsOf(year)].filter((p) => p.den < today);
  return closed[closed.length - 1];
}

/** Hồ sơ như đã biết ở cuối ngày `day`: bỏ những gì xảy ra sau ngày đó. */
export function asOf(file: TthcFile, day: string): TthcFile {
  const boSung = file.boSung.filter((s) => s.thongBao <= day).map((s) => (s.nhanDu > day ? { ...s, nhanDu: "" } : s));
  const later = file.ngayXong !== "" && file.ngayXong > day;
  return {
    ...file,
    boSung,
    ...(file.ngayGiaHan > day ? { ngayGiaHan: "", hanGiaHan: "" } : {}),
    ...(later ? { ketQua: "dangGiai" as const, ngayXong: "" } : {}),
  };
}

export interface FieldCount {
  linhVuc: string;
  nhan: Record<Channel, number>;
  kyTruoc: number;
  truocHan: number;
  dungHan: number;
  quaHan: number;
  trongHan: number;
  treHan: number;
  /** Đóng, dừng trong kỳ: Biểu 07a không có cột riêng. */
  khac: number;
  /** Nằm trong số "trong hạn". */
  choBoSung: number;
  henLai: number;
}

const zero = (linhVuc: string): FieldCount => ({ linhVuc, nhan: { toanTrinh: 0, motPhan: 0, buuChinh: 0, trucTiep: 0 }, kyTruoc: 0, truocHan: 0, dungHan: 0, quaHan: 0, trongHan: 0, treHan: 0, khac: 0, choBoSung: 0, henLai: 0 });

export const received = (c: FieldCount): number => c.nhan.toanTrinh + c.nhan.motPhan + c.nhan.buuChinh + c.nhan.trucTiep + c.kyTruoc;
export const solved = (c: FieldCount): number => c.truocHan + c.dungHan + c.quaHan;
export const pending = (c: FieldCount): number => c.trongHan + c.treHan;

export interface PeriodReport {
  tu: string;
  den: string;
  /** Ngày xét tình trạng: cuối kỳ, hoặc hôm nay nếu kỳ chưa hết. */
  chot: string;
  linhVuc: FieldCount[];
  tong: FieldCount;
}

export function periodReport(list: readonly TthcFile[], special: readonly SpecialDay[], tu: string, den: string, today: string): PeriodReport | undefined {
  if (!isIsoDay(tu) || !isIsoDay(den) || den < tu) return undefined;
  const chot = den < today ? den : today;
  const tong = zero("TỔNG CỘNG");
  const groups = new Map<string, FieldCount>();
  for (const raw of list) {
    const endedBefore = raw.ngayXong !== "" && raw.ngayXong < tu;
    if (raw.ngayNhan > den || endedBefore) continue;
    const file = asOf(raw, den);
    const key = file.linhVuc.toLowerCase();
    const group = groups.get(key) ?? zero(file.linhVuc);
    groups.set(key, group);
    const status = fileStatus(file, special, chot);
    for (const c of [group, tong]) {
      if (file.ngayNhan < tu) c.kyTruoc += 1;
      else c.nhan[file.hinhThuc] += 1;
      if (status === "ketThucKhac") c.khac += 1;
      else if (status === "choBoSung") c.trongHan += 1;
      else c[status] += 1;
      if (waitingFor(file) && file.ketQua === "dangGiai") c.choBoSung += 1;
      if (file.ngayGiaHan !== "") c.henLai += 1;
    }
  }
  return { tu, den, chot, linhVuc: [...groups.values()].sort((a, b) => a.linhVuc.localeCompare(b.linhVuc, "vi")), tong };
}

/** Tiêu đề một dòng, dùng cho Excel và khi đọc bằng trình đọc màn hình. */
export const SUMMARY_HEADER = [
  "STT",
  "Lĩnh vực giải quyết",
  "Tiếp nhận: tổng số",
  "Tiếp nhận trong kỳ: trực tuyến toàn trình",
  "Tiếp nhận trong kỳ: trực tuyến một phần",
  "Tiếp nhận trong kỳ: qua dịch vụ bưu chính",
  "Tiếp nhận trong kỳ: trực tiếp",
  "Tiếp nhận: từ kỳ trước",
  "Đã giải quyết: tổng số",
  "Đã giải quyết: trước hạn",
  "Đã giải quyết: đúng hạn",
  "Đã giải quyết: quá hạn",
  "Đang giải quyết: tổng số",
  "Đang giải quyết: trong hạn",
  "Đang giải quyết: quá hạn",
] as const;

/** Phần đầu bảng nhiều tầng đúng như Biểu 07a. */
export const SUMMARY_HEAD = [
  [{ text: "STT", rows: 3 }, { text: "Lĩnh vực giải quyết", rows: 3 }, { text: "Số lượng hồ sơ tiếp nhận", cols: 6 }, { text: "Số lượng hồ sơ đã giải quyết", cols: 4 }, { text: "Số lượng hồ sơ đang giải quyết", cols: 3 }],
  [{ text: "Tổng số", rows: 2 }, { text: "Trong kỳ", cols: 4 }, { text: "Từ kỳ trước", rows: 2 }, { text: "Tổng số", rows: 2 }, { text: "Trước hạn", rows: 2 }, { text: "Đúng hạn", rows: 2 }, { text: "Quá hạn", rows: 2 }, { text: "Tổng số", rows: 2 }, { text: "Trong hạn", rows: 2 }, { text: "Quá hạn", rows: 2 }],
  [{ text: "Trực tuyến toàn trình" }, { text: "Trực tuyến một phần" }, { text: "Qua dịch vụ bưu chính" }, { text: "Trực tiếp" }],
  ["(1)", "(2)", "(3)=(4)+(5) +(6)+(7) +(8)", "(4)", "(5)", "(6)", "(7)", "(8)", "(9)=(10) +(11) +(12)", "(10)", "(11)", "(12)", "(13)=(14) +(15)", "(14)", "(15)"].map((text) => ({ text })),
];

const numbers = (c: FieldCount): string[] => [received(c), c.nhan.toanTrinh, c.nhan.motPhan, c.nhan.buuChinh, c.nhan.trucTiep, c.kyTruoc, solved(c), c.truocHan, c.dungHan, c.quaHan, pending(c), c.trongHan, c.treHan].map(String);

export const summaryRows = (report: PeriodReport): string[][] => [[...SUMMARY_HEADER], ...report.linhVuc.map((c, i) => [String(i + 1), c.linhVuc, ...numbers(c)]), ["", "TỔNG CỘNG", ...numbers(report.tong)]];

/** Điều người lập cần biết khi chép số sang biểu; trống nếu không có. */
export function reportNotes(report: PeriodReport, today: string): string[] {
  const { tong } = report;
  const notes: string[] = [];
  if (tong.khac > 0) notes.push(`${tong.khac} hồ sơ đóng hoặc dừng trong kỳ không nằm trong cột "đã giải quyết" hay "đang giải quyết" vì Biểu 07a không có cột riêng, nên cột (3) lớn hơn tổng cột (9) và (13) là ${tong.khac}. Hãy hỏi đầu mối tổng hợp cách ghi.`);
  if (tong.choBoSung > 0) notes.push(`${tong.choBoSung} hồ sơ đang chờ bổ sung được tính vào cột "đang giải quyết, trong hạn".`);
  if (tong.henLai > 0) notes.push(`${tong.henLai} hồ sơ đã hẹn lại ngày trả, xét đúng hạn hay quá hạn theo ngày hẹn mới.`);
  if (report.den >= today) notes.push(`Kỳ này chưa hết, số liệu tính đến ngày ${vnDay(report.chot)}.`);
  return notes;
}
