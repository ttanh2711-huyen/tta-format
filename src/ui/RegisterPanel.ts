import { listEntries, registerRows, registerYears, removeEntry, updateEntry, type EntryDetails, type RegisterEntry } from "../settings/soDangKy";
import type { KeyValueStore } from "../settings/storage";
import type { StandardProfile } from "../standards/types";
import { button, create } from "./dom";
import { exportButtons } from "./exportTable";

export interface RegisterPanelDeps {
  currentStandard: () => StandardProfile;
  store: KeyValueStore;
}

const SHOWN = 50;

/** Các ô ghi thêm khi phát hành, theo đúng tên cột của Phụ lục IV. */
const DETAILS: ReadonlyArray<[keyof EntryDetails, string]> = [
  ["donViLuu", "Đơn vị, người nhận bản lưu"],
  ["soLuong", "Số lượng bản"],
  ["ngayChuyen", "Ngày chuyển"],
  ["kyNhan", "Ký nhận"],
  ["ghiChu", "Ghi chú"],
];

/** Mục "Sổ văn bản": sổ đăng ký văn bản đi theo mẫu Phụ lục IV Nghị định 30. */
export function mountRegisterPanel(container: HTMLElement, deps: RegisterPanelDeps): { refresh: () => void } {
  const body = create("div", {});
  const message = create("p", { id: "rg-message" });
  message.setAttribute("aria-live", "polite");
  container.append(body, message);

  let outYear: number | undefined;
  let editingOut: string | undefined;

  function show(kind: "ok" | "error" | "", text: string): void {
    message.className = kind;
    message.textContent = text;
  }

  function yearSelect(id: string, years: readonly number[], current: number, onPick: (year: number) => void): HTMLElement {
    const select = create("select", { id });
    select.setAttribute("aria-label", "Năm của sổ");
    for (const y of years) select.append(create("option", { value: String(y), textContent: `Năm ${y}`, selected: y === current }));
    select.addEventListener("change", () => onPick(Number(select.value)));
    return select;
  }

  function detailForm(entry: RegisterEntry): HTMLElement {
    const standard = deps.currentStandard();
    const inputs = DETAILS.map(([key, label]) => {
      const input = create("input", { type: "text", id: `rg-out-${key}`, value: entry[key] ?? "" });
      return { key, input, row: create("label", {}, label, input) };
    });
    return create(
      "div",
      { className: "rg-form" },
      ...inputs.map(({ row }) => row),
      create(
        "div",
        { className: "rp-actions" },
        button("Lưu", () => {
          updateEntry(deps.store, standard, entry.id, Object.fromEntries(inputs.map(({ key, input }) => [key, input.value])));
          editingOut = undefined;
          render();
          show("ok", `Đã ghi thêm cho ${entry.soKyHieu || "văn bản chưa có số"}.`);
        }, { id: "rg-out-save" }),
        button("Đóng", () => {
          editingOut = undefined;
          render();
        }),
      ),
    );
  }

  function outgoing(standard: StandardProfile): HTMLElement {
    const note = create("p", {
      className: "note",
      textContent: `Mỗi lần tạo văn bản thành công, add-in ghi một dòng. Bảng xuất có đủ 10 cột của mẫu sổ đăng ký văn bản đi (Phụ lục IV Nghị định 30)${standard.headerKind === "quocHieu" ? "" : "; đây là mẫu sổ của cơ quan nhà nước, hãy đối chiếu mẫu sổ của cấp ủy bạn trước khi in"}. Dữ liệu chỉ nằm trên máy này và đi kèm khi xuất cấu hình.`,
    });
    const years = registerYears(deps.store, standard);
    if (years.length === 0) return create("div", {}, note, create("p", { className: "note", textContent: "Sổ chưa có dòng nào." }));
    const year = outYear !== undefined && years.includes(outYear) ? outYear : years[0];
    const entries = listEntries(deps.store, standard, year);
    const list = create("ol", { id: "rg-out" });
    for (const entry of entries.slice(0, SHOWN)) {
      list.append(
        create(
          "li",
          {},
          create("strong", { textContent: entry.soKyHieu || "(chưa có số)" }),
          ` ${entry.loai}`,
          create("div", { className: "note", textContent: [entry.trichYeu, entry.noiNgay, entry.ngayChuyen ? `chuyển ${entry.ngayChuyen}` : ""].filter(Boolean).join(" · ") }),
          ...(editingOut === entry.id
            ? [detailForm(entry)]
            : [
                button("Ghi thêm", () => {
                  editingOut = entry.id;
                  render();
                  document.getElementById("rg-out-donViLuu")?.focus();
                }),
              ]),
          button("Xoá", () => {
            removeEntry(deps.store, standard, entry.id);
            render();
          }),
        ),
      );
    }
    return create(
      "div",
      {},
      note,
      yearSelect("rg-out-year", years, year, (y) => {
        outYear = y;
        render();
      }),
      create("p", { className: "note", textContent: `${entries.length} văn bản${entries.length > SHOWN ? `, hiện ${SHOWN} dòng mới nhất; xuất để xem đủ` : ""}.` }),
      exportButtons({ id: "rg-out", title: `SỔ ĐĂNG KÝ VĂN BẢN ĐI NĂM ${year}`, sheet: `Năm ${year}`, fileName: `so-van-ban-di-${year}`, rows: () => registerRows(entries), onError: (text) => show("error", text) }),
      list,
    );
  }

  function render(): void {
    show("", "");
    body.replaceChildren(create("h3", { textContent: "Sổ đăng ký văn bản đi" }), outgoing(deps.currentStandard()));
  }

  render();
  return { refresh: render };
}
