import { exportConfig } from "../settings/exportImport";
import { dossiers } from "../settings/hoSoTrinh";
import { tasks } from "../settings/nhiemVu";
import { isoDay, vnDay } from "../settings/ngay";
import { backupState, markBackup, SNOOZE_DAYS, snoozeBackup } from "../settings/saoLuu";
import { dueEntries, dueState, dueText } from "../settings/soVanBanDen";
import type { KeyValueStore } from "../settings/storage";
import type { StandardProfile } from "../standards/types";
import { button, create } from "./dom";

/**
 * Nhắc ở đầu tab Nhanh: văn bản đến, hồ sơ trình và nhiệm vụ quá hạn hoặc sắp đến hạn, và lâu chưa sao lưu các sổ. Chỉ hiện khi có; add-in
 * không chạy nền nên chỉ nhắc khi mở bảng.
 */
export function mountDueBanner(container: HTMLElement, deps: { currentStandard: () => StandardProfile; store: KeyValueStore; onOpen: (what: "register" | "dossiers" | "tasks") => void }): { refresh: () => void } {
  const box = create("section", { id: "due-banner", hidden: true });
  box.setAttribute("aria-label", "Việc cần giải quyết");
  const backup = create("section", { id: "backup-banner", className: "due", hidden: true });
  backup.setAttribute("aria-label", "Nhắc sao lưu");
  container.prepend(box, backup);

  function renderDue(today: string): void {
    const incoming = dueEntries(deps.store, deps.currentStandard(), today);
    const trinh = dossiers.list(deps.store).map((d) => ({ name: `Trình duyệt: ${d.ten}`, thoiHan: d.han, xong: d.xong }));
    const jobs = tasks.list(deps.store).map((t) => ({ name: `Nhiệm vụ: ${t.noiDung}`, thoiHan: t.han, xong: t.xong }));
    const den = (list: typeof incoming.overdue): typeof trinh => list.map((e) => ({ name: e.soKyHieu || e.trichYeu, thoiHan: e.thoiHan, xong: e.xong }));
    const byDue = (a: { thoiHan: string }, b: { thoiHan: string }): number => a.thoiHan.localeCompare(b.thoiHan);
    const split = (list: typeof trinh): { overdue: typeof trinh; soon: typeof trinh } => ({ overdue: list.filter((d) => dueState(d, today) === "overdue"), soon: list.filter((d) => dueState(d, today) === "soon") });
    const waiting = split(trinh);
    const todo = split(jobs);
    const overdue = [...den(incoming.overdue), ...waiting.overdue, ...todo.overdue].sort(byDue);
    const soon = [...den(incoming.soon), ...waiting.soon, ...todo.soon].sort(byDue);
    const all = [...overdue, ...soon];
    box.hidden = all.length === 0;
    if (all.length === 0) return;
    box.className = overdue.length > 0 ? "due overdue" : "due";
    const title = [overdue.length > 0 ? `${overdue.length} việc quá hạn` : "", soon.length > 0 ? `${soon.length}${overdue.length > 0 ? "" : " việc"} sắp đến hạn` : ""].filter(Boolean).join(", ");
    box.replaceChildren(
      create("strong", { textContent: title }),
      create("ul", {}, ...all.slice(0, 3).map((e) => create("li", { textContent: `${e.name}: ${dueText(e, today)}` }))),
      create(
        "div",
        { className: "rp-actions" },
        ...(incoming.overdue.length + incoming.soon.length > 0 ? [button("Xem sổ văn bản đến", () => deps.onOpen("register"), { id: "due-open" })] : []),
        ...(waiting.overdue.length + waiting.soon.length > 0 ? [button("Xem hồ sơ trình", () => deps.onOpen("dossiers"), { id: "due-open-dossiers" })] : []),
        ...(todo.overdue.length + todo.soon.length > 0 ? [button("Xem nhiệm vụ", () => deps.onOpen("tasks"), { id: "due-open-tasks" })] : []),
      ),
    );
  }

  function renderBackup(today: string): void {
    const state = backupState(deps.store, today);
    backup.hidden = !state.due;
    if (!state.due) return;
    const link = create("a", { id: "backup-download", href: "#", textContent: "Tải bản sao lưu", download: `tta-format-sao-luu-${today}.json` });
    link.addEventListener("click", () => {
      const url = URL.createObjectURL(new Blob([exportConfig(deps.store)], { type: "application/json" }));
      link.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      markBackup(deps.store, today);
      // Đổi giao diện sau khi trình duyệt đã nhận cú bấm tải.
      window.setTimeout(() => backup.replaceChildren(create("strong", { className: "ok", textContent: "Đã tạo bản sao lưu." }), create("p", { textContent: "Hãy kiểm tra tệp .json đã nằm trong thư mục tải về và chép sang nơi khác." })), 0);
    });
    backup.replaceChildren(
      create("strong", { textContent: state.last === "" ? "Các sổ chưa sao lưu lần nào" : `Đã ${state.days} ngày chưa sao lưu` }),
      create("p", { textContent: `Sổ văn bản, hồ sơ trình, nhiệm vụ và kho căn cứ chỉ nằm trên máy này${state.last === "" ? "" : `; lần gần nhất ${vnDay(state.last)}`}.` }),
      create(
        "div",
        { className: "rp-actions" },
        link,
        button(`Nhắc lại sau ${SNOOZE_DAYS} ngày`, () => {
          snoozeBackup(deps.store, today);
          refresh();
        }, { id: "backup-snooze" }),
      ),
    );
  }

  const refresh = (): void => {
    const today = isoDay(new Date());
    renderDue(today);
    renderBackup(today);
  };
  refresh();
  return { refresh };
}
