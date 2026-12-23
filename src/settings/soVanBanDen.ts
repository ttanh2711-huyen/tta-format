import type { StandardProfile } from "../standards/types";
import { daysBetween, isIsoDay, vnDay } from "./ngay";
import type { KeyValueStore } from "./storage";

/**
 * Sổ đăng ký văn bản đến và theo dõi giải quyết văn bản đến, do người dùng nhập. Cột theo Nghị định 30/2020/NĐ-CP, Phụ lục IV:
 * mẫu sổ đăng ký văn bản đến và mẫu sổ theo dõi giải quyết văn bản đến. Dữ liệu chỉ nằm trên máy này.
 */
export interface IncomingEntry {
  id: string;
  /** Ngày đến, ngày văn bản, ngày chuyển, thời hạn: yyyy-mm-dd hoặc trống. */
  ngayDen: string;
  soDen: string;
  tacGia: string;
  soKyHieu: string;
  ngayVanBan: string;
  trichYeu: string;
  donViNhan: string;
  ngayChuyen: string;
  kyNhan: string;
  ghiChu: string;
  thoiHan: string;
  tienDo: string;
  soTraLoi: string;
  /** Đã giải quyết xong: không nhắc hạn nữa. */
  xong: boolean;
}

export type IncomingInput = Omit<IncomingEntry, "id">;

export const DATE_FIELDS = ["ngayDen", "ngayVanBan", "ngayChuyen", "thoiHan"] as const satisfies ReadonlyArray<keyof IncomingEntry>;
const TEXT_FIELDS = ["soDen", "tacGia", "soKyHieu", "trichYeu", "donViNhan", "kyNhan", "ghiChu", "tienDo", "soTraLoi"] as const satisfies ReadonlyArray<keyof IncomingEntry>;

export const INCOMING_HEADER = ["Ngày đến", "Số đến", "Tác giả", "Số, ký hiệu văn bản", "Ngày tháng văn bản", "Tên loại và trích yếu nội dung văn bản", "Đơn vị hoặc người nhận", "Ngày chuyển", "Ký nhận", "Ghi chú"] as const;
export const TRACKING_HEADER = ["Số đến", "Tên loại, số, ký hiệu, ngày, tháng và tên cơ quan, tổ chức ban hành văn bản", "Đơn vị hoặc người nhận", "Thời hạn giải quyết", "Tiến độ giải quyết", "Số, ký hiệu văn bản trả lời", "Ghi chú"] as const;

const MAX_ENTRIES = 3000;
export const incomingKey = (profile: StandardProfile): string => `nd30.vbden.${profile.id}`;
const clean = (text: string): string => text.replace(/\s+/g, " ").trim();

export const emptyIncoming = (today: string): IncomingInput => ({ ngayDen: today, soDen: "", tacGia: "", soKyHieu: "", ngayVanBan: "", trichYeu: "", donViNhan: "", ngayChuyen: "", kyNhan: "", ghiChu: "", thoiHan: "", tienDo: "", soTraLoi: "", xong: false });

function isEntry(item: unknown): item is IncomingEntry {
  if (typeof item !== "object" || item === null) return false;
  const e = item as Record<string, unknown>;
  return typeof e.id === "string" && typeof e.xong === "boolean" && DATE_FIELDS.every((k) => typeof e[k] === "string" && (e[k] === "" || isIsoDay(e[k]))) && TEXT_FIELDS.every((k) => typeof e[k] === "string");
}

export const parseIncoming = (value: unknown): IncomingEntry[] => (Array.isArray(value) ? value.filter(isEntry) : []);

function readAll(store: KeyValueStore, profile: StandardProfile): IncomingEntry[] {
  try {
    return parseIncoming(JSON.parse(store.get(incomingKey(profile)) ?? "[]"));
  } catch {
    return [];
  }
}

/** Thứ tự sổ: theo ngày đến rồi số đến. */
const byBook = (a: IncomingEntry, b: IncomingEntry): number => a.ngayDen.localeCompare(b.ngayDen) || Number(a.soDen) - Number(b.soDen) || a.id.localeCompare(b.id);

function writeAll(store: KeyValueStore, profile: StandardProfile, entries: readonly IncomingEntry[]): void {
  const ordered = [...entries].sort(byBook);
  store.set(incomingKey(profile), JSON.stringify(ordered.slice(Math.max(0, ordered.length - MAX_ENTRIES))));
}

/** Lỗi nhập liệu; rỗng thì ghi được. */
export function validateIncoming(input: IncomingInput): string[] {
  const errors: string[] = [];
  if (!isIsoDay(input.ngayDen)) errors.push("Hãy chọn ngày đến.");
  if (clean(input.trichYeu) === "") errors.push("Hãy nhập tên loại và trích yếu.");
  if (input.soDen.trim() !== "" && !/^\d+$/.test(input.soDen.trim())) errors.push("Số đến phải là số.");
  if (input.thoiHan !== "" && isIsoDay(input.ngayDen) && isIsoDay(input.thoiHan) && input.thoiHan < input.ngayDen) errors.push("Thời hạn giải quyết không được trước ngày đến.");
  return errors;
}

