import { listEntries, registerRows, registerYears, removeEntry, updateEntry, type EntryDetails, type RegisterEntry } from "../settings/soDangKy";
import { isoDay, vnDay } from "../settings/ngay";
import { listSpecialDays, workingDeadline } from "../settings/ngayLamViec";
import { DATE_FIELDS, dueState, dueText, emptyIncoming, incomingRows, incomingYears, listIncoming, nextIncomingNumber, removeIncoming, saveIncoming, trackingRows, validateIncoming, type IncomingEntry, type IncomingInput } from "../settings/soVanBanDen";
import type { KeyValueStore } from "../settings/storage";
import type { StandardProfile } from "../standards/types";
import { button, create } from "./dom";
import { exportButtons } from "./exportTable";

export interface RegisterPanelDeps {
  currentStandard: () => StandardProfile;
  store: KeyValueStore;
  /** Gọi khi sổ văn bản đến đổi để cập nhật phần nhắc hạn. */
  onChange?: () => void;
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

/** Các ô của sổ văn bản đến: nhóm nhập khi đến và nhóm theo dõi giải quyết. */
const INCOMING_FIELDS: ReadonlyArray<[Exclude<keyof IncomingInput, "xong">, string]> = [
  ["ngayDen", "Ngày đến"],
  ["soDen", "Số đến"],
  ["tacGia", "Tác giả (cơ quan ban hành)"],
  ["soKyHieu", "Số, ký hiệu văn bản"],
  ["ngayVanBan", "Ngày tháng văn bản"],
  ["trichYeu", "Tên loại và trích yếu nội dung"],
  ["donViNhan", "Đơn vị hoặc người nhận"],
  ["thoiHan", "Thời hạn giải quyết"],
];
const TRACKING_FIELDS: ReadonlyArray<[Exclude<keyof IncomingInput, "xong">, string]> = [
  ["tienDo", "Tiến độ giải quyết"],
  ["soTraLoi", "Số, ký hiệu văn bản trả lời"],
  ["ngayChuyen", "Ngày chuyển"],
  ["kyNhan", "Ký nhận"],
  ["ghiChu", "Ghi chú"],
];

/** Mục "Sổ văn bản": sổ văn bản đi, sổ văn bản đến và theo dõi giải quyết, theo mẫu Phụ lục IV Nghị định 30. */
export function mountRegisterPanel(container: HTMLElement, deps: RegisterPanelDeps): { refresh: () => void } {
  const body = create("div", {});
  const message = create("p", { id: "rg-message" });
  message.setAttribute("aria-live", "polite");
  container.append(message, body);

  let outYear: number | undefined;
  let editingOut: string | undefined;
  let inYear: number | undefined;
  /** Dòng đang sửa; "" là đang nhập dòng mới. */
  let editingIn: string | undefined;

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
    const list = create("ul", { id: "rg-out", className: "cards" });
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

  function incomingForm(standard: StandardProfile, entry?: IncomingEntry): HTMLElement {
    const today = isoDay(new Date());
    const start: IncomingInput = entry ?? { ...emptyIncoming(today), soDen: String(nextIncomingNumber(deps.store, standard, Number(today.slice(0, 4)))) };
    const values: IncomingInput = { ...start };
    const row = ([key, label]: readonly [Exclude<keyof IncomingInput, "xong">, string]): HTMLElement => {
      const input = create("input", { type: (DATE_FIELDS as readonly string[]).includes(key) ? "date" : "text", id: `rg-in-${key}`, value: start[key] });
      input.addEventListener("input", () => (values[key] = input.value));
      return create("label", {}, label, input);
    };
    // Văn bản ghi hạn bằng số ngày làm việc: tính ra ngày rồi điền vào ô Thời hạn, sửa lại được.
    const workingRow = (): HTMLElement => {
      const count = create("input", { type: "number", id: "rg-in-working", min: "1", max: "1000" });
      const hint = create("span", { className: "note" });
      count.addEventListener("input", () => {
        const deadline = workingDeadline(values.ngayDen, Number(count.value), listSpecialDays(deps.store));
        hint.textContent = !deadline ? "" : deadline.missingYears.length > 0 ? `Chưa nhập ngày nghỉ lễ năm ${deadline.missingYears.join(", ")} ở mục Tính hạn.` : "Đã trừ cuối tuần và ngày nghỉ đã nhập.";
        const han = document.getElementById("rg-in-thoiHan") as HTMLInputElement | null;
        if (!deadline || !han) return;
        han.value = deadline.han;
        values.thoiHan = deadline.han;
      });
      return create("label", {}, "Hoặc số ngày làm việc kể từ ngày đến", count, hint);
    };
    // Lỗi nhập hiện ngay trên nút Lưu, không ở đầu trang.
    const problem = create("p", { className: "error" });
    problem.setAttribute("role", "alert");
    const done = create("input", { type: "checkbox", id: "rg-in-xong", checked: start.xong });
    done.addEventListener("change", () => (values.xong = done.checked));
    return create(
      "div",
      { className: "rg-form" },
      ...INCOMING_FIELDS.map(row),
      workingRow(),
      create("details", { open: entry !== undefined }, create("summary", { textContent: "Theo dõi giải quyết" }), ...TRACKING_FIELDS.map(row), create("label", {}, done, " Đã giải quyết xong (không nhắc hạn nữa)")),
      problem,
      create(
        "div",
        { className: "rp-actions" },
        button(
          "Lưu",
          () => {
            const errors = validateIncoming(values);
            if (errors.length > 0) {
              problem.textContent = errors.join(" ");
              return;
            }
            const saved = saveIncoming(deps.store, standard, values, entry?.id);
            editingIn = undefined;
            inYear = Number(saved.ngayDen.slice(0, 4));
            render();
            deps.onChange?.();
            show("ok", `Đã lưu văn bản đến${saved.soDen === "" ? "" : ` số ${saved.soDen}`}.`);
          },
          { id: "rg-in-save" },
        ),
        button("Đóng", () => {
          editingIn = undefined;
          render();
        }),
      ),
    );
  }

  function incoming(standard: StandardProfile): HTMLElement {
    const today = isoDay(new Date());
    const add =
      editingIn === ""
        ? incomingForm(standard)
        : button(
            "Thêm văn bản đến",
            () => {
              editingIn = "";
              render();
              document.getElementById("rg-in-tacGia")?.focus();
            },
            { id: "rg-in-add" },
          );
    const note = create("p", { className: "note", textContent: "Bạn tự nhập văn bản đến. Có thời hạn thì tab Nhanh nhắc khi quá hạn hoặc còn 3 ngày; add-in chỉ nhắc lúc đang mở bảng này trong Word, không chạy nền." });
    const years = incomingYears(deps.store, standard);
    if (years.length === 0) return create("div", {}, note, add, create("p", { className: "note", textContent: "Sổ chưa có dòng nào." }));
    const year = inYear !== undefined && years.includes(inYear) ? inYear : years[0];
    const entries = listIncoming(deps.store, standard, year);
    const list = create("ul", { id: "rg-in", className: "cards" });
    for (const entry of entries.slice(0, SHOWN)) {
      const state = dueState(entry, today);
      const due = dueText(entry, today);
      list.append(
        create(
          "li",
          {},
          create("strong", { textContent: `${entry.soDen === "" ? "" : `${entry.soDen}. `}${entry.soKyHieu || "(không số)"}` }),
          create("div", { textContent: entry.trichYeu }),
          create("div", { className: "note", textContent: [entry.tacGia, `đến ${vnDay(entry.ngayDen)}`, entry.donViNhan, entry.tienDo].filter(Boolean).join(" · ") }),
          ...(due === "" ? [] : [create("div", { className: state === "overdue" ? "error" : state === "soon" ? "warning" : entry.xong ? "ok" : "note", textContent: `${due[0].toUpperCase()}${due.slice(1)}` })]),
          ...(editingIn === entry.id
            ? [incomingForm(standard, entry)]
            : [
                create(
                  "div",
                  { className: "rp-actions" },
                  button(entry.xong ? "Mở lại" : "Đã giải quyết", () => {
                    saveIncoming(deps.store, standard, { ...entry, xong: !entry.xong }, entry.id);
                    render();
                    deps.onChange?.();
                  }),
                  button("Sửa", () => {
                    editingIn = entry.id;
                    render();
                    document.getElementById("rg-in-tienDo")?.focus();
                  }),
                  button("Xoá", () => {
                    removeIncoming(deps.store, standard, entry.id);
                    render();
                    deps.onChange?.();
                  }),
                ),
              ]),
        ),
      );
    }
    return create(
      "div",
      {},
      note,
      add,
      yearSelect("rg-in-year", years, year, (y) => {
        inYear = y;
        render();
      }),
      create("p", { className: "note", textContent: `${entries.length} văn bản${entries.length > SHOWN ? `, hiện ${SHOWN} dòng mới nhất; xuất để xem đủ` : ""}.` }),
      list,
      create("h4", { textContent: "Sổ đăng ký văn bản đến" }),
      exportButtons({ id: "rg-in", title: `SỔ ĐĂNG KÝ VĂN BẢN ĐẾN NĂM ${year}`, sheet: `Năm ${year}`, fileName: `so-van-ban-den-${year}`, rows: () => incomingRows(entries), onError: (text) => show("error", text) }),
      create("h4", { textContent: "Sổ theo dõi giải quyết" }),
      exportButtons({ id: "rg-track", title: `SỔ THEO DÕI GIẢI QUYẾT VĂN BẢN ĐẾN NĂM ${year}`, sheet: `Năm ${year}`, fileName: `so-theo-doi-van-ban-den-${year}`, rows: () => trackingRows(entries), onError: (text) => show("error", text) }),
    );
  }

  function render(): void {
    show("", "");
    const standard = deps.currentStandard();
    body.replaceChildren(create("h3", { textContent: "Văn bản đến" }), incoming(standard), create("h3", { textContent: "Văn bản đi" }), outgoing(standard));
  }

  render();
  return { refresh: render };
}
