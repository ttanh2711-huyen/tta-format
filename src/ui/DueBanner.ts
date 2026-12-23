import { isoDay } from "../settings/ngay";
import { dueEntries, dueText } from "../settings/soVanBanDen";
import type { KeyValueStore } from "../settings/storage";
import type { StandardProfile } from "../standards/types";
import { button, create } from "./dom";

/** Nhắc văn bản đến quá hạn hoặc sắp đến hạn ở đầu tab Nhanh; chỉ hiện khi có. Add-in không chạy nền nên chỉ nhắc khi mở bảng. */
export function mountDueBanner(container: HTMLElement, deps: { currentStandard: () => StandardProfile; store: KeyValueStore; onOpen: () => void }): { refresh: () => void } {
  const box = create("section", { id: "due-banner", hidden: true });
  box.setAttribute("aria-label", "Văn bản đến cần giải quyết");
  container.prepend(box);
  const refresh = (): void => {
    const today = isoDay(new Date());
    const { overdue, soon } = dueEntries(deps.store, deps.currentStandard(), today);
    const all = [...overdue, ...soon];
    box.hidden = all.length === 0;
    if (all.length === 0) return;
    box.className = overdue.length > 0 ? "due overdue" : "due";
    const title = [overdue.length > 0 ? `${overdue.length} văn bản đến quá hạn` : "", soon.length > 0 ? `${soon.length} sắp đến hạn` : ""].filter(Boolean).join(", ");
    box.replaceChildren(
      create("strong", { textContent: title }),
      create("ul", {}, ...all.slice(0, 3).map((e) => create("li", { textContent: `${e.soKyHieu || e.trichYeu}: ${dueText(e, today)}` }))),
      button("Xem sổ văn bản đến", deps.onOpen, { id: "due-open" }),
    );
  };
  refresh();
  return { refresh };
}
