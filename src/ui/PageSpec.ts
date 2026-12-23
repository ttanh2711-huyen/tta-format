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

/** Các vạch chữ của trang (mm trên khổ A4), nằm trong vùng chữ của chuẩn. */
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
        [at(0.2, top, 0.34, "ps-head"), at(0.2, top + 11, 0.05, "ps-head"), at(0.72, top, 0.54, "ps-head")];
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

  function refresh(): void {
    const profile = deps.currentStandard();
    const spec = pageSpecOf(profile, deps.values());
    const m = spec.marginsMm;
    const sheet = svg("svg", { viewBox: "0 0 210 297", class: "ps-sheet", "aria-hidden": "true" });
    sheet.append(
      svg("rect", { x: 1.5, y: 1.5, width: 207, height: 294, rx: 7, class: "ps-paper" }),
      svg("rect", { x: m.left, y: m.top - 6, width: 210 - m.left - m.right, height: 297 - m.top - m.bottom + 12, class: "ps-margin" }),
      ...pageBars(profile.headerKind, m).map(([x, y, width, className]) => svg("rect", { x, y, width, height: 5, rx: 2.5, class: className })),
    );
    const text = document.createElement("span");
    text.className = "ps-body";
    const title = Object.assign(document.createElement("span"), { className: "ps-name", textContent: profile.tabLabel });
    const facts = spec.facts.map(({ label, value }) => {
      const row = Object.assign(document.createElement("span"), { className: "ps-row" });
      row.append(Object.assign(document.createElement("span"), { className: "ps-label", textContent: label }), " ", Object.assign(document.createElement("span"), { className: "ps-value", textContent: value }));
      return row;
    });
    text.append(title, ...facts);
    button.replaceChildren(sheet, text);
  }

  refresh();
  return { refresh };
}
