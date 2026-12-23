import type { StandardProfile } from "../standards/types";
import { isIsoDay } from "./ngay";
import type { KeyValueStore } from "./storage";

/**
 * Sổ số văn bản (T26): ghi nhớ số văn bản đã dùng theo chuẩn, kỳ đánh số và loại (chữ viết tắt tên loại) để gợi ý số tiếp
 * theo; công văn (không có chữ viết tắt) dùng một bộ đếm chung. Dữ liệu chỉ nằm trên máy này; muốn chuyển máy thì dùng xuất
 * cấu hình.
 *
 * Kỳ đánh số (`year` trong bộ đếm):
 * - Chính quyền: một năm, bắt đầu lại từ 1 mỗi năm.
 * - Đảng (Hướng dẫn 05, Phần II, Mục I.3.1.1.b): "Ghi liên tục từ số 01 cho mỗi tên loại văn bản trong một nhiệm kỳ cấp uỷ",
 *   sang năm mới không quay về 01. Kỳ là ngày bắt đầu nhiệm kỳ viết liền (20250615), hoặc `NO_TERM` khi chưa nhập ngày nào.
 *   Văn bản của đại hội dùng một dãy số chung cho mọi tên loại (I.3.1.1.a).
 */

export interface Counter {
  /** Kỳ đánh số: năm (Chính quyền) hoặc nhiệm kỳ (Đảng), xem chú thích đầu tệp. */
  year: number;
  typeKey: string;
  last: number;
}

const NO_TYPE = "-";
/** Bộ đếm chung của các loại bản sao: Phụ lục I, Phần II, Mục II.1.c, số bản sao "được đánh chung cho các loại bản sao". */
const COPY_KEY = "SAO";
const COPY_ABBRS = ["SY", "TRS", "SL"];
export const CONGRESS_KEY = "ĐH";
/** Kỳ của văn bản Đảng khi người dùng chưa nhập ngày bắt đầu nhiệm kỳ. */
export const NO_TERM = 0;

export function normalizeTypeKey(abbr: string | null | undefined): string {
  const clean = (abbr ?? "").replace(/\s+/g, "").toUpperCase();
  return clean === "" ? NO_TYPE : clean;
}

export const counterKey = (profile: StandardProfile, year: number, typeKey: string): string => `nd30.so.${profile.id}.${year}.${normalizeTypeKey(typeKey)}`;
const indexKey = (profile: StandardProfile): string => `nd30.so.index.${profile.id}`;

const isValidNumber = (n: number): boolean => Number.isInteger(n) && n >= 1;

/**
 * Loại dùng để đếm số: bản sao y, sao lục, trích sao của chuẩn Chính quyền dùng chung một bộ đếm; văn bản đại hội Đảng (ký hiệu
 * cơ quan "ĐH") dùng chung một bộ đếm cho mọi tên loại.
 */
export function numberingType(profile: StandardProfile, abbr: string | null, agencyAbbrs = ""): string | null {
  if (profile.headerKind === "dang" && normalizeTypeKey(agencyAbbrs) === CONGRESS_KEY) return CONGRESS_KEY;
  return profile.headerKind === "quocHieu" && COPY_ABBRS.includes(normalizeTypeKey(abbr)) ? COPY_KEY : abbr;
}

export function lastNumber(store: KeyValueStore, profile: StandardProfile, year: number, abbr: string | null): number {
  const read = (key: string): number => {
    const value = Number(store.get(counterKey(profile, year, key)));
    return isValidNumber(value) ? value : 0;
  };
  const key = normalizeTypeKey(abbr);
  // Bản trước đếm riêng từng loại bản sao: chưa có bộ đếm chung thì đi tiếp từ số lớn nhất.
  if (key === COPY_KEY && read(key) === 0) return Math.max(...COPY_ABBRS.map(read));
  return read(key);
}

/** Số gợi ý cho văn bản kế tiếp. */
export function nextNumber(store: KeyValueStore, profile: StandardProfile, year: number, abbr: string | null): number {
  return lastNumber(store, profile, year, abbr) + 1;
}

