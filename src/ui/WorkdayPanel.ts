import { isoDay, vnDay } from "../settings/ngay";
import { addSpecialDays, listSpecialDays, specialDays, weekdayOf, workingDaysBetween, workingDeadline, type SpecialDay } from "../settings/ngayLamViec";
import type { KeyValueStore } from "../settings/storage";
import { button, choice, create, field, messageLine } from "./dom";

/** Mục "Tính hạn": hạn theo ngày làm việc, trừ cuối tuần và ngày nghỉ do người dùng nhập. */
export function mountWorkdayPanel(container: HTMLElement, deps: { store: KeyValueStore; onChange?: () => void }): { refresh: () => void } {
  const { store } = deps;
  const { element: message, show } = messageLine("wd-message");
  const calculator = create("div", { className: "rg-form" });
  const result = create("div", { id: "wd-result" });
  result.setAttribute("aria-live", "polite");
  const days = create("div", {});
  container.append(calculator, result, create("h3", { textContent: "Ngày nghỉ, ngày làm bù" }), message, days);
  const state = { from: isoDay(new Date()), count: "", to: "", countStart: false };
  const entry = { from: "", to: "", loai: "nghi" as SpecialDay["loai"], note: "" };

  const warnYears = (years: readonly number[]): HTMLElement[] =>
    years.length === 0 ? [] : [create("p", { className: "warning", textContent: `Chưa nhập ngày nghỉ lễ của năm ${years.join(", ")} nên hạn có thể sớm hơn thực tế; hãy nhập ở dưới.` })];

  function calculate(): void {
    const special = listSpecialDays(store);
    const parts: HTMLElement[] = [];
    if (state.count.trim() !== "") {
      const deadline = workingDeadline(state.from, Number(state.count), special, state.countStart);
      if (!deadline) parts.push(create("p", { className: "error", textContent: "Hãy chọn ngày nhận và nhập số ngày làm việc từ 1 đến 1000." }));
      else
        parts.push(
          create("p", { className: "wd-date" }, "Hạn: ", create("strong", { textContent: `${weekdayOf(deadline.han)}, ${vnDay(deadline.han)}` })),
          ...(deadline.special.length > 0
            ? [create("p", { className: "note", textContent: `Đã tính: ${deadline.special.map((d) => `${vnDay(d.ngay)} ${d.loai === "nghi" ? "nghỉ" : "làm bù"}${d.ghiChu === "" ? "" : ` (${d.ghiChu})`}`).join("; ")}.` })]
            : []),
          ...warnYears(deadline.missingYears),
        );
    }
    if (state.to !== "" && state.from !== "") {
      parts.push(create("p", { textContent: state.to < state.from ? "Ngày trả đứng trước ngày nhận." : `Từ sau ngày ${vnDay(state.from)} đến hết ngày ${vnDay(state.to)}: ${workingDaysBetween(state.from, state.to, special)} ngày làm việc.` }));
    }
    result.replaceChildren(...parts);
  }

  function renderDays(): void {
    const list = listSpecialDays(store);
    const years = [...new Set(list.map((d) => d.ngay.slice(0, 4)))].reverse();
    days.replaceChildren(
      create("p", { className: "note", textContent: "Nhập theo thông báo nghỉ lễ hằng năm của cơ quan có thẩm quyền. Thứ bảy, chủ nhật đã tự trừ, chỉ nhập khi phải đi làm bù." }),
      create(
        "div",
        { className: "rg-form" },
        choice("Loại ngày", "wd-kind", [["nghi", "Nghỉ lễ, nghỉ bù"], ["lamBu", "Đi làm bù"]] as const, entry.loai, (v) => (entry.loai = v)),
        field("Từ ngày", { id: "wd-off-from", type: "date", value: entry.from }, (v) => (entry.from = v)),
        field("Đến ngày (bỏ trống nếu một ngày)", { id: "wd-off-to", type: "date", value: entry.to }, (v) => (entry.to = v)),
        field("Ghi chú", { id: "wd-off-note", value: entry.note, placeholder: "Ví dụ: Tết Nguyên đán" }, (v) => (entry.note = v)),
        create(
          "div",
          { className: "rp-actions" },
          button(
            "Thêm ngày",
            () => {
              const added = addSpecialDays(store, entry.from, entry.to, entry.loai, entry.note);
              if ("error" in added) return show("error", added.error);
              entry.from = entry.to = entry.note = "";
              refresh();
              deps.onChange?.();
              show("ok", `Đã ghi ${added.added} ngày.`);
            },
            { id: "wd-off-add" },
          ),
        ),
      ),
      ...years.map((year) =>
        create(
          "details",
          {},
          create("summary", { textContent: `Năm ${year} (${list.filter((d) => d.ngay.startsWith(year)).length} ngày)` }),
          create(
            "ul",
            { className: "wd-days" },
            ...list
              .filter((d) => d.ngay.startsWith(year))
              .map((d) =>
                create(
                  "li",
                  {},
                  `${vnDay(d.ngay)}, ${weekdayOf(d.ngay)}: ${d.loai === "nghi" ? "nghỉ" : "làm bù"}${d.ghiChu === "" ? "" : `, ${d.ghiChu}`} `,
                  button("Xoá", () => {
                    specialDays.remove(store, d.id);
                    refresh();
                    deps.onChange?.();
                  }, { ariaLabel: `Xoá ngày ${vnDay(d.ngay)}` }),
                ),
              ),
          ),
        ),
      ),
    );
  }

  const update = (key: "from" | "count" | "to") => (value: string): void => {
    state[key] = value;
    calculate();
  };
  const countStart = create("input", { type: "checkbox", id: "wd-count-start" });
  countStart.addEventListener("change", () => {
    state.countStart = countStart.checked;
    calculate();
  });
  calculator.append(
    field("Ngày nhận hồ sơ, văn bản", { id: "wd-from", type: "date", value: state.from }, update("from")),
    field("Số ngày làm việc", { id: "wd-count", type: "number", min: "1", max: "1000", value: state.count }, update("count")),
    create("label", { className: "check" }, countStart, " Tính cả ngày nhận"),
    create("p", { className: "note", textContent: "Mặc định bắt đầu đếm từ ngày làm việc sau ngày nhận. Cách tính của từng thủ tục hành chính bạn đối chiếu với quy định của thủ tục đó." }),
    field("Hoặc đếm số ngày làm việc đến ngày", { id: "wd-to", type: "date", value: state.to }, update("to")),
  );

  function refresh(): void {
    show("", "");
    renderDays();
    calculate();
  }
  refresh();
  return { refresh };
}
