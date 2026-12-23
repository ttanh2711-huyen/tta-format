import type { FormatValues } from "../settings/formatOptions";
import type { StandardProfile } from "../standards/types";

/**
 * Trang mẫu thu nhỏ ở tab "Nhanh": một tờ A4 vẽ đúng tỉ lệ lề và bố cục khối đầu của chuẩn đang chọn, cạnh các thông số
 * sẽ áp dụng. Nhìn vào là biết add-in sắp định dạng văn bản thế nào; bấm để đổi trong Tuỳ chọn.
 */
export interface PageSpec {
  marginsMm: { top: number; bottom: number; left: number; right: number };
  /** Các dòng thông số hiện cạnh trang, theo thứ tự. */
  facts: ReadonlyArray<{ label: string; value: string }>;
}

const vn = (n: number): string => String(n).replace(".", ",");

export function pageSpecOf(profile: StandardProfile, values: FormatValues): PageSpec {
  const num = (id: string, fallback: number): number => (typeof values[id] === "number" ? (values[id] as number) : fallback);
  const fixed = profile.pageDefaults.marginsMm;
  const marginsMm = { top: num("marginTop", fixed.top), bottom: num("marginBottom", fixed.bottom), left: num("marginLeft", fixed.left), right: num("marginRight", fixed.right) };
  const spacing = profile.styles.defaults.lineSpacing;
  const line = num("lineSpacing", spacing.kind === "multiple" ? spacing.lines : spacing.pt);
  return {
    marginsMm,
    facts: [
      { label: "Lề trên, dưới", value: `${vn(marginsMm.top)} và ${vn(marginsMm.bottom)} mm` },
      { label: "Lề trái, phải", value: `${vn(marginsMm.left)} và ${vn(marginsMm.right)} mm` },
      { label: "Cỡ chữ", value: `${vn(num("fontSize", profile.styles.defaults.fontSizePt))} pt` },
      { label: "Giãn dòng", value: spacing.kind === "multiple" ? `${vn(line)} dòng` : `${vn(line)} pt` },
    ],
  };
}

type Bar = readonly [x: number, y: number, width: number, className: string];

/**
 * Các vạch chữ của trang (mm trên khổ A4), nằm trong vùng chữ của chuẩn. Hai chuẩn có cùng số vạch, cùng thứ tự, để đổi chuẩn thì
 * từng vạch trượt sang chỗ mới thay vì vẽ lại cả trang.
 */
export function pageBars(headerKind: StandardProfile["headerKind"], m: PageSpec["marginsMm"]): Bar[] {
  const left = m.left;
  const width = 210 - m.left - m.right;
  const at = (share: number, y: number, length: number, className: string): Bar => [left + width * share - (width * length) / 2, y, width * length, className];
  const top = m.top;
  const header: Bar[] =
    headerKind === "quocHieu"
      ? // Cơ quan bên trái; quốc hiệu, tiêu ngữ bên phải.
        [at(0.2, top, 0.34, "ps-head"), at(0.2, top + 11, 0.26, "ps-head"), at(0.72, top, 0.54, "ps-head"), at(0.72, top + 11, 0.38, "ps-head")]
      : // Cơ quan và dấu sao bên trái; tiêu đề Đảng một dòng bên phải.
        [at(0.2, top, 0.34, "ps-head"), at(0.2, top + 11, 0.05, "ps-head"), at(0.72, top, 0.54, "ps-head"), at(0.72, top + 11, 0, "ps-head")];
  const body: Bar[] = Array.from({ length: 7 }, (_, i): Bar => {
    const first = i === 0 || i === 4;
    const last = i === 3 || i === 6;
    return [left + (first ? width * 0.08 : 0), top + 72 + i * 15, width * (first ? 0.92 : last ? 0.6 : 1), "ps-text"];
  });
  return [...header, at(0.5, top + 38, 0.3, "ps-title"), at(0.5, top + 50, 0.5, "ps-title"), ...body, at(0.76, 297 - m.bottom - 34, 0.32, "ps-title"), at(0.76, 297 - m.bottom - 8, 0.26, "ps-title")];
}

const NS = "http://www.w3.org/2000/svg";

function svg(tag: string, attributes: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

export function mountPageSpec(container: HTMLElement, deps: { currentStandard: () => StandardProfile; values: () => FormatValues; onEdit: () => void }): { refresh: () => void } {
  const button = document.createElement("button");
  button.type = "button";
  button.id = "page-spec";
  button.className = "page-spec";
  button.title = "Đổi lề, cỡ chữ, giãn dòng trong Tuỳ chọn";
  button.addEventListener("click", deps.onEdit);
  container.prepend(button);

  // Dựng khung một lần; đổi chuẩn hay thông số chỉ cập nhật thuộc tính để CSS chuyển động giữa hai trạng thái.
  const margin = svg("rect", { class: "ps-margin" });
  const bars = pageBars(deps.currentStandard().headerKind, pageSpecOf(deps.currentStandard(), deps.values()).marginsMm).map(([, , , className], index) => {
    const bar = svg("rect", { height: 5, rx: 2.5, class: className });
    bar.style.setProperty("--i", String(index));
    return bar;
  });
  const sheet = svg("svg", { viewBox: "0 0 210 297", class: "ps-sheet", "aria-hidden": "true" });
  sheet.append(svg("rect", { x: 1.5, y: 1.5, width: 207, height: 294, rx: 7, class: "ps-paper" }), margin, ...bars);

  const span = (className: string, text = ""): HTMLSpanElement => Object.assign(document.createElement("span"), { className, textContent: text });
  const title = span("ps-name");
  const rows = pageSpecOf(deps.currentStandard(), deps.values()).facts.map(({ label }) => {
    const row = span("ps-row");
    const value = span("ps-value");
    row.append(span("ps-label", label), " ", value);
    return { row, value };
  });
  const text = span("ps-body");
  text.append(title, ...rows.map(({ row }) => row));
  button.append(sheet, text);

  /** Đổi chữ; chữ cũ khác chữ mới thì chữ mới lăn vào, lần dựng đầu thì không. */
  function swap(node: HTMLElement, next: string): void {
    if (node.textContent === next) return;
    const changed = node.textContent !== "";
    node.replaceChildren(span(changed ? "ps-swap" : "", next));
  }

  function refresh(): void {
    const profile = deps.currentStandard();
    const { marginsMm: m, facts } = pageSpecOf(profile, deps.values());
    const place = (node: SVGElement, box: Record<string, number>): void => Object.entries(box).forEach(([name, value]) => node.setAttribute(name, String(value)));
    place(margin, { x: m.left, y: m.top - 6, width: 210 - m.left - m.right, height: 297 - m.top - m.bottom + 12 });
    pageBars(profile.headerKind, m).forEach(([x, y, width], index) => place(bars[index], { x, y, width }));
    swap(title, profile.tabLabel);
    facts.forEach(({ value }, index) => swap(rows[index].value, value));
  }

  refresh();
  // Lần mở đầu tiên: trang tự "viết" từng dòng một lượt.
  button.classList.add("intro");
  window.setTimeout(() => button.classList.remove("intro"), 1200);
  return { refresh };
}
