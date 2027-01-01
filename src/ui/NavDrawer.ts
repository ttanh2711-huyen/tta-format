import { iconElement } from "./Tabs";
import { button, create } from "./dom";

/**
 * Danh mục chức năng dạng cây, mở từ nút ở đầu thanh bên: lớp kính mờ phủ lên nội dung, thấy mọi tab và mục con một lần.
 * Tab đang mở xổ sẵn; bấm một mục thì đi tới đó và đóng lại. Esc hoặc bấm ra ngoài để đóng.
 */
export interface DrawerTab {
  id: string;
  label: string;
  icon?: readonly string[];
  sections: ReadonlyArray<{ id: string; label: string }>;
}

export interface NavDrawerDeps {
  tabs: readonly DrawerTab[];
  activeTab: () => string;
  /** Mục con đang mở (hoặc mở lần trước) của một tab. */
  activeSection: (tab: DrawerTab) => string;
  /** Tên chuẩn đang chọn, hiện ở đầu danh mục. */
  standardName: () => string;
  onPick: (tabId: string, sectionId: string) => void;
}

const OPEN_ICON = ["M4 5h16v14H4z", "M9 5v14", "m13 9 3 3-3 3"];
const CLOSE_ICON = ["M4 5h16v14H4z", "M9 5v14", "m16 9-3 3 3 3"];
const CHEVRON = ["m9 6 6 6-6 6"];

export function mountNavDrawer(container: HTMLElement, deps: NavDrawerDeps): void {
  const toggle = button("", () => open(), { id: "nav-open", title: "Mở danh mục chức năng" });
  toggle.setAttribute("aria-label", "Mở danh mục chức năng");
  toggle.setAttribute("aria-haspopup", "dialog");
  toggle.setAttribute("aria-expanded", "false");
  toggle.append(iconElement(OPEN_ICON, "nv-icon"));
  container.append(toggle);

  const standard = create("span", { className: "nv-standard" });
  const close = button("", () => shut(), { id: "nav-close", title: "Đóng danh mục" });
  close.setAttribute("aria-label", "Đóng danh mục");
  close.append(iconElement(CLOSE_ICON, "nv-icon"));
  const list = create("ul", { className: "nv-list" });
  const panel = create("div", { id: "nav-drawer" }, create("div", { className: "nv-head" }, create("div", {}, create("strong", { textContent: "Danh mục" }), standard), close), list);
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-label", "Danh mục chức năng");
  const scrim = create("div", { className: "nv-scrim" });
  scrim.addEventListener("click", () => shut());
  const root = create("div", { id: "nav-drawer-root", hidden: true }, scrim, panel);
  document.body.append(root);

  function pick(tabId: string, sectionId: string): void {
    shut();
    deps.onPick(tabId, sectionId);
  }

  function item(tab: DrawerTab): HTMLLIElement {
    const current = tab.id === deps.activeTab();
    const section = deps.activeSection(tab);
    const head = button("", () => undefined, { className: "nv-tab" });
    if (tab.icon) head.append(iconElement(tab.icon, "nv-icon"));
    head.append(create("span", { className: "nv-label", textContent: tab.label }));
    // Tab chỉ có một mục thì đi thẳng, không cần cây con.
    if (tab.sections.length < 2) {
      if (current) head.setAttribute("aria-current", "page");
      head.addEventListener("click", () => pick(tab.id, tab.sections[0].id));
      return create("li", {}, head);
    }
    const branch = create(
      "ul",
      { className: "nv-sub", id: `nv-sub-${tab.id}`, hidden: !current },
      ...tab.sections.map((entry) => {
        const leaf = button(entry.label, () => pick(tab.id, entry.id), { className: "nv-sec" });
        if (current && entry.id === section) leaf.setAttribute("aria-current", "page");
        return create("li", {}, leaf);
      }),
    );
    head.append(iconElement(CHEVRON, "nv-chevron"));
    head.setAttribute("aria-expanded", String(current));
    head.setAttribute("aria-controls", branch.id);
    head.addEventListener("click", () => {
      branch.hidden = !branch.hidden;
      head.setAttribute("aria-expanded", String(!branch.hidden));
    });
    return create("li", {}, head, branch);
  }

  function open(): void {
    standard.textContent = deps.standardName();
    list.replaceChildren(...deps.tabs.map(item));
    root.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    document.getElementById("app")?.setAttribute("inert", "");
    (list.querySelector<HTMLElement>('[aria-current="page"]') ?? close).focus();
  }

  function shut(): void {
    root.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    document.getElementById("app")?.removeAttribute("inert");
    toggle.focus();
  }

  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") shut();
  });
}
