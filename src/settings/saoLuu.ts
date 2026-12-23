import { STANDARDS } from "../standards";
import { meetings } from "./cuocHop";
import { dossiers } from "./hoSoTrinh";
import { tthcFiles } from "./hoSoTTHC";
import { isoDocs } from "./taiLieuIso";
import { daysBetween, isIsoDay } from "./ngay";
import { tasks } from "./nhiemVu";
import { shiftDay } from "./ngayLamViec";
import { listEntries } from "./soDangKy";
import { listIncoming } from "./soVanBanDen";
import { listBases } from "./canCu";
import type { KeyValueStore } from "./storage";
import { rounds } from "../tongHop/tongHop";

/** Nhắc sao lưu: các sổ chỉ nằm trong Word trên một máy, mất máy hoặc xoá dữ liệu duyệt web là mất sổ. */
const LAST = "nd30.saoluu";
const SNOOZE = "nd30.saoluu.nhac";
export const BACKUP_EVERY_DAYS = 14;
export const SNOOZE_DAYS = 3;

const readDay = (store: KeyValueStore, key: string): string => {
  const value = store.get(key) ?? "";
  return isIsoDay(value) ? value : "";
};

export const markBackup = (store: KeyValueStore, today: string): void => store.set(LAST, today);
export const snoozeBackup = (store: KeyValueStore, today: string): void => store.set(SNOOZE, shiftDay(today, SNOOZE_DAYS));

/** Số dòng trong các sổ mà mất thì không dựng lại được. */
export const bookEntries = (store: KeyValueStore): number =>
  STANDARDS.reduce((sum, standard) => sum + listEntries(store, standard).length + listIncoming(store, standard).length, 0) +
  listBases(store).length +
  [dossiers, rounds, meetings, tasks, tthcFiles, isoDocs].reduce((sum, list) => sum + list.list(store).length, 0);

export interface BackupState {
  due: boolean;
  /** Ngày sao lưu gần nhất; trống nếu chưa lần nào. */
  last: string;
  days: number;
}

export function backupState(store: KeyValueStore, today: string): BackupState {
  const last = readDay(store, LAST);
  const days = last === "" ? 0 : daysBetween(last, today);
  const wait = readDay(store, SNOOZE);
  return { last, days, due: bookEntries(store) > 0 && (last === "" || days >= BACKUP_EVERY_DAYS) && (wait === "" || today >= wait) };
}
