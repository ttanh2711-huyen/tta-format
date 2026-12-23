import { insertLinesAfterSelection } from "../office/insertExtras";
import { addBases, basisInsertLines, basisState, listBases, RECHECK_DAYS, removeBasis, updateBasis, type LegalBasis } from "../settings/canCu";
import { isoDay, vnDay } from "../settings/ngay";
import type { KeyValueStore } from "../settings/storage";
import type { StandardProfile } from "../standards/types";
import { button, create, errorText } from "./dom";

export interface BasisLibraryDeps {
  currentStandard: () => StandardProfile;
  store: KeyValueStore;
  /** Gọi khi kho đổi để các chỗ chọn căn cứ vẽ lại. */
  onChange: () => void;
}

const today = (): string => isoDay(new Date());

function stateText(basis: LegalBasis): { text: string; className: string } {
  const state = basisState(basis, today());
  if (state === "replaced") return { text: `Không còn dùng: ${basis.replacedBy}`, className: "error" };
  if (state === "unchecked") return { text: "Chưa ghi ngày kiểm tra hiệu lực", className: "warning" };
  if (state === "stale") return { text: `Kiểm tra hiệu lực ngày ${vnDay(basis.checkedOn)}, đã quá ${RECHECK_DAYS} ngày`, className: "warning" };
  return { text: `Kiểm tra hiệu lực ngày ${vnDay(basis.checkedOn)}`, className: "note" };
}

/** Mục "Căn cứ" của tab Soạn: kho căn cứ pháp lý do người dùng nhập, chọn rồi chèn vào văn bản. */
export function mountBasisLibrary(container: HTMLElement, deps: BasisLibraryDeps): { refresh: () => void } {
  const body = create("div", {});
  const message = create("p", { id: "bl-message" });
  message.setAttribute("role", "status");
  container.append(message, body);
  const picked = new Set<string>();
  let editing: string | undefined;
  let italic = true;

  function show(kind: "ok" | "warning" | "error" | "", text: string): void {
    message.className = kind;
    message.textContent = text;
  }

  function changed(): void {
    render();
    deps.onChange();
  }

  function addForm(): HTMLElement {
    const area = create("textarea", { id: "bl-new", rows: 3, placeholder: "Căn cứ …" });
    const day = create("input", { type: "date", id: "bl-new-day" });
    return create(
      "div",
      { className: "rg-form" },
      create("label", {}, "Căn cứ mới, mỗi dòng một căn cứ (dán nguyên văn)", area),
      create("label", {}, "Ngày bạn kiểm tra hiệu lực (nếu đã kiểm tra)", day),
      create(
        "div",
        { className: "rp-actions" },
        button(
          "Thêm vào kho",
          () => {
            const added = addBases(deps.store, area.value.split(/\r?\n/), day.value);
            if (added > 0) changed();
            show(added > 0 ? "ok" : "warning", added > 0 ? `Đã thêm ${added} căn cứ.` : "Không có căn cứ mới (ô trống hoặc đã có trong kho).");
          },
          { id: "bl-add" },
        ),
      ),
    );
  }

  function editForm(basis: LegalBasis): HTMLElement {
    const text = create("textarea", { id: "bl-edit-text", rows: 3, value: basis.text });
    const day = create("input", { type: "date", id: "bl-edit-day", value: basis.checkedOn });
    const note = create("input", { type: "text", id: "bl-edit-note", value: basis.note });
    const replaced = create("input", { type: "text", id: "bl-edit-replaced", value: basis.replacedBy ?? "", placeholder: "Ví dụ: hết hiệu lực; bị thay thế bởi …" });
    return create(
      "div",
      { className: "rg-form" },
      create("label", {}, "Nguyên văn căn cứ", text),
      create("label", {}, "Ngày kiểm tra hiệu lực", day),
      create("label", {}, "Không còn dùng vì (để trống nếu còn dùng)", replaced),
      create("label", {}, "Ghi chú (văn bản sửa đổi, bổ sung…)", note),
      create(
        "div",
        { className: "rp-actions" },
        button("Lưu", () => {
          updateBasis(deps.store, basis.id, { text: text.value, checkedOn: day.value, note: note.value, replacedBy: replaced.value });
          editing = undefined;
          changed();
          show("ok", "Đã lưu căn cứ.");
        }),
        button("Đóng", () => {
          editing = undefined;
          render();
        }),
      ),
    );
  }

  async function insertPicked(chosen: readonly LegalBasis[]): Promise<void> {
    const party = deps.currentStandard().headerKind === "dang";
    const lines = basisInsertLines(chosen.map((b) => b.text), party);
    const dead = chosen.filter((b) => basisState(b, today()) === "replaced").length;
    if (dead > 0) {
      show("error", `${dead} căn cứ đã chọn được bạn đánh dấu không còn dùng nên chưa chèn. Bỏ chọn các căn cứ đó, hoặc bấm Sửa để xoá đánh dấu nếu vẫn dùng.`);
      return;
    }
    const old = chosen.filter((b) => basisState(b, today()) !== "ok").length;
    try {
      const result = await insertLinesAfterSelection(lines, { italic: party ? false : italic });
      const warn = old > 0 ? ` ${old} căn cứ chưa kiểm tra hiệu lực hoặc kiểm tra đã lâu; hãy đối chiếu trước khi trình.` : "";
      show(result.verified && old === 0 ? "ok" : "warning", `${result.note}${warn}`);
    } catch (error) {
      show("error", `Không chèn được: ${errorText(error)}`);
    }
  }

  function render(): void {
    const list = listBases(deps.store);
    for (const id of [...picked]) if (!list.some((b) => b.id === id)) picked.delete(id);
    const party = deps.currentStandard().headerKind === "dang";
    const insert = button("Chèn căn cứ đã chọn", () => void insertPicked(list.filter((b) => picked.has(b.id))), { id: "bl-insert", disabled: picked.size === 0 });
    const upright = create("input", { type: "checkbox", id: "bl-upright", checked: !italic });
    upright.addEventListener("change", () => {
      italic = !upright.checked;
    });
    const items = create("ul", { id: "bl-list", className: "cards" });
    for (const basis of list) {
      const tick = create("input", { type: "checkbox", checked: picked.has(basis.id) });
      tick.addEventListener("change", () => {
        if (tick.checked) picked.add(basis.id);
        else picked.delete(basis.id);
        insert.disabled = picked.size === 0;
      });
      const state = stateText(basis);
      items.append(
        create(
          "li",
          {},
          create("label", {}, tick, ` ${basis.text}`),
          create("div", { className: state.className, textContent: [state.text, basis.note].filter(Boolean).join(" · ") }),
          editing === basis.id
            ? editForm(basis)
            : create(
                "div",
                { className: "rp-actions" },
                button("Đã kiểm tra hôm nay", () => {
                  updateBasis(deps.store, basis.id, { checkedOn: today() });
                  changed();
                }),
                button("Sửa", () => {
                  editing = basis.id;
                  render();
                  document.getElementById("bl-edit-text")?.focus();
                }),
                button("Xoá", () => {
                  removeBasis(deps.store, basis.id);
                  changed();
                }),
              ),
        ),
      );
    }
    body.replaceChildren(
      create("p", { className: "note", textContent: "Kho căn cứ do bạn tự nhập. Add-in không có sẵn căn cứ và không tra cứu hiệu lực, chỉ nhắc khi chưa kiểm tra hoặc đã quá lâu. Khi kiểm tra văn bản, căn cứ trong văn bản được đối chiếu với kho theo số hiệu. Kho đi kèm khi xuất cấu hình." }),
      ...(list.length === 0
        ? [create("p", { className: "note", textContent: "Kho còn trống; thêm căn cứ đầu tiên bên dưới." })]
        : [
            items,
            ...(party ? [] : [create("label", {}, upright, " Chữ đứng (báo cáo, tờ trình, kế hoạch); bỏ chọn là chữ nghiêng (nghị quyết, quyết định)")]),
            create("div", { className: "rp-actions" }, insert),
            create("p", { className: "note", textContent: "Đặt con trỏ ở đoạn ngay trên chỗ cần chèn; mỗi căn cứ thành một đoạn mới, dấu cuối dòng đặt theo chuẩn." }),
          ]),
      addForm(),
    );
  }

  render();
  return {
    refresh: () => {
      show("", "");
      render();
    },
  };
}

