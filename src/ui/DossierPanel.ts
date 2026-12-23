import { cleanText, newId } from "../settings/danhSach";
import {
  dossiers,
  dossierState,
  emptyStep,
  HANDLING_LABELS,
  lastStep,
  LEVELS,
  opinionProblems,
  opinionRows,
  progressRows,
  RESULT_LABELS,
  validateStep,
  type Dossier,
  type Opinion,
  type OpinionHandling,
  type StepResult,
  type SubmitStep,
} from "../settings/hoSoTrinh";
import { isoDay, vnDay } from "../settings/ngay";
import { listSpecialDays } from "../settings/ngayLamViec";
import { dueState, dueText } from "../settings/soVanBanDen";
import type { KeyValueStore } from "../settings/storage";
import { button, choice, create, field, messageLine, removeButton } from "./dom";
import { exportButtons } from "./exportTable";

type Editing = { kind: "none" } | { kind: "new" } | { kind: "info"; id: string } | { kind: "step"; id: string; at: number } | { kind: "opinion"; id: string; at: number };

/** Mục "Trình duyệt": tiến trình trình từng văn bản và bảng tiếp thu, giải trình ý kiến góp ý. */
export function mountDossierPanel(container: HTMLElement, deps: { store: KeyValueStore; onChange?: () => void }): { refresh: () => void } {
  const { store } = deps;
  const { element: message, show } = messageLine("ds-message");
  const body = create("div", {});
  container.append(message, body);
  let editing: Editing = { kind: "none" };
  let opened = "";

  const today = (): string => isoDay(new Date());
  function commit(dossier: Dossier, text: string): void {
    dossiers.save(store, dossier);
    editing = { kind: "none" };
    opened = dossier.id;
    render();
    deps.onChange?.();
    show("ok", text);
  }

  /** Biểu mẫu chung: các ô, chỗ báo lỗi, nút Lưu và Đóng. */
  function form(rows: HTMLElement[], save: () => string[]): HTMLElement {
    const problem = create("p", { className: "error" });
    problem.setAttribute("role", "alert");
    return create(
      "div",
      { className: "rg-form" },
      ...rows,
      problem,
      create(
        "div",
        { className: "rp-actions" },
        button("Lưu", () => (problem.textContent = save().join(" ")), { id: "ds-save" }),
        button("Đóng", () => {
          editing = { kind: "none" };
          render();
        }),
      ),
    );
  }

  function infoForm(dossier?: Dossier): HTMLElement {
    const value = { ten: dossier?.ten ?? "", soKyHieu: dossier?.soKyHieu ?? "", han: dossier?.han ?? "" };
    return form(
      [
        field("Tên văn bản", { id: "ds-ten", value: value.ten, placeholder: "Ví dụ: Tờ trình về việc…" }, (v) => (value.ten = v)),
        field("Số, ký hiệu (nếu có)", { id: "ds-so", value: value.soKyHieu }, (v) => (value.soKyHieu = v)),
        field("Hạn (nếu có)", { id: "ds-han", type: "date", value: value.han }, (v) => (value.han = v)),
      ],
      () => {
        const ten = cleanText(value.ten);
        if (ten === "") return ["Hãy nhập tên văn bản."];
        commit({ ...(dossier ?? { id: newId(), xong: false, buoc: [], yKien: [] }), ten, soKyHieu: cleanText(value.soKyHieu), han: value.han }, `Đã lưu "${ten}".`);
        return [];
      },
    );
  }

  function stepForm(dossier: Dossier, at: number): HTMLElement {
    const step: SubmitStep = { ...(dossier.buoc[at] ?? emptyStep(dossier, today())) };
    const levels = create("datalist", { id: "ds-levels" }, ...LEVELS.map((value) => create("option", { value })));
    const level = field("Cấp duyệt", { id: "ds-cap", value: step.cap }, (v) => (step.cap = v));
    level.querySelector("input")?.setAttribute("list", "ds-levels");
    return form(
      [
        levels,
        level,
        field("Ngày trình", { id: "ds-trinh", type: "date", value: step.ngayTrinh }, (v) => (step.ngayTrinh = v)),
        choice<StepResult>("Kết quả", "ds-ketqua", Object.entries(RESULT_LABELS) as Array<[StepResult, string]>, step.ketQua, (v) => (step.ketQua = v)),
        field("Ngày trả", { id: "ds-tra", type: "date", value: step.ngayTra }, (v) => (step.ngayTra = v)),
        field("Lý do trả lại, ý kiến chỉ đạo", { id: "ds-lydo", value: step.lyDo }, (v) => (step.lyDo = v)),
      ],
      () => {
        const clean = { ...step, cap: cleanText(step.cap), lyDo: cleanText(step.lyDo) };
        const errors = validateStep(clean, dossier.buoc[at - 1]);
        if (errors.length === 0) commit({ ...dossier, buoc: [...dossier.buoc.slice(0, at), clean, ...dossier.buoc.slice(at + 1)] }, "Đã ghi lần trình.");
        return errors;
      },
    );
  }

  function opinionForm(dossier: Dossier, at: number): HTMLElement {
    const opinion: Opinion = { ...(dossier.yKien[at] ?? { coQuan: "", noiDung: "", xuLy: "", giaiTrinh: "" }) };
    const area = (label: string, id: string, value: string, onInput: (v: string) => void): HTMLElement => {
      const input = create("textarea", { id, rows: 3, value });
      input.addEventListener("input", () => onInput(input.value));
      return create("label", {}, label, input);
    };
    return form(
      [
        field("Cơ quan, đơn vị góp ý", { id: "ds-coquan", value: opinion.coQuan }, (v) => (opinion.coQuan = v)),
        area("Nội dung góp ý", "ds-noidung", opinion.noiDung, (v) => (opinion.noiDung = v)),
        choice<OpinionHandling>("Tiếp thu hay giải trình", "ds-xuly", Object.entries(HANDLING_LABELS) as Array<[OpinionHandling, string]>, opinion.xuLy, (v) => (opinion.xuLy = v)),
        area("Nội dung tiếp thu hoặc lý do giải trình", "ds-giaitrinh", opinion.giaiTrinh, (v) => (opinion.giaiTrinh = v)),
      ],
      () => {
        const clean: Opinion = { coQuan: cleanText(opinion.coQuan), noiDung: cleanText(opinion.noiDung), xuLy: opinion.xuLy, giaiTrinh: cleanText(opinion.giaiTrinh) };
        if (clean.coQuan === "" && clean.noiDung === "") return ["Hãy nhập cơ quan góp ý và nội dung."];
        commit({ ...dossier, yKien: [...dossier.yKien.slice(0, at), clean, ...dossier.yKien.slice(at + 1)] }, "Đã ghi ý kiến.");
        return [];
      },
    );
  }

  const edit = (next: Editing, focusId: string): void => {
    editing = next;
    render();
    document.getElementById(focusId)?.focus();
  };

  function detail(dossier: Dossier): HTMLElement[] {
    const { id } = dossier;
    const steps = dossier.buoc.map((step, at) =>
      editing.kind === "step" && editing.id === id && editing.at === at
        ? create("li", {}, stepForm(dossier, at))
        : create(
            "li",
            {},
            create("div", { textContent: `${step.cap}: trình ${vnDay(step.ngayTrinh)}${step.ngayTra === "" ? "" : `, trả ${vnDay(step.ngayTra)}`}` }),
            create("div", { className: step.ketQua === "tra" ? "error" : step.ketQua === "dat" ? "ok" : "note", textContent: `${RESULT_LABELS[step.ketQua]}${step.lyDo === "" ? "" : `: ${step.lyDo}`}` }),
            button("Sửa", () => edit({ kind: "step", id, at }, "ds-ketqua"), { className: "link" }),
          ),
    );
    if (editing.kind === "step" && editing.id === id && editing.at === dossier.buoc.length) steps.push(create("li", {}, stepForm(dossier, dossier.buoc.length)));
    const opinions = dossier.yKien.map((opinion, at) =>
      editing.kind === "opinion" && editing.id === id && editing.at === at
        ? create("li", {}, opinionForm(dossier, at))
        : create(
            "li",
            {},
            create("div", {}, create("strong", { textContent: opinion.coQuan || "[…]" }), `: ${opinion.noiDung || "[…]"}`),
            create("div", { className: opinion.xuLy === "" ? "warning" : "note", textContent: `${HANDLING_LABELS[opinion.xuLy]}${opinion.giaiTrinh === "" ? "" : `: ${opinion.giaiTrinh}`}` }),
            create(
              "div",
              { className: "rp-actions" },
              button("Sửa", () => edit({ kind: "opinion", id, at }, "ds-xuly")),
              removeButton("Xoá", () => commit({ ...dossier, yKien: dossier.yKien.filter((_, i) => i !== at) }, "Đã xoá ý kiến.")),
            ),
          ),
    );
    if (editing.kind === "opinion" && editing.id === id && editing.at === dossier.yKien.length) opinions.push(create("li", {}, opinionForm(dossier, dossier.yKien.length)));
    const problems = opinionProblems(dossier.yKien);
    return [
      create("h4", { textContent: "Các lần trình" }),
      steps.length > 0 ? create("ol", { className: "ds-steps" }, ...steps) : create("p", { className: "note", textContent: "Chưa trình lần nào." }),
      create("h4", { textContent: "Ý kiến góp ý" }),
      ...(opinions.length > 0 ? [create("ol", { className: "ds-steps" }, ...opinions)] : []),
      create("div", { className: "rp-actions" }, button("Thêm ý kiến", () => edit({ kind: "opinion", id, at: dossier.yKien.length }, "ds-coquan"), { id: "ds-add-opinion" })),
      ...(problems.length > 0 ? [create("p", { className: "warning", textContent: `${problems.join(" ")} Bảng xuất ghi "[…]" ở chỗ thiếu.` })] : []),
      ...(dossier.yKien.length > 0
        ? [
            exportButtons({
              id: "ds-opinions",
              title: "BẢNG TỔNG HỢP, TIẾP THU, GIẢI TRÌNH Ý KIẾN GÓP Ý",
              intro: () => [`Văn bản: ${dossier.ten}${dossier.soKyHieu === "" ? "" : `, số ${dossier.soKyHieu}`}`],
              sheet: "Ý kiến",
              fileName: "bang-tiep-thu-giai-trinh",
              rows: () => opinionRows(dossier.yKien),
              onError: (text) => show("error", text),
            }),
          ]
        : []),
      create(
        "div",
        { className: "rp-actions" },
        button("Sửa tên, hạn", () => edit({ kind: "info", id }, "ds-ten")),
        button(dossier.xong ? "Mở lại" : "Đã xong", () => commit({ ...dossier, xong: !dossier.xong }, dossier.xong ? "Đã mở lại hồ sơ." : "Đã ghi là xong.")),
        removeButton("Xoá hồ sơ", () => {
          dossiers.remove(store, id);
          render();
          deps.onChange?.();
          show("ok", "Đã xoá hồ sơ.");
        }),
      ),
    ];
  }

  function card(dossier: Dossier): HTMLElement {
    const { id } = dossier;
    if (editing.kind === "info" && editing.id === id) return create("li", {}, infoForm(dossier));
    const day = today();
    const due = { thoiHan: dossier.han, xong: dossier.xong };
    const state = dueState(due, day);
    const last = lastStep(dossier);
    const waiting = last !== undefined && last.ketQua === "";
    const open = opened === id;
    return create(
      "li",
      {},
      create("strong", { textContent: dossier.ten }),
      ...(dossier.soKyHieu === "" ? [] : [create("div", { className: "note", textContent: dossier.soKyHieu })]),
      create("div", { className: last?.ketQua === "tra" && !dossier.xong ? "error" : "", textContent: dossierState(dossier, day, listSpecialDays(store)) }),
      ...(dossier.han === "" || dossier.xong ? [] : [create("div", { className: state === "overdue" ? "error" : state === "soon" ? "warning" : "note", textContent: `Hạn: ${dueText(due, day)}` })]),
      create(
        "div",
        { className: "rp-actions" },
        ...(dossier.xong
          ? []
          : [
              button(waiting ? "Ghi kết quả" : dossier.buoc.length === 0 ? "Ghi ngày trình" : "Trình tiếp", () => {
                opened = id;
                edit({ kind: "step", id, at: waiting ? dossier.buoc.length - 1 : dossier.buoc.length }, waiting ? "ds-ketqua" : "ds-cap");
              }),
            ]),
        button(open ? "Thu gọn" : `Chi tiết${dossier.yKien.length > 0 ? ` (${dossier.yKien.length} ý kiến)` : ""}`, () => {
          opened = open ? "" : id;
          editing = { kind: "none" };
          render();
        }),
      ),
      ...(open ? detail(dossier) : []),
    );
  }

  function render(): void {
    show("", "");
    const all = dossiers.list(store).reverse();
    const running = all.filter((d) => !d.xong);
    const finished = all.filter((d) => d.xong);
    body.replaceChildren(
      create("p", { className: "note", textContent: "Ghi mỗi lần trình, kết quả và lý do trả lại; ghi ý kiến góp ý để lập bảng tiếp thu, giải trình. Bạn tự nhập, dữ liệu chỉ nằm trên máy này. Có hạn thì tab Nhanh nhắc." }),
      editing.kind === "new" ? infoForm() : button("Thêm văn bản trình", () => edit({ kind: "new" }, "ds-ten"), { id: "ds-add" }),
      ...(all.length === 0 ? [create("p", { className: "note", textContent: "Chưa có văn bản nào." })] : [create("ul", { id: "ds-list", className: "cards" }, ...running.map(card))]),
      ...(finished.length > 0
        ? [create("details", { open: finished.some((d) => d.id === opened) }, create("summary", { textContent: `Đã xong (${finished.length})` }), create("ul", { className: "cards" }, ...finished.map(card)))]
        : []),
      ...(all.length > 0
        ? [
            create("h4", { textContent: "Bảng theo dõi trình duyệt" }),
            exportButtons({ id: "ds-progress", title: "BẢNG THEO DÕI TRÌNH DUYỆT VĂN BẢN", sheet: "Trình duyệt", fileName: "theo-doi-trinh-duyet", rows: () => progressRows([...dossiers.list(store)], listSpecialDays(store)), onError: (text) => show("error", text) }),
          ]
        : []),
    );
  }

  render();
  return { refresh: render };
}
