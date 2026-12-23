import { cleanText, newId } from "../settings/danhSach";
import type { KeyValueStore } from "../settings/storage";
import { parsePasted } from "../tongHop/bangDan";
import { mergeRound, parseUnits, rounds, splitHeader, statusLabel, statusRows, type Round } from "../tongHop/tongHop";
import { button, choice, create, field, messageLine, removeButton } from "./dom";
import { exportButtons } from "./exportTable";

const PREVIEW_ROWS = 8;

/** Mục "Tổng hợp": ghép bảng số liệu của nhiều đơn vị, báo đơn vị chưa gửi, khác kỳ, khác đơn vị tính. */
export function mountTongHopPanel(container: HTMLElement, deps: { store: KeyValueStore }): { refresh: () => void } {
  const { store } = deps;
  const { element: message, show } = messageLine("th-message");
  const body = create("div", {});
  container.append(message, body);
  let current = "";
  let editing: "" | "new" | "info" = "";
  let paste = { donVi: "", ky: "", donViTinh: "", headerRows: "1", text: "" };

  const save = (round: Round): void => rounds.save(store, round);

  function infoForm(round?: Round): HTMLElement {
    const value = { ten: round?.ten ?? "", ky: round?.ky ?? "", donViTinh: round?.donViTinh ?? "" };
    const units = create("textarea", { id: "th-units", rows: 5, value: (round?.donVi ?? rounds.list(store).slice(-1)[0]?.donVi ?? []).join("\n"), placeholder: "Mỗi dòng một đơn vị" });
    const problem = create("p", { className: "error" });
    problem.setAttribute("role", "alert");
    return create(
      "div",
      { className: "rg-form" },
      field("Tên đợt tổng hợp", { id: "th-ten", value: value.ten, placeholder: "Ví dụ: Báo cáo tháng" }, (v) => (value.ten = v)),
      field("Kỳ báo cáo", { id: "th-ky", value: value.ky, placeholder: "Ví dụ: tháng 11/2026" }, (v) => (value.ky = v)),
      field("Đơn vị tính chung (bỏ trống nếu bảng có cột đơn vị tính)", { id: "th-dvt", value: value.donViTinh }, (v) => (value.donViTinh = v)),
      create("label", {}, "Các đơn vị phải gửi", units),
      problem,
      create(
        "div",
        { className: "rp-actions" },
        button(
          "Lưu",
          () => {
            const next: Round = { id: round?.id ?? newId(), ten: cleanText(value.ten), ky: cleanText(value.ky), donViTinh: cleanText(value.donViTinh), donVi: parseUnits(units.value), nop: round?.nop ?? [] };
            if (next.ten === "" || next.ky === "" || next.donVi.length === 0) return (problem.textContent = "Hãy nhập tên đợt, kỳ báo cáo và danh sách đơn vị.");
            save(next);
            current = next.id;
            editing = "";
            resetPaste(next);
            render();
            show("ok", `Đã lưu đợt "${next.ten}", ${next.donVi.length} đơn vị.`);
          },
          { id: "th-save" },
        ),
        button("Đóng", () => {
          editing = "";
          render();
        }),
      ),
    );
  }

  const waiting = (round: Round): string[] => round.donVi.filter((name) => !round.nop.some((nop) => nop.donVi.toLowerCase() === name.toLowerCase()));
  function resetPaste(round: Round): void {
    paste = { donVi: waiting(round)[0] ?? round.donVi[0] ?? "", ky: "", donViTinh: "", headerRows: paste.headerRows, text: "" };
  }

  function pasteForm(round: Round): HTMLElement {
    const left = waiting(round);
    const area = create("textarea", { id: "th-paste", rows: 5, value: paste.text, placeholder: "Bôi đen bảng trong Excel kể cả dòng tiêu đề, chép rồi dán vào đây" });
    area.addEventListener("input", () => (paste.text = area.value));
    const useCommon = create("input", { type: "checkbox", id: "th-same" });
    const ky = field("Kỳ ghi trên báo cáo của đơn vị", { id: "th-paste-ky", value: paste.ky }, (v) => (paste.ky = v));
    const dvt = field("Đơn vị tính ghi trên báo cáo của đơn vị", { id: "th-paste-dvt", value: paste.donViTinh }, (v) => (paste.donViTinh = v));
    useCommon.addEventListener("change", () => {
      paste.ky = useCommon.checked ? round.ky : "";
      paste.donViTinh = useCommon.checked ? round.donViTinh : "";
      for (const [row, value] of [[ky, paste.ky], [dvt, paste.donViTinh]] as const) {
        const input = row.querySelector("input");
        if (input) input.value = value;
      }
    });
    return create(
      "div",
      { className: "rg-form" },
      choice("Đơn vị gửi", "th-unit", round.donVi.map((name) => [name, left.includes(name) ? name : `${name} (đã nhập, dán lại để thay)`] as const), paste.donVi, (v) => (paste.donVi = v)),
      area,
      choice("Số dòng tiêu đề", "th-header-rows", [["1", "1 dòng"], ["2", "2 dòng"], ["3", "3 dòng"]] as const, paste.headerRows as "1" | "2" | "3", (v) => (paste.headerRows = v)),
      create("label", { className: "check" }, useCommon, ` Đã xem: đúng kỳ ${round.ky}${round.donViTinh === "" ? "" : `, đúng đơn vị tính ${round.donViTinh}`}`),
      ky,
      ...(round.donViTinh === "" ? [] : [dvt]),
      create(
        "div",
        { className: "rp-actions" },
        button(
          "Ghi bảng của đơn vị",
          () => {
            const { cot, dong } = splitHeader(parsePasted(paste.text), Number(paste.headerRows));
            if (cot.length < 2 || dong.length === 0) return show("error", "Chưa đọc được bảng. Hãy chép cả dòng tiêu đề và các dòng số liệu từ Excel.");
            const donVi = paste.donVi;
            const nop = { donVi, ky: cleanText(paste.ky), donViTinh: cleanText(paste.donViTinh), cot, dong };
            const next = { ...round, nop: [...round.nop.filter((item) => item.donVi.toLowerCase() !== donVi.toLowerCase()), nop] };
            save(next);
            resetPaste(next);
            render();
            show("ok", `Đã ghi bảng của ${donVi}: ${cot.length} cột, ${dong.length} dòng. Còn ${waiting(next).length} đơn vị chưa gửi.`);
          },
          { id: "th-add" },
        ),
      ),
    );
  }

  function preview(rows: readonly (readonly string[])[], id: string): HTMLElement {
    const shown = rows.length > PREVIEW_ROWS + 2 ? [...rows.slice(0, PREVIEW_ROWS), rows[rows.length - 1]] : rows;
    const table = create("table", { id }, ...shown.map((row, r) => create("tr", {}, ...row.map((text) => create(r === 0 ? "th" : "td", { textContent: text })))));
    const box = create("div", { className: "th-scroll", tabIndex: 0 }, table);
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", "Xem trước bảng");
    return create("div", {}, box, ...(shown.length < rows.length ? [create("p", { className: "note", textContent: `Hiện ${PREVIEW_ROWS - 1} dòng đầu và dòng cuối trong ${rows.length - 1} dòng; xuất để xem đủ.` })] : []));
  }

  function results(round: Round): HTMLElement[] {
    const { units, table, byItem, notes } = mergeRound(round);
    const count = (status: string): number => units.filter((unit) => unit.status === status).length;
    const onError = (text: string): void => show("error", text);
    const intro = (): string[] => [`Kỳ: ${round.ky}${round.donViTinh === "" ? "" : `. Đơn vị tính: ${round.donViTinh}`}`, `Đã ghép ${count("du")}/${units.length} đơn vị.`];
    return [
      create("h3", { textContent: "Tình hình gửi" }),
      create("p", { id: "th-summary" }, create("strong", { textContent: `Đã ghép ${count("du")}/${units.length}; chưa gửi ${count("chuaGui")}; chưa ghép được ${count("loi")}.` })),
      create(
        "ul",
        { id: "th-units-list", className: "th-units" },
        ...units.map((unit) =>
          create(
            "li",
            {},
            create("span", { className: unit.status === "loi" ? "error" : unit.status === "chuaGui" || unit.notes.length > 0 ? "warning" : "ok", textContent: statusLabel(unit) }),
            ` ${unit.donVi}`,
            ...(unit.notes.length > 0 ? [create("div", { className: "note", textContent: unit.notes.join("; ") })] : []),
          ),
        ),
      ),
      exportButtons({ id: "th-status", title: "TÌNH HÌNH GỬI BÁO CÁO", intro, sheet: "Tình hình gửi", fileName: "tinh-hinh-gui-bao-cao", landscape: false, rows: () => statusRows(units), onError }),
      ...(table.length === 0
        ? []
        : [
            create("h3", { textContent: "Bảng tổng hợp" }),
            preview(table, "th-table"),
            ...notes.map((text) => create("p", { className: "note", textContent: text })),
            exportButtons({ id: "th-merged", title: round.ten.toUpperCase(), intro, sheet: "Tổng hợp", fileName: "bang-tong-hop", rows: () => table, onError }),
          ]),
      ...(byItem.length === 0 ? [] : [create("h3", { textContent: "Cộng theo chỉ tiêu" }), preview(byItem, "th-by-item"), exportButtons({ id: "th-items", title: round.ten.toUpperCase(), intro, sheet: "Theo chỉ tiêu", fileName: "tong-hop-theo-chi-tieu", rows: () => byItem, onError })]),
    ];
  }

  function render(): void {
    show("", "");
    const all = rounds.list(store).reverse();
    const round = all.find((item) => item.id === current) ?? all[0];
    if (round && round.id !== current) {
      current = round.id;
      resetPaste(round);
    }
    const note = create("p", { className: "note", textContent: "Mỗi đơn vị dán một bảng cùng cột. Add-in ghép lại, báo đơn vị chưa gửi, khác kỳ, khác đơn vị tính hoặc khác cột; những đơn vị đó để trống, không điền số thay." });
    if (editing !== "" || !round) {
      body.replaceChildren(note, infoForm(editing === "info" ? round : undefined));
      return;
    }
    body.replaceChildren(
      note,
      create("div", { className: "rg-form" }, choice("Đợt tổng hợp", "th-round", all.map((item) => [item.id, `${item.ten} (${item.ky})`] as const), round.id, (id) => {
        current = id;
        const picked = all.find((item) => item.id === id);
        if (picked) resetPaste(picked);
        render();
      })),
      create(
        "div",
        { className: "rp-actions" },
        button("Đợt mới", () => {
          editing = "new";
          render();
        }, { id: "th-new" }),
        button("Sửa đợt này", () => {
          editing = "info";
          render();
        }),
        removeButton("Xoá đợt này", () => {
          rounds.remove(store, round.id);
          current = "";
          render();
        }),
      ),
      create("h3", { textContent: "Nhập bảng của từng đơn vị" }),
      pasteForm(round),
      ...results(round),
    );
  }

  render();
  return { refresh: render };
}
