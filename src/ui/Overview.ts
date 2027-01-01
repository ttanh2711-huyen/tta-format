import type { Compliance } from "../checker/compliance";
import type { Issue } from "../checker/types";
import { dossiers } from "../settings/hoSoTrinh";
import { isoDay, vnDay } from "../settings/ngay";
import { listIncoming } from "../settings/soVanBanDen";
import type { KeyValueStore } from "../settings/storage";
import type { StandardProfile } from "../standards/types";
import { button, create } from "./dom";
import { categoryBars, curvePath, dossierColumns, gaugeStats, weeklyCounts } from "./overviewData";

/** Tình trạng lần "Kiểm tra" gần nhất, do bảng Kiểm lỗi báo sang. */
export type CheckState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "error"; message: string }
  | { kind: "done"; compliance: Compliance; issues: readonly Issue[]; standardName: string; at: Date };

export interface OverviewDeps {
  currentStandard: () => StandardProfile;
  store: KeyValueStore;
  onCheck: () => void;
  onQuickFix: () => void;
  onShowIssues: () => void;
  onDossiers: () => void;
  onRegister: () => void;
}

const NS = "http://www.w3.org/2000/svg";
const TICKS = 42;

function svg(tag: string, attributes: Record<string, string | number>, ...children: Node[]): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
}

const card = (id: string, label: string): HTMLElement => {
  const section = create("section", { id, className: "ov-card", hidden: true });
  section.setAttribute("aria-label", label);
  return section;
};

const reducedMotion = (): boolean => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Màn Tổng quan ở đầu tab Nhanh: vòng đo thể thức của văn bản đang mở, chỗ cần sửa theo khu vực, hồ sơ đang trình, văn bản đến
 * theo tuần. Chỉ dùng dữ liệu add-in đã có; ô chưa có dữ liệu thì ẩn.
 */
