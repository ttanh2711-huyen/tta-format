import { CLEANUP_LABEL, planCleanup, type CleanupItem, type CleanupKind } from "../checker/cleanup";
import type { CheckDocument } from "../checker/types";
import { applyCleanup } from "../office/applyCleanup";
import { isReadDocumentSupported, readCheckDocument, selectParagraph } from "../office/readDocument";
import { describeSnapshot, restoreSnapshot, takeSnapshot, type DocumentSnapshot } from "../office/snapshot";
import type { KeyValueStore } from "../settings/storage";
import { saveToneChoice, toneChoice, type ToneChoice } from "../settings/toneStyle";
import type { StandardProfile } from "../standards/types";
import { button, choice, create, errorText, messageLine } from "./dom";

export interface CleanupPanelDeps {
  currentStandard: () => StandardProfile;
  store: KeyValueStore;
  /** Bản xem trước giao diện truyền tài liệu mẫu; bỏ trống thì đọc từ Word. */
  read?: () => Promise<CheckDocument>;
}

const TONES: ReadonlyArray<readonly [ToneChoice, string]> = [
  ["auto", "Theo kiểu dùng nhiều hơn trong văn bản"],
  ["old", "hòa, ủy, thủy"],
  ["new", "hoà, uỷ, thuỷ"],
];

/**
 * Mục "Dọn văn bản" của tab Kiểm tra: rà chữ phông cũ và lỗi của văn bản dán, cho xem từng chỗ trước, sau; chỉ sửa chỗ
 * được chọn; hoàn tác được.
 */
