import { formatBody, isFormatBodySupported, StyleMissingError, type FormatBodyOptions, type FormatScope } from "../office/formatBody";
import { installStyles } from "../office/installStyles";
import { applyTableLayout, isTableLayoutSupported } from "../office/tableLayout";
import type { StyleSpec } from "../ooxml/styleSpecs";
import type { StandardProfile } from "../standards/types";

function create<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  Object.assign(element, props);
  element.append(...children);
  return element;
}

/**
 * Bảng "Định dạng nội dung" (T6): áp style của chuẩn đang chọn lên văn bản có sẵn, cho phần đang tô đen hoặc cả văn bản.
 * Tài liệu chưa có bộ style thì tự cài trước.
 */
export interface FormatPanelDeps {
  currentStandard: () => StandardProfile;
  /** Cách xử lý định dạng cục bộ, lấy từ nhóm "Hành vi" của tuỳ chọn nhanh. */
  behavior: () => Pick<FormatBodyOptions, "localFormatting">;
  styleSpecs: () => StyleSpec[];
}

/** Trình bày bảng dữ liệu: lặp hàng tiêu đề, canh phải cột số, không cắt đôi hàng. */
function mountTableLayout(container: HTMLElement): void {
  const box = (id: string, text: string): { input: HTMLInputElement; label: HTMLLabelElement } => {
    const input = create("input", { type: "checkbox", id, checked: true });
    return { input, label: create("label", {}, input, ` ${text}`) };
  };
  const header = box("tl-header", "Hàng tiêu đề đậm, canh giữa, lặp lại khi sang trang");
  const numbers = box("tl-numbers", "Canh phải các cột số lượng");
  const keepRows = box("tl-keep", "Không cắt đôi hàng khi sang trang");
  const apply = create("button", { id: "tl-apply", type: "button", textContent: "Trình bày các bảng dữ liệu" });
  const message = create("p", { id: "tl-message" });
  message.setAttribute("role", "status");
  container.append(
    create("h2", { textContent: "Trình bày bảng" }),
    create("p", { className: "note", textContent: "Áp cho mọi bảng có viền, không đụng bảng khối đầu, khối cuối. Đây là cách trình bày cho dễ đọc, không phải quy định thể thức. \"Không cắt đôi hàng\" đặt vào kiểu bảng nên mọi bảng cùng kiểu trong tài liệu này đổi theo." }),
    header.label,
    numbers.label,
    keepRows.label,
    create("div", { className: "rp-actions" }, apply),
    message,
  );
  const show = (kind: "ok" | "warning" | "error", text: string): void => {
    message.className = kind;
    message.textContent = text;
  };
  if (!isTableLayoutSupported()) {
    apply.disabled = true;
    show("error", "Trình bày bảng cần Word 2016 trở lên.");
    return;
  }
  apply.addEventListener("click", () => {
    const options = { header: header.input.checked, numbers: numbers.input.checked, keepRows: keepRows.input.checked };
    if (!options.header && !options.numbers && !options.keepRows) {
      show("warning", "Hãy chọn ít nhất một việc.");
      return;
    }
    apply.disabled = true;
    applyTableLayout(options)
      .then((result) => show(result.kind, result.text))
      .catch((error: unknown) => show("error", `Không trình bày được bảng: ${error instanceof Error ? error.message : String(error)}`))
      .finally(() => (apply.disabled = false));
  });
}

export function mountFormatPanel(container: HTMLElement, deps: FormatPanelDeps): void {
  const applySelection = create("button", { id: "fb-selection", type: "button", textContent: "Định dạng phần tô đen", className: "btn-primary", title: "Bôi đen các đoạn cần định dạng trong văn bản rồi bấm" });
  const applyDocument = create("button", { id: "fb-apply", type: "button", textContent: "Định dạng cả văn bản" });
  const buttons = [applySelection, applyDocument];
  const message = create("p", { id: "fb-message" });
  message.setAttribute("role", "status");

  container.append(
    create("h2", { textContent: "Định dạng nội dung" }),
    create("p", {
      className: "note",
      textContent:
        "Nhận ra chương, mục, điều, khoản, điểm, thân bài rồi áp style của chuẩn đang chọn. Phần tô đen: đưa phông, cỡ chữ, căn lề, thụt dòng, giãn đoạn, giãn dòng về đúng chuẩn, kể cả đoạn đã có style chuẩn; giữ chữ đậm, nghiêng trong đoạn. Cả văn bản: chỉ áp cho đoạn chưa dùng style chuẩn. Luôn bỏ qua đoạn trống, trong bảng, tiêu đề Heading và danh sách tự động. Chưa có bộ style thì add-in tự cài.",
    }),
    create("div", { className: "rp-actions" }, ...buttons),
    message,
  );

  mountTableLayout(container);

  function show(kind: "ok" | "warning" | "error", text: string): void {
    message.className = kind;
    message.textContent = text;
  }

  if (!isFormatBodySupported()) {
    for (const button of buttons) button.disabled = true;
    show("error", "Định dạng nội dung cần Word 2016 trở lên. Hãy cập nhật Word rồi mở lại.");
    return;
  }

  async function onApply(scope: FormatScope): Promise<void> {
    for (const button of buttons) button.disabled = true;
    show("ok", "Đang định dạng…");
    const options = { ...deps.behavior(), scope, specs: deps.styleSpecs() };
    try {
      let installed = "";
      const result = await formatBody(deps.currentStandard(), options).catch(async (error: unknown) => {
        if (!(error instanceof StyleMissingError)) throw error;
        show("ok", "Tài liệu chưa có bộ style của chuẩn; đang cài…");
        await installStyles(options.specs);
        installed = "Đã cài bộ style của chuẩn. ";
        return formatBody(deps.currentStandard(), options);
      });
      show(result.summary.kind, installed + result.summary.text);
    } catch (error) {
      show("error", `Không định dạng được: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      for (const button of buttons) button.disabled = false;
    }
  }

  applySelection.addEventListener("click", () => void onApply("selection"));
  applyDocument.addEventListener("click", () => void onApply("document"));
}