export function mountOverview(container: HTMLElement, deps: OverviewDeps): { setCheck: (state: CheckState) => void; refresh: () => void } {
  let state: CheckState = { kind: "idle" };
  let includeWarnings = false;
  let frame = 0;
  let shown = 0;

  // ----- Vòng đo: dựng một lần, chỉ đổi số và số vạch sáng. -----
  const ticks = Array.from({ length: TICKS }, (_, i) => svg("line", { x1: 110, y1: 12, x2: 110, y2: 32, class: "ov-tick", transform: `rotate(${-135 + (i * 270) / (TICKS - 1)} 110 110)` }));
  const dial = svg("svg", { viewBox: "0 0 220 190", class: "ov-dial", "aria-hidden": "true" }, ...ticks);
  const value = create("span", { className: "ov-value" });
  const outOf = create("span", { className: "ov-total" });
  const unit = create("span", { className: "ov-unit" });
  const hub = create("div", { className: "ov-hub" }, create("div", {}, value, outOf), unit);
  hub.setAttribute("aria-hidden", "true");
  // Lõi vòng đo: đang kiểm thì xoay, đạt hết và không còn lỗi thì hiện dấu tích.
  const spinner = create("span", { className: "ov-spin" });
  const tickMark = svg("svg", { viewBox: "0 0 24 24", class: "ov-ok" }, svg("path", { d: "M5 12.5 10 17.5 19 7", pathLength: 1 }));
  hub.prepend(spinner, tickMark);
  const gauge = create("div", { className: "ov-gauge" });
  gauge.append(dial, hub);
  gauge.setAttribute("role", "img");

  const note = create("p", { id: "ov-note", className: "ov-note" });
  note.setAttribute("role", "status");
  const check = button("Kiểm tra", deps.onCheck, { id: "ov-check" });
  const quick = button("Sửa nhanh", deps.onQuickFix, { id: "ov-quick", className: "btn-primary", title: "Chỉnh toàn bộ rồi sửa tất cả lỗi sửa được, một lần bấm; hoàn tác được." });
  const more = button("Xem chi tiết", deps.onShowIssues, { id: "ov-more", className: "ov-link", hidden: true });
  const main = card("ov-format", "Thể thức văn bản đang mở");
  main.hidden = false;
  main.append(create("h2", { className: "ov-title", textContent: "Thể thức văn bản đang mở" }), create("div", { className: "ov-stage" }, gauge), note, create("div", { className: "ov-actions" }, check, quick), more);

  const areas = card("ov-areas", "Chỗ cần sửa theo khu vực");
  const hosoCard = card("ov-dossiers", "Hồ sơ đang trình");
  const weekCard = card("ov-incoming", "Văn bản đến theo tuần");
  const root = create("div", { id: "overview" }, main, areas, hosoCard, weekCard);
  container.append(root);

  function paintGauge(passed: number, total: number): void {
    const lit = total === 0 ? 0 : Math.round((TICKS * passed) / total);
    ticks.forEach((tick, i) => tick.classList.toggle("on", i < lit));
    value.textContent = total === 0 ? "–" : String(passed);
    outOf.textContent = total === 0 ? "" : `/${total}`;
  }

  /** Số chạy từ giá trị đang hiện tới giá trị mới; tắt khi người dùng chọn giảm chuyển động. */
  function countTo(passed: number, total: number): void {
    cancelAnimationFrame(frame);
    const from = Math.min(shown, total);
    shown = passed;
    if (total === 0 || reducedMotion() || from === passed) return paintGauge(passed, total);
    const start = performance.now();
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / 700);
      paintGauge(Math.round(from + (passed - from) * (1 - (1 - t) ** 3)), total);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function renderCheck(): void {
    const done = state.kind === "done" ? state : undefined;
    const stats = done ? gaugeStats(done.compliance) : undefined;
    check.disabled = quick.disabled = state.kind === "checking";
    check.textContent = done ? "Kiểm tra lại" : "Kiểm tra";
    more.hidden = !done;
    main.dataset.state = state.kind;
    const clean = Boolean(done && stats && stats.total > 0 && stats.pending === "" && done.issues.every((issue) => issue.severity !== "error"));
    main.dataset.clean = String(clean);
    unit.textContent = stats && stats.total > 0 ? "mục đạt" : "chưa có số";
    gauge.setAttribute("aria-label", stats && stats.total > 0 ? `${stats.passed} trên ${stats.total} thành phần thể thức đạt` : "Chưa có kết quả kiểm tra thể thức");
    countTo(stats?.passed ?? 0, stats?.total ?? 0);
    if (state.kind === "checking") note.textContent = "Đang đọc tài liệu…";
    else if (state.kind === "error") note.textContent = `Không kiểm tra được: ${state.message}`;
    else if (!done || !stats) note.textContent = "Chưa kiểm tra. Bấm \"Kiểm tra\" để đọc văn bản đang mở.";
    else {
      const errors = done.issues.filter((issue) => issue.severity === "error").length;
      const time = done.at.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
      note.replaceChildren(
        create("strong", { textContent: stats.pending === "" ? "Các mục đã xét đều đạt" : `Còn ${stats.pending}` }),
        create("span", { textContent: `${errors} lỗi, ${done.issues.length - errors} cảnh báo. ${stats.unchecked} mục add-in chưa kiểm được. Chuẩn ${done.standardName}, lúc ${time}.` }),
      );
    }
    renderAreas();
  }

  function renderAreas(): void {
    const issues = state.kind === "done" ? state.issues : [];
    areas.hidden = issues.length === 0;
    if (areas.hidden) return;
    const bars = categoryBars(issues, includeWarnings);
    const most = Math.max(1, ...bars.map((bar) => bar.count));
    const toggle = create("input", { type: "checkbox", id: "ov-warnings", checked: includeWarnings, className: "ov-switch" });
    toggle.setAttribute("role", "switch");
    toggle.addEventListener("change", () => {
      includeWarnings = toggle.checked;
      renderAreas();
      document.getElementById("ov-warnings")?.focus();
    });
    const rows = bars.map((bar, at) => {
      const fill = create("span", { className: "ov-fill" });
      fill.style.width = `${Math.round((bar.count / most) * 100)}%`;
      const track = create("span", { className: "ov-track" }, fill);
      track.setAttribute("aria-hidden", "true");
      return create("li", { className: at === 0 ? "top" : "" }, create("span", { className: "ov-name", textContent: bar.label }), track, create("span", { className: "ov-count", textContent: String(bar.count) }));
    });
    areas.replaceChildren(
      create("div", { className: "ov-head" }, create("h2", { className: "ov-title", textContent: "Cần sửa ở đâu" }), create("label", { className: "ov-switch-label" }, "Cả cảnh báo", toggle)),
      rows.length > 0 ? create("ul", { className: "ov-bars" }, ...rows) : create("p", { className: "note", textContent: "Không còn lỗi; bật \"Cả cảnh báo\" để xem cảnh báo." }),
    );
  }

  function renderDossiers(): void {
    const { columns, others, open } = dossierColumns(dossiers.list(deps.store));
    hosoCard.hidden = open === 0;
    if (hosoCard.hidden) return;
    const most = Math.max(1, ...columns.map((column) => column.count));
    const items = columns.map((column) => {
      const fill = create("span", { className: "ov-capsule-fill" });
      fill.style.height = column.count === 0 ? "0" : `${Math.max(30, Math.round((column.count / most) * 100))}%`;
      const capsule = create("span", { className: "ov-capsule" }, fill);
      capsule.setAttribute("aria-hidden", "true");
      return create("li", { className: column.label === "Trả lại" ? "returned" : "" }, create("span", { className: "ov-count", textContent: String(column.count) }), capsule, create("span", { className: "ov-name", textContent: column.label }));
    });
    hosoCard.replaceChildren(
      create("h2", { className: "ov-title", textContent: "Hồ sơ đang trình" }),
      create("ul", { className: "ov-columns" }, ...items),
      ...(others > 0 ? [create("p", { className: "note", textContent: `${others} hồ sơ khác chưa trình, chờ trình cấp tiếp theo hoặc ở cấp khác.` })] : []),
      button("Xem hồ sơ trình", deps.onDossiers, { className: "ov-link" }),
    );
  }

  function renderIncoming(): void {
    const days = listIncoming(deps.store, deps.currentStandard()).map((entry) => entry.ngayDen);
    const weeks = weeklyCounts(days, isoDay(new Date()));
    weekCard.hidden = weeks.every((week) => week.count === 0);
    if (weekCard.hidden) return;
    const most = Math.max(1, ...weeks.map((week) => week.count));
    const points = weeks.map((week, i): [number, number] => [17 + i * 34.5, 88 - Math.round((week.count / most) * 76)]);
    const line = curvePath(points);
    const dot = svg("circle", { r: 5, class: "ov-dot" });
    const chart = svg("svg", { viewBox: "0 0 276 96", class: "ov-chart", "aria-hidden": "true" }, svg("path", { d: `${line} L${points[points.length - 1][0]},96 L${points[0][0]},96 Z`, class: "ov-area" }), svg("path", { d: line, class: "ov-line" }), dot);
    const big = create("span", { className: "ov-big" });
    const caption = create("span", { className: "note" });
    const picks = weeks.map((week, i) => {
      const name = i === weeks.length - 1 ? "tuần này" : `tuần từ ${vnDay(week.start)}`;
      const pick = button("", () => select(i), { className: "ov-pick" });
      pick.setAttribute("aria-label", `${week.count} văn bản, ${name}`);
      pick.addEventListener("pointerenter", () => select(i));
      return { pick, name, week };
    });
    function select(i: number): void {
      dot.setAttribute("cx", String(points[i][0]));
      dot.setAttribute("cy", String(points[i][1]));
      big.textContent = String(picks[i].week.count);
      caption.textContent = picks[i].name;
      picks.forEach(({ pick }, at) => pick.setAttribute("aria-pressed", String(at === i)));
    }
    const head = create("p", { className: "ov-reading" }, big, " ", caption);
    head.setAttribute("aria-live", "polite");
    const plot = create("div", { className: "ov-plot" });
    plot.append(chart, create("div", { className: "ov-picks" }, ...picks.map(({ pick }) => pick)));
    weekCard.replaceChildren(create("h2", { className: "ov-title", textContent: "Văn bản đến, 8 tuần qua" }), head, plot, button("Xem sổ văn bản", deps.onRegister, { className: "ov-link" }));
    select(weeks.length - 1);
  }

  const refresh = (): void => {
    renderDossiers();
    renderIncoming();
  };
  renderCheck();
  refresh();
  return {
    setCheck: (next) => {
      state = next;
      renderCheck();
    },
    refresh,
  };
}