function readIndex(store: KeyValueStore, profile: StandardProfile): string[] {
  try {
    const parsed: unknown = JSON.parse(store.get(indexKey(profile)) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function write(store: KeyValueStore, profile: StandardProfile, year: number, typeKey: string, value: number): void {
  store.set(counterKey(profile, year, typeKey), String(value));
  const entry = `${year}|${normalizeTypeKey(typeKey)}`;
  const index = readIndex(store, profile);
  if (!index.includes(entry)) store.set(indexKey(profile), JSON.stringify([...index, entry]));
}

/** Ghi số vừa dùng: số tiếp theo chỉ tăng, không lùi khi gặp số nhỏ hơn (người dùng có thể tạo văn bản số cũ). */
export function recordNumber(store: KeyValueStore, profile: StandardProfile, year: number, abbr: string | null, used: number): void {
  if (!isValidNumber(used)) return;
  const typeKey = normalizeTypeKey(abbr);
  if (used > lastNumber(store, profile, year, typeKey)) write(store, profile, year, typeKey, used);
}

/** Sửa tay số cuối cùng đã dùng (kể cả giảm); false nếu số không hợp lệ. */
export function setLastNumber(store: KeyValueStore, profile: StandardProfile, year: number, abbr: string | null, last: number): boolean {
  if (!isValidNumber(last)) return false;
  write(store, profile, year, normalizeTypeKey(abbr), last);
  return true;
}

export function removeCounter(store: KeyValueStore, profile: StandardProfile, year: number, abbr: string | null): void {
  const typeKey = normalizeTypeKey(abbr);
  store.remove(counterKey(profile, year, typeKey));
  store.set(indexKey(profile), JSON.stringify(readIndex(store, profile).filter((entry) => entry !== `${year}|${typeKey}`)));
}

/** Các bộ đếm của chuẩn có số hợp lệ, năm mới nhất trước rồi theo tên loại. */
export function listCounters(store: KeyValueStore, profile: StandardProfile): Counter[] {
  const counters: Counter[] = [];
  for (const entry of readIndex(store, profile)) {
    const [yearText, typeKey] = entry.split("|");
    const year = Number(yearText);
    const last = lastNumber(store, profile, year, typeKey);
    if (Number.isInteger(year) && typeKey !== undefined && last > 0) counters.push({ year, typeKey, last });
  }
  return counters.sort((a, b) => b.year - a.year || a.typeKey.localeCompare(b.typeKey, "vi"));
}

/** Năm của văn bản: lấy từ ô năm nếu là số 4 chữ số, không thì năm hiện tại. */
export function yearOf(text: string, now: Date = new Date()): number {
  return /^\d{4}$/.test(text.trim()) ? Number(text.trim()) : now.getFullYear();
}

/* ------------------------------------------------------- Nhiệm kỳ cấp uỷ (văn bản Đảng) */

const termsKey = (profile: StandardProfile): string => `nd30.nhiemky.${profile.id}`;
export const usesTerms = (profile: StandardProfile): boolean => profile.headerKind === "dang";
const periodOfTerm = (start: string): number => Number(start.replace(/-/g, ""));

/** Ngày bắt đầu các nhiệm kỳ đã nhập (yyyy-mm-dd), cũ trước mới sau. */
export function listTerms(store: KeyValueStore, profile: StandardProfile): string[] {
  try {
    const parsed: unknown = JSON.parse(store.get(termsKey(profile)) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((d): d is string => typeof d === "string" && isIsoDay(d)).sort() : [];
  } catch {
    return [];
  }
}

/** Kỳ đánh số của văn bản ban hành ngày `day` (yyyy-mm-dd). */
export function periodOf(store: KeyValueStore, profile: StandardProfile, day: string): number {
  if (!usesTerms(profile)) return Number(day.slice(0, 4));
  const term = listTerms(store, profile).filter((start) => start <= day).pop();
  return term === undefined ? NO_TERM : periodOfTerm(term);
}

/** "năm 2026", "nhiệm kỳ từ 15/6/2025" để hiện trong giao diện. */
export function periodLabel(profile: StandardProfile, period: number): string {
  if (!usesTerms(profile)) return `năm ${period}`;
  if (period === NO_TERM) return "nhiệm kỳ hiện tại";
  return `nhiệm kỳ từ ${period % 100}/${Math.floor(period / 100) % 100}/${Math.floor(period / 10000)}`;
}

/** Chuyển mọi bộ đếm của một kỳ sang kỳ khác, giữ số lớn hơn. */
function movePeriod(store: KeyValueStore, profile: StandardProfile, from: number, to: number): void {
  for (const counter of listCounters(store, profile).filter((c) => c.year === from)) {
    recordNumber(store, profile, to, counter.typeKey, counter.last);
    removeCounter(store, profile, from, counter.typeKey);
  }
}

/**
 * Bản 1.0.30 trở về trước đếm số văn bản Đảng theo năm. Gộp các bộ đếm theo năm (2026…) vào kỳ của hôm nay, lấy số lớn nhất để
 * số kế tiếp không trùng số đã dùng. Chạy lúc mở add-in và sau khi nhập cấu hình; chạy lại không đổi gì.
 */
export function foldYearCounters(store: KeyValueStore, profile: StandardProfile, today: string): void {
  if (!usesTerms(profile)) return;
  const target = periodOf(store, profile, today);
  const years = new Set(listCounters(store, profile).map((c) => c.year).filter((y) => y >= 1900 && y <= 9999));
  for (const year of years) movePeriod(store, profile, year, target);
}

/**
 * Thêm một nhiệm kỳ. `carry`: các số đang ghi mà chưa gắn nhiệm kỳ nào thuộc nhiệm kỳ này. Trả về lời báo lỗi, hoặc chuỗi rỗng.
 */
export function addTerm(store: KeyValueStore, profile: StandardProfile, start: string, carry: boolean): string {
  if (!isIsoDay(start)) return "Hãy nhập ngày bắt đầu nhiệm kỳ.";
  const terms = listTerms(store, profile);
  if (terms.includes(start)) return "Nhiệm kỳ này đã có.";
  store.set(termsKey(profile), JSON.stringify([...terms, start].sort()));
  if (carry) movePeriod(store, profile, NO_TERM, periodOfTerm(start));
  return "";
}

/** Sửa ngày bắt đầu; các số của nhiệm kỳ đi theo ngày mới. */
export function changeTerm(store: KeyValueStore, profile: StandardProfile, from: string, to: string): string {
  if (from === to) return "";
  const terms = listTerms(store, profile);
  if (!terms.includes(from)) return "Không thấy nhiệm kỳ cần sửa.";
  const problem = addTerm(store, profile, to, false);
  if (problem !== "") return problem;
  movePeriod(store, profile, periodOfTerm(from), periodOfTerm(to));
  store.set(termsKey(profile), JSON.stringify(listTerms(store, profile).filter((d) => d !== from)));
  return "";
}

/** Bỏ một nhiệm kỳ nhập nhầm; các số của nó về nhiệm kỳ liền trước (hoặc phần chưa gắn nhiệm kỳ) để không mất số. */
export function removeTerm(store: KeyValueStore, profile: StandardProfile, start: string): void {
  const rest = listTerms(store, profile).filter((d) => d !== start);
  const previous = rest.filter((d) => d < start).pop();
  store.set(termsKey(profile), JSON.stringify(rest));
  movePeriod(store, profile, periodOfTerm(start), previous === undefined ? NO_TERM : periodOfTerm(previous));
}

/** Gộp các nhiệm kỳ từ tệp cấu hình; máy chưa có nhiệm kỳ nào thì số đang ghi chuyển vào nhiệm kỳ hiện tại. */
export function mergeTerms(store: KeyValueStore, profile: StandardProfile, starts: unknown, today: string): number {
  if (!usesTerms(profile) || !Array.isArray(starts)) return 0;
  const had = listTerms(store, profile).length > 0;
  let added = 0;
  for (const start of starts) if (typeof start === "string" && addTerm(store, profile, start, false) === "") added += 1;
  const current = periodOf(store, profile, today);
  if (!had && current !== NO_TERM) movePeriod(store, profile, NO_TERM, current);
  return added;
}
