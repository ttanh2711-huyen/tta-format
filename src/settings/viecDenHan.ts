import type { StandardProfile } from "../standards/types";
import { dossiers } from "./hoSoTrinh";
import { reminderOf, tthcFiles } from "./hoSoTTHC";
import { listSpecialDays } from "./ngayLamViec";
import { tasks } from "./nhiemVu";
import { dueState, listIncoming, SOON_DAYS } from "./soVanBanDen";
import type { KeyValueStore } from "./storage";
import { isoDocs, isoReview } from "./taiLieuIso";

/** Mục trong tab Theo dõi mà một việc đến hạn mở tới. */
export type DueTarget = "register" | "dossiers" | "tasks" | "tthc" | "iso";

export interface DueItem {
  name: string;
  thoiHan: string;
  xong: boolean;
}

/** Rà soát tài liệu ISO cần thời gian chuẩn bị nên báo trước nửa tháng. */
export const ISO_SOON_DAYS = 15;

/** Việc quá hạn và sắp đến hạn của mọi sổ, hạn gần nhất trước, kèm các mục cần mở để xem. */
export function dueItems(store: KeyValueStore, profile: StandardProfile, today: string): { overdue: DueItem[]; soon: DueItem[]; targets: Array<{ target: DueTarget; label: string }> } {
  const special = listSpecialDays(store);
  const sources: Array<{ target: DueTarget; label: string; list: DueItem[] }> = [
    { target: "register", label: "Xem sổ văn bản đến", list: listIncoming(store, profile).map((e) => ({ name: e.soKyHieu || e.trichYeu, thoiHan: e.thoiHan, xong: e.xong })) },
    { target: "dossiers", label: "Xem hồ sơ trình", list: dossiers.list(store).map((d) => ({ name: `Trình duyệt: ${d.ten}`, thoiHan: d.han, xong: d.xong })) },
    { target: "tasks", label: "Xem nhiệm vụ", list: tasks.list(store).map((t) => ({ name: `Nhiệm vụ: ${t.noiDung}`, thoiHan: t.han, xong: t.xong })) },
    {
      target: "tthc",
      label: "Xem hồ sơ TTHC",
      list: tthcFiles.list(store).map((f) => {
        const { thoiHan, xong, cho } = reminderOf(f, special);
        return { name: `${cho ? "Chờ bổ sung" : "TTHC"}: ${f.maHoSo || f.tenTTHC}`, thoiHan, xong };
      }),
    },
    { target: "iso", label: "Xem tài liệu ISO", list: isoDocs.list(store).map((d) => ({ name: `Rà soát tài liệu ${d.maHieu}`, ...isoReview(d) })) },
  ];
  const pick = (state: "overdue" | "soon"): DueItem[][] => sources.map((s) => s.list.filter((e) => dueState(e, today, s.target === "iso" ? ISO_SOON_DAYS : SOON_DAYS) === state));
  const byDue = (a: DueItem, b: DueItem): number => a.thoiHan.localeCompare(b.thoiHan);
  const late = pick("overdue");
  const near = pick("soon");
  return {
    overdue: late.reduce((all, list) => all.concat(list), []).sort(byDue),
    soon: near.reduce((all, list) => all.concat(list), []).sort(byDue),
    targets: sources.filter((_, i) => late[i].length + near[i].length > 0).map(({ target, label }) => ({ target, label })),
  };
}