/** Thêm mới (không có `id`) hoặc thay dòng có `id`. */
export function saveIncoming(store: KeyValueStore, profile: StandardProfile, input: IncomingInput, id?: string): IncomingEntry {
  const text = Object.fromEntries(TEXT_FIELDS.map((k) => [k, clean(input[k])])) as Pick<IncomingEntry, (typeof TEXT_FIELDS)[number]>;
  const dates = Object.fromEntries(DATE_FIELDS.map((k) => [k, isIsoDay(input[k]) ? input[k] : ""])) as Pick<IncomingEntry, (typeof DATE_FIELDS)[number]>;
  const entry: IncomingEntry = { id: id ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, ...text, ...dates, xong: input.xong };
  writeAll(store, profile, [...readAll(store, profile).filter((e) => e.id !== entry.id), entry]);
  return entry;
}

export function removeIncoming(store: KeyValueStore, profile: StandardProfile, id: string): void {
  writeAll(store, profile, readAll(store, profile).filter((e) => e.id !== id));
}

const yearOf = (entry: IncomingEntry): number => Number(entry.ngayDen.slice(0, 4));

/** Các dòng của sổ, mới nhất trước. */
export function listIncoming(store: KeyValueStore, profile: StandardProfile, year?: number): IncomingEntry[] {
  return readAll(store, profile)
    .filter((e) => year === undefined || yearOf(e) === year)
    .sort((a, b) => byBook(b, a));
}

export function incomingYears(store: KeyValueStore, profile: StandardProfile): number[] {
  return [...new Set(readAll(store, profile).map(yearOf))].filter((y) => y > 0).sort((a, b) => b - a);
}

/** Số đến kế tiếp trong năm. */
export function nextIncomingNumber(store: KeyValueStore, profile: StandardProfile, year: number): number {
  return Math.max(0, ...listIncoming(store, profile, year).map((e) => Number(e.soDen) || 0)) + 1;
}

export function mergeIncoming(store: KeyValueStore, profile: StandardProfile, incoming: readonly IncomingEntry[]): number {
  const current = readAll(store, profile);
  const ids = new Set(current.map((e) => e.id));
  const added = incoming.filter((e) => !ids.has(e.id));
  if (added.length > 0) writeAll(store, profile, [...current, ...added]);
  return added.length;
}

/* ---------------------------------------------------------------- Nhắc hạn */

/** Báo trước hạn bấy nhiêu ngày. */
export const SOON_DAYS = 3;
export type DueState = "none" | "overdue" | "soon" | "later";

export function dueState(entry: Pick<IncomingEntry, "thoiHan" | "xong">, today: string): DueState {
  if (entry.xong || !isIsoDay(entry.thoiHan)) return "none";
  const left = daysBetween(today, entry.thoiHan);
  return left < 0 ? "overdue" : left <= SOON_DAYS ? "soon" : "later";
}

export function dueText(entry: Pick<IncomingEntry, "thoiHan" | "xong">, today: string): string {
  if (entry.xong) return "đã giải quyết";
  if (!isIsoDay(entry.thoiHan)) return "";
  const left = daysBetween(today, entry.thoiHan);
  if (left < 0) return `quá hạn ${-left} ngày (hạn ${vnDay(entry.thoiHan)})`;
  return left === 0 ? `đến hạn hôm nay (${vnDay(entry.thoiHan)})` : `còn ${left} ngày (hạn ${vnDay(entry.thoiHan)})`;
}

/** Văn bản quá hạn và sắp đến hạn, hạn gần nhất trước. */
export function dueEntries(store: KeyValueStore, profile: StandardProfile, today: string): { overdue: IncomingEntry[]; soon: IncomingEntry[] } {
  const all = readAll(store, profile).sort((a, b) => a.thoiHan.localeCompare(b.thoiHan));
  return { overdue: all.filter((e) => dueState(e, today) === "overdue"), soon: all.filter((e) => dueState(e, today) === "soon") };
}

/* ---------------------------------------------------------------- Bảng để xuất */

const ordered = (entries: readonly IncomingEntry[]): IncomingEntry[] => [...entries].sort(byBook);

export function incomingRows(entries: readonly IncomingEntry[]): string[][] {
  return [[...INCOMING_HEADER], ...ordered(entries).map((e) => [vnDay(e.ngayDen), e.soDen, e.tacGia, e.soKyHieu, vnDay(e.ngayVanBan), e.trichYeu, e.donViNhan, vnDay(e.ngayChuyen), e.kyNhan, e.ghiChu])];
}

export function trackingRows(entries: readonly IncomingEntry[]): string[][] {
  return [
    [...TRACKING_HEADER],
    ...ordered(entries).map((e) => [
      e.soDen,
      [e.trichYeu, e.soKyHieu === "" ? "" : `số ${e.soKyHieu}`, vnDay(e.ngayVanBan) === "" ? "" : `ngày ${vnDay(e.ngayVanBan)}`, e.tacGia].filter((part) => part !== "").join(", "),
      e.donViNhan,
      vnDay(e.thoiHan),
      e.tienDo === "" && e.xong ? "Đã giải quyết" : e.tienDo,
      e.soTraLoi,
      e.ghiChu,
    ]),
  ];
}