/** Chọn căn cứ từ kho để thêm vào một ô nhập nhiều dòng (tạo quyết định, khối đầu văn bản Đảng). */
export function basisPicker(store: KeyValueStore, textarea: HTMLTextAreaElement): HTMLElement {
  const list = listBases(store).filter((basis) => basisState(basis, today()) !== "replaced");
  if (list.length === 0) return create("p", { className: "note", textContent: "Căn cứ hay dùng có thể lưu ở tab Soạn, mục Căn cứ, rồi chọn lại ở đây." });
  const select = create("select", { id: `${textarea.id}-pick` });
  select.setAttribute("aria-label", "Chọn căn cứ từ kho");
  select.append(create("option", { value: "", textContent: "Thêm căn cứ từ kho…" }));
  for (const basis of list) select.append(create("option", { value: basis.id, textContent: `${basisState(basis, today()) === "ok" ? "" : "(cần kiểm tra hiệu lực) "}${basis.text}` }));
  select.addEventListener("change", () => {
    const basis = list.find((b) => b.id === select.value);
    select.value = "";
    if (!basis) return;
    const lines = textarea.value.split(/\r?\n/).map((line) => line.trim());
    if (lines.some((line) => line.replace(/[;.,]+$/u, "").toLowerCase() === basis.text.toLowerCase())) return;
    textarea.value = [...lines.filter((line) => line !== ""), basis.text].join("\n");
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return create("div", { className: "basis-picker" }, select);
}