export function mountCleanupPanel(container: HTMLElement, deps: CleanupPanelDeps): { refresh: () => void } {
  const read = deps.read ?? readCheckDocument;
  const message = messageLine("cl-message");
  const list = create("div", { id: "cl-list" });
  let items: CleanupItem[] = [];
  let picked = new Set<string>();
  let undo: DocumentSnapshot | null = null;
  let busy = false;

  const key = (item: CleanupItem): string => `${item.id}\n${item.end}\n${item.before}\n${item.after}`;

  const scanButton = button("Rà văn bản", () => void run(scan), { id: "cl-scan" });
  const applyButton = button("Áp dụng chỗ đã chọn", () => void run(apply), { id: "cl-apply", hidden: true });
  const undoButton = button("Hoàn tác", () => void run(restore), { id: "cl-undo", hidden: true });
  const toneBox = create("div");

  async function run(task: () => Promise<void>): Promise<void> {
    if (busy) return;
    busy = true;
    for (const b of [scanButton, applyButton, undoButton]) b.disabled = true;
    try {
      if (!deps.read && !isReadDocumentSupported()) throw new Error("Word chưa hỗ trợ đọc tài liệu.");
      await task();
    } catch (error) {
      message.show("error", `Không làm được: ${errorText(error)}`);
    } finally {
      busy = false;
      for (const b of [scanButton, applyButton, undoButton]) b.disabled = false;
    }
  }

  function render(): void {
    const kinds = Object.keys(CLEANUP_LABEL) as CleanupKind[];
    list.replaceChildren(
      ...kinds.flatMap((kind) => {
        const group = items.filter((item) => item.kind === kind);
        if (group.length === 0) return [];
        const boxes = group.map((item) => {
          const box = create("input", { type: "checkbox", checked: picked.has(item.id) });
          box.addEventListener("change", () => {
            if (box.checked) picked.add(item.id);
            else picked.delete(item.id);
            count();
          });
          return { item, box };
        });
        const all = button("Chọn/bỏ cả nhóm", () => {
          const check = boxes.some(({ box }) => !box.checked);
          for (const { item, box } of boxes) {
            box.checked = check;
            if (check) picked.add(item.id);
            else picked.delete(item.id);
          }
          count();
        });
        const rows = boxes.map(({ item, box }) =>
          create(
            "li",
            { className: "pick-item" },
            create("label", {}, box, ` Đoạn ${item.index + 1}`),
            create("div", { className: "cl-before", textContent: item.before }),
            create("div", { className: "cl-after" }, "→ ", create("strong", { textContent: item.after })),
            button("Xem", () => void selectParagraph(item.index).catch((error: unknown) => message.show("warning", errorText(error)))),
          ),
        );
        return [create("div", { className: "hf-box" }, create("p", {}, create("strong", { textContent: `${CLEANUP_LABEL[kind]} (${group.length})` })), all, create("ul", { className: "pick-list" }, ...rows))];
      }),
    );
    count();
  }

  function count(): void {
    applyButton.hidden = items.length === 0;
    applyButton.textContent = `Áp dụng ${picked.size} chỗ đã chọn`;
  }

  async function scan(): Promise<void> {
    items = planCleanup(await read(), deps.currentStandard());
    picked = new Set(items.map((item) => item.id));
    render();
    message.show(items.length === 0 ? "ok" : "warning", items.length === 0 ? "Không thấy chỗ nào cần dọn trong thân văn bản." : `Có ${items.length} chỗ đề xuất. Xem từng chỗ, bỏ chọn chỗ không đúng rồi bấm áp dụng.`);
  }

  async function apply(): Promise<void> {
    if (picked.size === 0) {
      message.show("warning", "Chưa chọn chỗ nào.");
      return;
    }
    // Rà lại ngay trước khi sửa: văn bản có thể đã được gõ thêm sau lúc xem danh sách.
    const wanted = new Set(items.filter((item) => picked.has(item.id)).map(key));
    const fresh = planCleanup(await read(), deps.currentStandard());
    const chosen = fresh.filter((item) => wanted.has(key(item)));
    if (chosen.length !== wanted.size) {
      items = fresh;
      picked = new Set(chosen.map((item) => item.id));
      render();
      message.show("warning", "Văn bản đã thay đổi sau lúc rà. Danh sách vừa được cập nhật, chưa sửa gì: xem lại rồi bấm áp dụng.");
      return;
    }
    const snapshot = await takeSnapshot();
    const result = await applyCleanup(chosen);
    undo = snapshot;
    undoButton.hidden = false;
    items = [];
    picked.clear();
    render();
    const skipped = result.skipped.length > 0 ? ` Chưa làm được: ${result.skipped.join("; ")}.` : "";
    message.show(result.skipped.length > 0 ? "warning" : "ok", `Đã sửa ${result.applied} chỗ; có ${describeSnapshot(snapshot)} để hoàn tác.${skipped} Bấm "Rà văn bản" lần nữa để xem còn gì.`);
  }

  async function restore(): Promise<void> {
    if (!undo) return;
    const { problems } = await restoreSnapshot(undo);
    undo = null;
    undoButton.hidden = true;
    items = [];
    picked.clear();
    render();
    message.show(problems.length > 0 ? "warning" : "ok", problems.length > 0 ? `Đã khôi phục nhưng còn khác: ${problems.join("; ")}.` : "Đã khôi phục văn bản về trước khi dọn.");
  }

  container.append(
    create("p", {
      className: "note",
      textContent: "Chuyển chữ phông cũ (.VnTime, VNI) sang Unicode và dọn lỗi của văn bản dán: câu bị ngắt dòng, dòng trống, dấu cách thừa. Add-in chỉ đề xuất; đọc từng chỗ trước khi áp dụng. Chưa xét đầu trang, chân trang và hộp chữ.",
    }),
    create("div", { className: "rp-actions" }, scanButton, applyButton, undoButton),
    message.element,
    list,
    toneBox,
  );

  const refresh = (): void => {
    items = [];
    picked.clear();
    list.replaceChildren();
    applyButton.hidden = true;
    message.show("", "");
    toneBox.replaceChildren(choice("Kiểu đặt dấu thanh khi Kiểm tra văn bản", "cl-tone", TONES, toneChoice(deps.store), (value) => saveToneChoice(deps.store, value)));
  };
  refresh();
  return { refresh };
}
