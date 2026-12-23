import { isoLine } from "../ooxml/isoLine";
import { isoDay, vnDay } from "../settings/ngay";
import { dueState, dueText } from "../settings/soVanBanDen";
import type { KeyValueStore } from "../settings/storage";
import { addMonths, cleanIsoDoc, currentIssue, historyRows, ISO_KINDS, isoDocs, isoReview, listRows, newIsoDoc, orderedDocs, reissued, reviewed, validateIsoDoc, validateIssue, type IsoDoc } from "../settings/taiLieuIso";
import { pasteIsoDocs, pasteText } from "../tongHop/nhapSo";
import { button, create, field, messageLine, removeButton } from "./dom";
import { exportButtons } from "./exportTable";
import { writeIsoHeader } from "./IsoPanel";

type Editing = { kind: "none" | "new" | "paste" } | { kind: "doc" | "reissue"; id: string };

/** Mục "Tài liệu ISO": danh mục tài liệu nội bộ, lịch rà soát và lịch sử sửa đổi. */
export function mountIsoListPanel(container: HTMLElement, deps: { store: KeyValueStore; onChange?: () => void }): { refresh: () => void } {
  const { store } = deps;
  const { element: message, show } = messageLine("il-message");
  const body = create("div", {});
  container.append(message, body);
  let editing: Editing = { kind: "none" };
  const today = (): string => isoDay(new Date());

  function done(text: string, kind: "ok" | "warning" = "ok"): void {
    editing = { kind: "none" };
    render();
    deps.onChange?.();
    show(kind, text);
  }

  const edit = (next: Editing, focusId: string): void => {
    editing = next;
    render();
    document.getElementById(focusId)?.focus();
  };

  function form(fields: HTMLElement[], save: () => string[], label = "Lưu"): HTMLElement {
    const problem = create("p", { className: "error" });
    problem.setAttribute("role", "alert");
    return create(
      "div",
      { className: "rg-form" },
      ...fields,
      problem,
      create(
        "div",
        { className: "rp-actions" },
        button(label, () => (problem.textContent = save().join(" ")), { id: "il-save" }),
        button("Đóng", () => {
          editing = { kind: "none" };
          render();
        }),
      ),
    );
  }

  function docForm(doc?: IsoDoc): HTMLElement {
    const value: IsoDoc = doc ? { ...doc, banHanh: doc.banHanh.map((b) => ({ ...b })) } : newIsoDoc();
    const issue = currentIssue(value);
    let cycle = value.chuKy === 0 ? "" : String(value.chuKy);
    const kinds = create("datalist", { id: "il-kinds" }, ...ISO_KINDS.map((kind) => create("option", { value: kind })));
    const kind = field("Loại tài liệu", { id: "il-loai", value: value.loai }, (v) => (value.loai = v));
    kind.querySelector("input")?.setAttribute("list", "il-kinds");
    return form(
      [
        kinds,
        field("Mã hiệu", { id: "il-ma", value: value.maHieu, placeholder: "Theo quy định của cơ quan" }, (v) => (value.maHieu = v)),
        field("Tên tài liệu", { id: "il-ten", value: value.ten }, (v) => (value.ten = v)),
        kind,
        field("Đơn vị giữ, chịu trách nhiệm", { id: "il-donVi", value: value.donVi }, (v) => (value.donVi = v)),
        field("Lần ban hành đang dùng", { id: "il-lan", value: issue.lan, placeholder: "Ví dụ: 01" }, (v) => (issue.lan = v)),
        field("Ngày hiệu lực", { id: "il-ngay", type: "date", value: issue.ngayHieuLuc }, (v) => (issue.ngayHieuLuc = v)),
        field("Nội dung sửa đổi của lần này", { id: "il-noiDung", value: issue.noiDung }, (v) => (issue.noiDung = v)),
        field("Chu kỳ rà soát (số tháng, có thể để trống)", { id: "il-chuKy", type: "number", min: "1", value: cycle }, (v) => (cycle = v)),
        field("Ngày rà soát tới (để trống thì tính theo chu kỳ)", { id: "il-han", type: "date", value: value.hanRaSoat }, (v) => (value.hanRaSoat = v)),
        field("Ghi chú", { id: "il-ghiChu", value: value.ghiChu }, (v) => (value.ghiChu = v)),
      ],
      () => {
        const clean = cleanIsoDoc({ ...value, chuKy: cycle.trim() === "" ? 0 : Number(cycle) });
        const errors = validateIsoDoc(clean, isoDocs.list(store));
        if (errors.length > 0) return errors;
        if (clean.hanRaSoat === "" && clean.chuKy > 0) clean.hanRaSoat = addMonths(clean.ngayRaSoat || currentIssue(clean).ngayHieuLuc, clean.chuKy);
        isoDocs.save(store, clean);
        done(`Đã lưu ${clean.maHieu}.${clean.hanRaSoat === "" ? "" : ` Rà soát tới: ${vnDay(clean.hanRaSoat)}.`}`);
        return [];
      },
    );
  }

  function reissueForm(doc: IsoDoc): HTMLElement {
    const issue = { lan: "", ngayHieuLuc: today(), noiDung: "" };
    return form(
      [
        create("p", { className: "note", textContent: `Đang dùng lần ban hành ${currentIssue(doc).lan}, hiệu lực ${vnDay(currentIssue(doc).ngayHieuLuc)}. Lần cũ được giữ trong lịch sử.` }),
        field("Lần ban hành mới", { id: "il-lanMoi" }, (v) => (issue.lan = v)),
        field("Ngày hiệu lực", { id: "il-ngayMoi", type: "date", value: issue.ngayHieuLuc }, (v) => (issue.ngayHieuLuc = v)),
        field("Nội dung sửa đổi", { id: "il-noiDungMoi" }, (v) => (issue.noiDung = v)),
      ],
      () => {
        const errors = validateIssue(issue, doc.banHanh);
        if (errors.length > 0) return errors;
        isoDocs.save(store, reissued(doc, issue));
        done(`Đã ghi ${doc.maHieu} lần ban hành ${issue.lan.trim()}. Nhớ ghi lại dòng đầu trang của tệp tài liệu.`);
        return [];
      },
    );
  }

  function pasteForm(): HTMLElement {
    const area = create("textarea", { id: "il-paste", rows: 6, placeholder: "Bôi đen danh mục trong Excel hoặc Word kể cả dòng tiêu đề, chép rồi dán vào đây" });
    return form(
      [
        create("p", { className: "note", textContent: "Cần các cột: mã hiệu, tên tài liệu, lần ban hành, ngày hiệu lực. Đọc thêm nếu có: loại, đơn vị, ngày rà soát. Mã hiệu đã có thì giữ nguyên." }),
        create("label", {}, "Danh mục có sẵn", area),
      ],
      () => {
        const result = pasteIsoDocs(store, area.value);
        if ("error" in result) return [result.error];
        const failed = result.errors.length > 0;
        if (failed && result.added === 0) return [pasteText(result, "tài liệu")];
        done(pasteText(result, "tài liệu"), failed ? "warning" : "ok");
        return [];
      },
      "Đưa vào danh mục",
    );
  }

  function card(doc: IsoDoc): HTMLElement {
    const { id } = doc;
    const active = "id" in editing && editing.id === id ? editing.kind : "";
    if (active === "doc") return create("li", {}, docForm(doc));
    const now = today();
    const issue = currentIssue(doc);
    const retired = doc.hetHieuLuc !== "";
    const state = dueState(isoReview(doc), now, 15);
    const review = doc.hanRaSoat === "" ? "Chưa đặt ngày rà soát tới." : `Rà soát tiếp: ${dueText(isoReview(doc), now)}.`;
    return create(
      "li",
      {},
      create("strong", { textContent: `${doc.maHieu}: ${doc.ten}` }),
      ...([doc.loai, doc.donVi, doc.ghiChu].some((text) => text !== "") ? [create("div", { className: "note", textContent: [doc.loai, doc.donVi, doc.ghiChu].filter(Boolean).join("; ") })] : []),
      create("div", { textContent: `Lần ban hành ${issue.lan}, hiệu lực ${vnDay(issue.ngayHieuLuc)}` }),
      retired
        ? create("div", { className: "warning", textContent: `Hết hiệu lực từ ngày ${vnDay(doc.hetHieuLuc)}.` })
        : create("div", { className: state === "overdue" ? "error" : state === "soon" ? "warning" : "note", textContent: review }),
      ...(doc.banHanh.length > 1
        ? [create("details", {}, create("summary", { textContent: `Lịch sử (${doc.banHanh.length} lần ban hành)` }), create("ul", {}, ...[...doc.banHanh].reverse().map((b) => create("li", { textContent: `Lần ${b.lan}, ${vnDay(b.ngayHieuLuc)}${b.noiDung === "" ? "" : `: ${b.noiDung}`}` }))))]
        : []),
      ...(active === "reissue" ? [reissueForm(doc)] : []),
      create(
        "div",
        { className: "rp-actions" },
        ...(retired
          ? []
          : [
              button("Ban hành lại", () => edit({ kind: "reissue", id }, "il-lanMoi")),
              button("Đã rà soát, giữ nguyên", () => {
                const next = reviewed(doc, now);
                isoDocs.save(store, next);
                done(`Đã ghi rà soát ${doc.maHieu} ngày ${vnDay(now)}.${next.hanRaSoat === "" ? " Chưa có chu kỳ nên hãy bấm Sửa để đặt ngày rà soát tới." : ` Lần tới: ${vnDay(next.hanRaSoat)}.`}`);
              }),
              button("Ghi vào đầu trang", () => void writeIsoHeader(isoLine({ maHieu: doc.maHieu, lanBanHanh: issue.lan, ngayHieuLuc: vnDay(issue.ngayHieuLuc) }), show), { title: "Ghi mã hiệu, lần ban hành, ngày hiệu lực vào đầu trang của văn bản đang mở" }),
            ]),
        button("Sửa", () => edit({ kind: "doc", id }, "il-ma")),
        button(retired ? "Dùng lại" : "Hết hiệu lực", () => {
          isoDocs.save(store, { ...doc, hetHieuLuc: retired ? "" : now });
          done(retired ? `${doc.maHieu} đã được dùng lại.` : `Đã ghi ${doc.maHieu} hết hiệu lực từ ngày ${vnDay(now)}.`);
        }),
        removeButton("Xoá", () => {
          isoDocs.remove(store, id);
          done("Đã xoá tài liệu khỏi danh mục.");
        }),
      ),
    );
  }

  function render(): void {
    show("", "");
    const all = orderedDocs(isoDocs.list(store));
    const active = all.filter((d) => d.hetHieuLuc === "");
    const retired = all.filter((d) => d.hetHieuLuc !== "");
    body.replaceChildren(
      create("p", { className: "note", textContent: "Danh mục quy trình, biểu mẫu nội bộ của hệ thống quản lý chất lượng. Chỉ ghi thông tin kiểm soát, không chứa tệp. Cách trình bày bảng là đề xuất; cơ quan có mẫu riêng thì theo mẫu đó." }),
      create("div", { className: "rp-actions" }, button("Thêm tài liệu", () => edit({ kind: "new" }, "il-ma"), { id: "il-add" }), button("Nhập từ Excel", () => edit({ kind: "paste" }, "il-paste"), { id: "il-import" })),
      ...(editing.kind === "new" ? [docForm()] : editing.kind === "paste" ? [pasteForm()] : []),
      active.length === 0 ? create("p", { className: "note", textContent: all.length === 0 ? "Chưa có tài liệu nào." : "Không có tài liệu nào còn hiệu lực." }) : create("ul", { id: "il-list", className: "cards" }, ...active.map(card)),
      ...(retired.length > 0 ? [create("details", { open: retired.some((d) => "id" in editing && d.id === editing.id) }, create("summary", { textContent: `Hết hiệu lực (${retired.length})` }), create("ul", { className: "cards" }, ...retired.map(card)))] : []),
      ...(all.length > 0
        ? [
            create("h3", { textContent: "Danh mục tài liệu" }),
            exportButtons({ id: "il-list-export", title: "DANH MỤC TÀI LIỆU NỘI BỘ", sheet: "Danh mục", fileName: "danh-muc-tai-lieu-iso", intro: () => [`Tính đến ngày ${vnDay(today())}`], widths: [5, 11, 24, 10, 8, 10, 13, 9, 10], rows: () => listRows(all), onError: (text) => show("error", text) }),
            create("h3", { textContent: "Lịch sử sửa đổi" }),
            exportButtons({ id: "il-history-export", title: "LỊCH SỬ BAN HÀNH, SỬA ĐỔI TÀI LIỆU", sheet: "Lịch sử", fileName: "lich-su-tai-lieu-iso", widths: [5, 13, 28, 9, 11, 34], rows: () => historyRows(all), onError: (text) => show("error", text) }),
          ]
        : []),
    );
  }

  render();
  return { refresh: render };
}
