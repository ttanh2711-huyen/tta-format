import { fitSteps } from "../checker/fitPage";
import { fitToOnePage, isFitPageSupported } from "../office/fitPage";
import { describeSnapshot, restoreSnapshot, type DocumentSnapshot } from "../office/snapshot";
import type { StandardProfile } from "../standards/types";
import { button, create, errorText, messageLine } from "./dom";

/** Mục "Vừa 1 trang": thu gọn văn bản tràn sang trang thứ hai trong giới hạn của chuẩn đang chọn. */
export function mountFitPagePanel(container: HTMLElement, deps: { currentStandard: () => StandardProfile }): { refresh: () => void } {
  const message = messageLine("fp-message");
  const list = create("ol", { id: "fp-steps" });
  let undo: DocumentSnapshot | null = null;

  const run = button("Thu gọn cho vừa 1 trang", () => void fit(), { id: "fp-run" });
  const undoButton = button("Hoàn tác", () => void restore(), { id: "fp-undo", hidden: true });

  async function fit(): Promise<void> {
    run.disabled = true;
    message.show("", "Đang thử từng bước…");
    try {
      if (!isFitPageSupported()) throw new Error("Bản Word này chưa đếm được số trang (cần Microsoft 365 bản 2502 trở lên trên Windows hoặc Mac).");
      const result = await fitToOnePage(deps.currentStandard());
      if (result.kind === "already") message.show("ok", "Văn bản đang vừa một trang, không đổi gì.");
      else if (result.kind === "tooLong") message.show("warning", `Văn bản dài ${result.pages} trang. Chức năng này chỉ thu văn bản tràn sang trang thứ hai.`);
      else if (result.kind === "failed") {
        const rest = result.problems.length > 0 ? ` Khôi phục còn khác: ${result.problems.join("; ")}.` : " Văn bản được giữ như trước khi bấm.";
        message.show("warning", `Đã thử hết mức chuẩn cho phép mà vẫn còn 2 trang: cần rút bớt chữ.${rest}`);
      } else {
        undo = result.snapshot;
        undoButton.hidden = false;
        message.show("ok", `Còn 1 trang. Đã làm: ${result.steps.join("; ")}. Có ${describeSnapshot(result.snapshot)} để hoàn tác.`);
      }
    } catch (error) {
      message.show("error", `Không làm được: ${errorText(error)}`);
    } finally {
      run.disabled = false;
    }
  }

  async function restore(): Promise<void> {
    if (!undo) return;
    try {
      const { problems } = await restoreSnapshot(undo);
      undo = null;
      undoButton.hidden = true;
      message.show(problems.length > 0 ? "warning" : "ok", problems.length > 0 ? `Đã khôi phục nhưng còn khác: ${problems.join("; ")}.` : "Đã khôi phục văn bản về trước khi thu gọn.");
    } catch (error) {
      message.show("error", `Không khôi phục được: ${errorText(error)}`);
    }
  }

  container.append(
    create("p", { className: "note", textContent: "Dùng khi văn bản chỉ tràn sang trang thứ hai. Add-in thử từng bước dưới đây, dừng ngay khi còn một trang; không bước nào xuống dưới mức tối thiểu của chuẩn." }),
    list,
    create("div", { className: "rp-actions" }, run, undoButton),
    message.element,
  );
  const refresh = (): void => {
    list.replaceChildren(...fitSteps(deps.currentStandard()).map((step) => create("li", { textContent: step.label })));
    message.show("", "");
  };
  refresh();
  return { refresh };
}
