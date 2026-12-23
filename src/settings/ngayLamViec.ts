import { hasStrings, isRecord, newId, storedList } from "./danhSach";
import { daysBetween, isIsoDay, isoDay } from "./ngay";
import type { KeyValueStore } from "./storage";

/**
 * Tính hạn theo ngày làm việc. Thứ bảy, chủ nhật là ngày nghỉ; ngày nghỉ lễ, nghỉ bù và ngày đi làm bù do người dùng nhập theo
 * thông báo hằng năm. Add-in không có sẵn danh sách ngày lễ.
 */
export interface SpecialDay {
  id: string;
  ngay: string;
  /** `nghi`: nghỉ lễ, nghỉ bù; `lamBu`: ngày cuối tuần phải đi làm. */
  loai: "nghi" | "lamBu";
  ghiChu: string;
}

export const specialDays = storedList<SpecialDay>(
  "nd30.ngaynghi",
  (v): v is SpecialDay => isRecord(v) && hasStrings(v, ["id", "ngay", "ghiChu"]) && isIsoDay(v.ngay as string) && (v.loai === "nghi" || v.loai === "lamBu"),
);

export const MAX_RANGE_DAYS = 31;
const MAX_WORKING_DAYS = 1000;

export function shiftDay(day: string, by: number): string {
  return isoDay(new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) + by));
}

export const listSpecialDays = (store: KeyValueStore): SpecialDay[] => specialDays.list(store).sort((a, b) => a.ngay.localeCompare(b.ngay));

/** Thêm một ngày hoặc cả khoảng ngày; ngày đã có thì thay. Trả về lỗi hoặc số ngày đã ghi. */
export function addSpecialDays(store: KeyValueStore, from: string, to: string, loai: SpecialDay["loai"], ghiChu: string): { error: string } | { added: number } {
  const last = to === "" ? from : to;
  if (!isIsoDay(from) || !isIsoDay(last)) return { error: "Hãy chọn ngày." };
  const span = daysBetween(from, last);
  if (span < 0) return { error: "Ngày cuối phải sau ngày đầu." };
  if (span >= MAX_RANGE_DAYS) return { error: `Mỗi lần nhập tối đa ${MAX_RANGE_DAYS} ngày.` };
  for (let i = 0; i <= span; i += 1) {
    const ngay = shiftDay(from, i);
    const old = specialDays.list(store).find((d) => d.ngay === ngay);
    specialDays.save(store, { id: old?.id ?? newId(), ngay, loai, ghiChu: ghiChu.replace(/\s+/g, " ").trim() });
  }
  return { added: span + 1 };
}

export function isWorkingDay(day: string, special: readonly SpecialDay[]): boolean {
  const own = special.find((d) => d.ngay === day);
  if (own) return own.loai === "lamBu";
  const weekday = new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))).getDay();
  return weekday !== 0 && weekday !== 6;
}

export interface Deadline {
  han: string;
  /** Ngày nghỉ lễ, nghỉ bù và ngày làm bù đã tính tới. */
  special: SpecialDay[];
  /** Năm có trong khoảng tính mà chưa nhập ngày nghỉ nào: hạn có thể sai. */
  missingYears: number[];
}

const yearsIn = (from: string, to: string): number[] => Array.from({ length: Number(to.slice(0, 4)) - Number(from.slice(0, 4)) + 1 }, (_, i) => Number(from.slice(0, 4)) + i);

function around(from: string, to: string, special: readonly SpecialDay[]): Pick<Deadline, "special" | "missingYears"> {
  return {
    special: special.filter((d) => d.ngay >= from && d.ngay <= to).sort((a, b) => a.ngay.localeCompare(b.ngay)),
    missingYears: yearsIn(from, to).filter((year) => !special.some((d) => d.loai === "nghi" && d.ngay.startsWith(`${year}-`))),
  };
}

/** Ngày làm việc thứ `count` kể từ `start`; mặc định không tính ngày bắt đầu. */
export function workingDeadline(start: string, count: number, special: readonly SpecialDay[], countStart = false): Deadline | undefined {
  if (!isIsoDay(start) || !Number.isInteger(count) || count < 1 || count > MAX_WORKING_DAYS) return undefined;
  let day = countStart ? start : shiftDay(start, 1);
  let left = count;
  for (;;) {
    if (isWorkingDay(day, special)) left -= 1;
    if (left === 0) return { han: day, ...around(start, day, special) };
    day = shiftDay(day, 1);
  }
}

/** Số ngày làm việc sau `from` cho tới hết `to`; 0 nếu `to` không sau `from`. */
export function workingDaysBetween(from: string, to: string, special: readonly SpecialDay[]): number {
  let count = 0;
  const span = Math.min(daysBetween(from, to), 3660);
  for (let i = 1; i <= span; i += 1) if (isWorkingDay(shiftDay(from, i), special)) count += 1;
  return count;
}

export const WEEKDAYS = ["chủ nhật", "thứ hai", "thứ ba", "thứ tư", "thứ năm", "thứ sáu", "thứ bảy"] as const;
export const weekdayOf = (day: string): string => WEEKDAYS[new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))).getDay()];
