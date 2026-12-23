import { emptySheet, fillFromCheck, RESULT_LABELS, SHEET_ITEMS, sheetRows, sheetSummary, type SheetResult } from "../checker/reviewSheet";
import type { RuleOptions } from "../checker/ruleSets";
import type { CheckDocument, Issue } from "../checker/types";
import { reviewDocument } from "../office/fixAll";
import type { StandardProfile } from "../standards/types";
import { button, create, errorText } from "./dom";
import { exportButtons } from "./exportTable";

export interface ReviewSheetDeps {
  currentStandard: () => StandardProfile;
  ruleOptions: () => RuleOptions;
  /** Đọc và kiểm tra văn bản; bỏ trống thì đọc từ Word. */
  review?: (profile: StandardProfile) => Promise<{ doc: CheckDocument; issues: Issue[] }>;
}

/** Mục "Phiếu trình" của tab Kiểm tra: 11 mục cần tự kiểm trước khi trình, mở thành bảng Word để kèm hồ sơ. */
export function mountReviewSheet(container: HTMLElement, deps: ReviewSheetDeps): { refresh: () => void } {
  let sheet = emptySheet();
  let name = "";
  const body = create("div", {});
  const message = create("p", { id: "rs-message" });
  message.setAttribute("role", "status");
  container.append(message, body);

  function show(kind: "ok" | "warning" | "error" | "", text: string): void {
    message.className = kind;
    message.textContent = text;
  }

  async function autofill(trigger: HTMLButtonElement): Promise<void> {
    trigger.disabled = true;
    show("ok", "Đang đọc văn bản…");
    try {
      const profile = deps.currentStandard();
      const { doc, issues } = await (deps.review ? deps.review(profile) : reviewDocument(profile, deps.ruleOptions()));
      sheet = fillFromCheck(sheet, issues, doc);
      render();
      show("ok", "Đã điền mục 5, 8, 9, 11; mục 1, 4, 6 chỉ ghi khi thấy chỗ chưa đạt. Các mục còn lại bạn tự kiểm.");
    } catch (error) {
      show("error", `Không đọc được văn bản: ${errorText(error)}`);
    } finally {
      trigger.disabled = false;
    }
  }

  function render(): void {
    const title = create("input", { type: "text", id: "rs-name", value: name, placeholder: "Ví dụ: Tờ trình số …/TTr-… về …" });
    title.addEventListener("input", () => (name = title.value));
    const status = create("p", { id: "rs-summary" });
    const paint = (): void => {
      const { open, failed } = sheetSummary(sheet);
      status.className = failed > 0 ? "error" : open > 0 ? "warning" : "ok";
      status.textContent = failed > 0 || open > 0 ? `Còn ${failed} mục chưa đạt, ${open} mục chưa xem.` : "Đã kiểm đủ 11 mục.";
    };
    const list = create("ol", { id: "rs-list", className: "cards" });
    SHEET_ITEMS.forEach((label, i) => {
      const item = sheet[i];
      const select = create("select", { id: `rs-result-${i + 1}` });
      select.setAttribute("aria-label", `Kết quả mục ${i + 1}`);
      for (const [value, text] of Object.entries(RESULT_LABELS)) select.append(create("option", { value, textContent: text, selected: value === item.result }));
      select.addEventListener("change", () => {
        item.result = select.value as SheetResult;
        paint();
      });
      const note = create("input", { type: "text", id: `rs-note-${i + 1}`, value: item.note, placeholder: "Ghi chú" });
      note.setAttribute("aria-label", `Ghi chú mục ${i + 1}`);
      note.addEventListener("input", () => (item.note = note.value));
      list.append(create("li", {}, create("div", { textContent: `${i + 1}. ${label}` }), create("div", { className: "rs-row" }, select, note)));
    });
    const fill = button("Điền từ kết quả kiểm tra", () => void autofill(fill), { id: "rs-fill" });
    const reset = button(
      "Làm phiếu mới",
      () => {
        sheet = emptySheet();
        name = "";
        render();
        show("", "");
      },
      { id: "rs-reset" },
    );
    body.replaceChildren(
      create("p", { className: "note", textContent: "Add-in điền mục 5, 8, 9, 11. Mục 1, 4, 6 (căn cứ, số liệu, phân công) chỉ ghi khi thấy chỗ chưa đạt, không tự ghi là đạt. Thẩm quyền và người ký bạn tự kiểm." }),
      create("label", {}, "Văn bản trình", title),
      create("div", { className: "rp-actions" }, fill, reset),
      status,
      list,
      exportButtons({
        id: "rs",
        title: "PHIẾU KIỂM TRƯỚC KHI TRÌNH",
        intro: () => [name.trim() === "" ? "" : `Văn bản: ${name.trim()}`, `Ngày kiểm: ${new Date().toLocaleDateString("vi-VN")}`].filter((line) => line !== ""),
        sheet: "Phiếu kiểm",
        fileName: "phieu-kiem-truoc-khi-trinh",
        rows: () => sheetRows(sheet),
        landscape: false,
        onError: (text) => show("error", text),
      }),
    );
    paint();
  }

  render();
  return { refresh: render };
}
