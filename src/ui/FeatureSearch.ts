import { iconElement } from "./Tabs";
import { button, create } from "./dom";
import { searchFeatures, type Feature } from "./overviewData";

const ARROW = ["M5 12h14", "m13 6 6 6-6 6"];

/** Ô "Tìm chức năng" dính ở đáy tab Nhanh: gõ tên (có dấu hay không), chọn kết quả hoặc nhấn Enter để mở. */
export function mountFeatureSearch(container: HTMLElement, features: readonly Feature[]): void {
  const input = create("input", { type: "text", id: "fs-input", placeholder: "Tìm chức năng…", autocomplete: "off" });
  input.setAttribute("aria-label", "Tìm chức năng");
  const results = create("ul", { id: "fs-results" });
  const empty = create("p", { id: "fs-empty", className: "note" });
  empty.setAttribute("role", "status");
  let found: Feature[] = [];

  function open(feature: Feature): void {
    input.value = "";
    render();
    feature.run();
  }

  function render(): void {
    found = searchFeatures(features, input.value);
    results.replaceChildren(
      ...found.map((feature) => {
        const item = button("", () => open(feature), { className: "fs-result" });
        item.append(create("span", { textContent: feature.label }), create("span", { className: "fs-where", textContent: feature.where }));
        return create("li", {}, item);
      }),
    );
    empty.textContent = input.value.trim() !== "" && found.length === 0 ? "Không thấy chức năng này." : "";
  }

  const go = button("", () => (found.length > 0 ? open(found[0]) : input.focus()), { id: "fs-go" });
  go.setAttribute("aria-label", "Mở kết quả đầu tiên");
  go.append(iconElement(ARROW, "fs-icon"));
  input.addEventListener("input", render);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && found.length > 0) open(found[0]);
    else if (event.key === "Escape") {
      input.value = "";
      render();
    }
  });
  const box = create("div", { id: "feature-search" }, results, empty, create("div", { className: "fs-field" }, input, go));
  container.append(box);
}
