import type { StandardProfile } from "../standards/types";
import type { KeyValueStore } from "./storage";

/**
 * Sổ đăng ký văn bản đi (T27): mỗi lần tạo văn bản thành công, add-in ghi một dòng (số, ký hiệu, ngày tháng, tên loại,
 * trích yếu, nơi nhận, người ký) theo chuẩn. Các cột còn lại của mẫu sổ (người nhận bản lưu, số lượng bản, ngày chuyển, ký
 * nhận, ghi chú) người dùng ghi thêm khi phát hành. Dữ liệu chỉ nằm trên máy này; xuất ra Excel hoặc bảng Word để lưu, in.
 */

/** Các cột ghi thêm khi phát hành; sổ ghi từ bản trước không có các ô này. */
export interface EntryDetails {
  donViLuu?: string;
  soLuong?: string;
  ngayChuyen?: string;
  kyNhan?: string;
  ghiChu?: string;
}

export interface RegisterEntry extends EntryDetails {
  id: string;
  /** Năm của văn bản (theo ngày ghi trên văn bản, không có thì năm tạo). */
  year: number;
  /** Thời điểm ghi sổ (ISO). */
  createdAt: string;
  soKyHieu: string;
  noiNgay: string;
  loai: string;
  trichYeu: string;
  noiNhan: string;
  nguoiKy: string;
}

export type NewEntry = Omit<RegisterEntry, "id" | "createdAt">;

/** Giữ tối đa bấy nhiêu dòng mỗi chuẩn (bộ nhớ cục bộ của Word có hạn); quá thì bỏ dòng cũ nhất. */
export const MAX_ENTRIES = 3000;

/** Mười cột của mẫu sổ đăng ký văn bản đi (Nghị định 30/2020/NĐ-CP, Phụ lục IV, Mẫu I), đúng thứ tự và tên gọi. */
export const REGISTER_HEADER = [
  "Số, ký hiệu văn bản",
  "Ngày tháng văn bản",
  "Tên loại và trích yếu nội dung văn bản",
  "Người ký",
  "Nơi nhận văn bản",
  "Đơn vị, người nhận bản lưu",
  "Số lượng bản",
  "Ngày chuyển",
  "Ký nhận",
  "Ghi chú",
] as const;

const DETAIL_KEYS = ["donViLuu", "soLuong", "ngayChuyen", "kyNhan", "ghiChu"] as const satisfies ReadonlyArray<keyof EntryDetails>;

export const registerKey = (profile: StandardProfile): string => `nd30.dk.${profile.id}`;
const clean = (text: string): string => text.replace(/\s+/g, " ").trim();

function isEntry(item: unknown): item is RegisterEntry {
  if (typeof item !== "object" || item === null) return false;
  const e = item as Record<string, unknown>;
  return typeof e.id === "string" && typeof e.year === "number" && typeof e.createdAt === "string" && ["soKyHieu", "noiNgay", "loai", "trichYeu", "noiNhan", "nguoiKy"].every((k) => typeof e[k] === "string") && DETAIL_KEYS.every((k) => e[k] === undefined || typeof e[k] === "string");
}

/** Đọc các dòng hợp lệ từ một giá trị JSON bất kỳ (dùng cả khi nhập cấu hình). */
export function parseEntries(value: unknown): RegisterEntry[] {
  return Array.isArray(value) ? value.filter(isEntry) : [];
}

function readAll(store: KeyValueStore, profile: StandardProfile): RegisterEntry[] {
  try {
    return parseEntries(JSON.parse(store.get(registerKey(profile)) ?? "[]"));
  } catch {
    return [];
  }
}

function writeAll(store: KeyValueStore, profile: StandardProfile, entries: RegisterEntry[]): void {
  const ordered = [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  store.set(registerKey(profile), JSON.stringify(ordered.slice(Math.max(0, ordered.length - MAX_ENTRIES))));
}

export function addEntry(store: KeyValueStore, profile: StandardProfile, entry: NewEntry, now: Date = new Date()): RegisterEntry {
  const full: RegisterEntry = { ...entry, id: `${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 7)}`, createdAt: now.toISOString() };
  writeAll(store, profile, [...readAll(store, profile), full]);
  return full;
}

/** Ghi thêm các cột phát hành vào một dòng đã có. */
export function updateEntry(store: KeyValueStore, profile: StandardProfile, id: string, details: EntryDetails): void {
  const cleaned = Object.fromEntries(DETAIL_KEYS.filter((k) => details[k] !== undefined).map((k) => [k, clean(details[k] ?? "")]));
  writeAll(store, profile, readAll(store, profile).map((entry) => (entry.id === id ? { ...entry, ...cleaned } : entry)));
}

export function removeEntry(store: KeyValueStore, profile: StandardProfile, id: string): void {
  writeAll(store, profile, readAll(store, profile).filter((entry) => entry.id !== id));
}

/** Gộp các dòng nhập từ cấu hình: dòng trùng mã giữ bản đang có. Trả số dòng mới. */
export function mergeEntries(store: KeyValueStore, profile: StandardProfile, incoming: readonly RegisterEntry[]): number {
  const current = readAll(store, profile);
  const ids = new Set(current.map((e) => e.id));
  const added = incoming.filter((e) => !ids.has(e.id));
  writeAll(store, profile, [...current, ...added]);
  return added.length;
}

/** Các dòng của sổ (lọc theo năm nếu có), mới nhất trước. */
export function listEntries(store: KeyValueStore, profile: StandardProfile, year?: number): RegisterEntry[] {
  return readAll(store, profile)
    .filter((entry) => year === undefined || entry.year === year)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function registerYears(store: KeyValueStore, profile: StandardProfile): number[] {
  return [...new Set(readAll(store, profile).map((entry) => entry.year))].sort((a, b) => b - a);
}

/** Dòng sổ từ dữ liệu của văn bản vừa tạo. */
export function entryFromDocument(doc: { typeName: string; so: string; placeDate: string; subject: string; recipients: readonly string[]; signer: string; luu?: string }, now: Date = new Date()): NewEntry {
  const year = /năm\s+(\d{4})/.exec(doc.placeDate)?.[1];
  return {
    year: year ? Number(year) : now.getFullYear(),
    soKyHieu: clean(doc.so),
    noiNgay: clean(doc.placeDate),
    loai: clean(doc.typeName),
    trichYeu: clean(doc.subject),
    noiNhan: doc.recipients.map(clean).filter((line) => line !== "").join("; "),
    nguoiKy: clean(doc.signer),
    ...(doc.luu && clean(doc.luu) !== "" ? { donViLuu: clean(doc.luu) } : {}),
  };
}

/** "Cần Thơ, ngày 05 tháng 01 năm 2026" thành "05/01/2026"; ngày để trống thì trả rỗng. */
function shortDate(placeDate: string): string {
  const m = /ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/u.exec(placeDate);
  return m ? `${m[1].padStart(2, "0")}/${m[2].padStart(2, "0")}/${m[3]}` : "";
}

/** Bảng để xuất: dòng tiêu đề theo Phụ lục IV rồi các dòng theo thứ tự ghi sổ (cũ trước). */
export function registerRows(entries: readonly RegisterEntry[]): string[][] {
  const ordered = [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return [
    [...REGISTER_HEADER],
    ...ordered.map((e) => [
      e.soKyHieu.replace(/^Số\s*:?\s*/u, ""),
      shortDate(e.noiNgay),
      clean(`${e.loai} ${e.trichYeu}`),
      e.nguoiKy,
      e.noiNhan,
      ...DETAIL_KEYS.map((k) => e[k] ?? ""),
    ]),
  ];
}
