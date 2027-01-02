import { findHeadings, type TocEntry } from "../checker/toc";
import type { CheckDocument } from "../checker/types";
import { insertToc, isTocSupported } from "../office/insertToc";
import { isReadDocumentSupported, readCheckDocument, selectParagraph } from "../office/readDocument";
import { describeSnapshot, restoreSnapshot, takeSnapshot, type DocumentSnapshot } from "../office/snapshot";
import { button, create, errorText, messageLine } from "./dom";

export interface TocPanelDeps {
  /** Bản xem trước giao diện truyền tài liệu mẫu; bỏ trống thì đọc từ Word. */
  read?: () => Promise<CheckDocument>;
}

/** Mục "Mục lục": dò đề mục, cho chọn, đặt Outline level và chèn mục lục tại con trỏ. */
export function mountTocPanel(container: HTMLElement, deps: TocPanelDeps = {}): void {
  const read = deps.read ?? readCheckDocument;
  const message = messageLine("tc-message");
  const list = create("ul", { id: "tc-list", className: "pick-list" });
  let entries: TocEntry[] = [];
  let picked = new Set<number>();
  let undo: DocumentSnapshot | null = null;
  let busy = false;

  const scanButton = button("Dò đề mục", () => void run(scan), { id: "tc-scan" });
  const insertButton = button("Chèn mục lục tại con trỏ", () => void run(insert), { id: "tc-insert", hidden: true });
  const undoButton = button("Hoàn tác", () => void run(restore), { id: "tc-undo", hidden: true });

  async function run(task: () => Promise<void>): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      await task();
    } catch (error) {
      message.show("error", `Không làm được: ${errorText(error)}`);
    } finally {
      busy = false;
    }
  }

  function render(): void {
    list.replaceChildren(
      ...entries.map((entry) => {
        const box = create("input", { type: "checkbox", checked: picked.has(entry.index) });
        box.addEventListener("change", () => {
          if (box.checked) picked.add(entry.index);
          else picked.delete(entry.index);
        });
        const level = create("select", { title: "Cấp đề mục" });
        level.setAttribute("aria-label", `Cấp của đề mục ${entry.text}`);
        for (const n of [1, 2, 3]) level.append(create("option", { value: String(n), textContent: `Cấp ${n}`, selected: n === entry.level }));
        level.addEventListener("change", () => (entry.level = Number(level.value)));
        const show = button("Xem", () => void selectParagraph(entry.index).catch((error: unknown) => message.show("warning", errorText(error))));
        const item = create("li", { className: "pick-item" }, create("label", {}, box, ` ${entry.text}`), create("div", { className: "pick-tools" }, level, show));
        item.style.marginLeft = `${(entry.level - 1) * 12}px`;
        return item;
      }),
    );
    insertButton.hidden = entries.length === 0;
  }

  async function scan(): Promise<void> {
    if (!deps.read && !isReadDocumentSupported()) throw new Error("Word chưa hỗ trợ đọc tài liệu.");
    entries = findHeadings(await read());
    picked = new Set(entries.map((entry) => entry.index));
    render();
    message.show(entries.length === 0 ? "warning" : "ok", entries.length === 0 ? "Không nhận ra đề mục nào (Phần, Chương, Mục, I., Điều, khoản in đậm)." : `Có ${entries.length} đề mục. Bỏ chọn dòng không phải đề mục, đặt con trỏ vào chỗ muốn có mục lục rồi bấm chèn.`);
  }

  async function insert(): Promise<void> {
    const chosen = entries.filter((entry) => picked.has(entry.index));
    if (chosen.length === 0) {
      message.show("warning", "Chưa chọn đề mục nào.");
      return;
    }
    if (!isTocSupported()) throw new Error("Bản Word này chưa hỗ trợ chèn mục lục.");
    const snapshot = await takeSnapshot();
    const result = await insertToc(chosen);
    undo = snapshot;
    undoButton.hidden = false;
    entries = [];
    picked.clear();
    render();
    const note = result.updated ? "" : " Nhấp vào mục lục rồi bấm F9 để Word tính số trang.";
    const problems = result.problems.length > 0 ? ` Bỏ qua: ${result.problems.join("; ")}.` : "";
    message.show(result.problems.length > 0 ? "warning" : "ok", `Đã chèn mục lục ${result.marked} đề mục; có ${describeSnapshot(snapshot)} để hoàn tác.${note}${problems}`);
  }

  async function restore(): Promise<void> {
    if (!undo) return;
    const { problems } = await restoreSnapshot(undo);
    undo = null;
    undoButton.hidden = true;
    message.show(problems.length > 0 ? "warning" : "ok", problems.length > 0 ? `Đã khôi phục nhưng còn khác: ${problems.join("; ")}.` : "Đã khôi phục văn bản về trước khi chèn mục lục.");
  }

  container.append(
    create("p", { className: "note", textContent: "Lập mục lục cho văn bản dài (đề án, quy chế, kế hoạch). Mục lục không phải thành phần thể thức bắt buộc; các đề mục được đặt Outline level, chữ và định dạng giữ nguyên." }),
    create("div", { className: "rp-actions" }, scanButton, insertButton, undoButton),
    message.element,
    list,
  );
}
