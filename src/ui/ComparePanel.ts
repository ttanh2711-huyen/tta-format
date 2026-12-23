import { CHANGE_LABELS, changeRows, compareDocuments, textParagraphs, type Change, type ChangeKind, type TextParagraph } from "../compare/soSanh";
import { clearHighlights, highlightChanges } from "../office/highlight";
import { selectParagraph } from "../office/readDocument";
import { readOpenText } from "../office/readText";
import { isUnzipSupported, readDocxXml } from "../ooxml/unzip";
import { extractDocModel } from "../rules/docModel";
import { button, create, errorText } from "./dom";
import { exportButtons } from "./exportTable";

export interface ComparePanelDeps {
  /** Đọc chữ của văn bản đang mở; bỏ trống thì đọc từ Word. */
  readOpen?: () => Promise<TextParagraph[]>;
}

interface Original {
  name: string;
  paragraphs: TextParagraph[];
}

const MAX_SHOWN = 100;
const shorten = (text: string, max = 160): string => (text.length > max ? `${text.slice(0, max)}…` : text);
const countFilled = (list: readonly TextParagraph[]): number => list.filter((p) => p.text.trim() !== "").length;

/** Mục "So bản" của tab Kiểm tra: so bản gốc với bản đang mở, tô vàng phần thêm hoặc sửa, lập bảng tóm tắt thay đổi. */
export function mountComparePanel(container: HTMLElement, deps: ComparePanelDeps = {}): void {
  const readOpen = deps.readOpen ?? readOpenText;
  let original: Original | undefined;
  let changes: Change[] | undefined;
  let busy = false;
  const message = create("p", { id: "cp-message" });
  message.setAttribute("role", "status");
  const body = create("div", {});
  container.append(message, body);

  function show(kind: "ok" | "warning" | "error" | "", text: string): void {
    message.className = kind;
    message.textContent = text;
  }

  async function run(what: string, action: () => Promise<void>): Promise<void> {
    if (busy) return;
    busy = true;
    show("ok", `Đang ${what}…`);
    try {
      await action();
    } catch (error) {
      show("error", `Không ${what} được: ${errorText(error)}`);
    } finally {
      busy = false;
    }
  }

  function setOriginal(name: string, paragraphs: TextParagraph[]): void {
    if (countFilled(paragraphs) === 0) throw new Error("bản gốc không có chữ nào");
    original = { name, paragraphs };
    changes = undefined;
    render();
    show("ok", "Đã có bản gốc. Mở bản đã sửa (hoặc sửa tiếp) rồi bấm So sánh.");
  }

  const openFile = (file: File): Promise<void> =>
    run("đọc tệp", async () => {
      const xml = await readDocxXml(new Uint8Array(await file.arrayBuffer()));
      setOriginal(file.name, textParagraphs(extractDocModel({ documentXml: xml })));
    });

  const capture = (): Promise<void> =>
    run("chụp bản đang mở", async () => {
      const now = new Date();
      setOriginal(`bản đang mở, chụp lúc ${now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`, await readOpen());
    });

  const compare = (): Promise<void> =>
    run("so sánh", async () => {
      if (!original) return;
      changes = compareDocuments(original.paragraphs, await readOpen());
      render();
      show("ok", changes.length === 0 ? "Chữ của hai bản giống nhau." : "Đã so xong. Xem danh sách bên dưới trước khi tô vàng.");
    });

  const paintYellow = (): Promise<void> =>
    run("tô vàng", async () => {
      const { done, uncertain } = await highlightChanges(changes ?? []);
      const where = [...new Set(uncertain.map((change) => change.where))].slice(0, 5).join("; ");
      show(
        uncertain.length > 0 ? "warning" : "ok",
        `Đã tô vàng ${done} chỗ.${uncertain.length > 0 ? ` ${uncertain.length} đoạn có chỗ không xác định chắc được vị trí nên không tô (${where}); hãy tự tô theo bảng tóm tắt, hoặc bấm So sánh lại nếu vừa gõ thêm.` : ""}`,
      );
    });

  function changeCard(change: Change): HTMLElement {
    const text = create("div", { className: "cp-text" });
    if (change.kind === "bo" || change.kind === "chuyen") text.append(shorten(change.before));
    else {
      let at = 0;
      for (const { start, end } of change.spans) {
        text.append(change.after.slice(at, start), create("mark", { textContent: change.after.slice(start, end) }));
        at = end;
      }
      text.append(change.after.slice(at));
    }
    const removed = change.kind === "sua" && change.removed.length > 0 ? [create("div", { className: "note", textContent: `Đã bỏ: ${shorten(change.removed.join("; "))}` })] : [];
    const index = change.index;
    const jump = index === undefined ? [] : [button("Tới chỗ này", () => void run("tới chỗ này", async () => show((await selectParagraph(index)) ? "" : "warning", "Không còn đoạn này; hãy bấm So sánh lại.")))];
    const card = create("li", {}, create("strong", { textContent: `${CHANGE_LABELS[change.kind]} · ${change.where}` }), text, ...removed, ...jump);
    card.dataset.kind = change.kind;
    return card;
  }

  function results(): HTMLElement[] {
    if (!changes || changes.length === 0) return [];
    const list = changes;
    const counts = (Object.keys(CHANGE_LABELS) as ChangeKind[]).map((kind) => ({ kind, count: list.filter((change) => change.kind === kind).length })).filter(({ count }) => count > 0);
    const spans = list.reduce((sum, change) => sum + change.spans.length, 0);
    return [
      create("p", { id: "cp-summary" }, create("strong", { textContent: `${list.length} thay đổi: ${counts.map(({ kind, count }) => `${count} ${CHANGE_LABELS[kind].toLowerCase()}`).join(", ")}.` })),
      create("div", { className: "rp-actions" }, button("Tô vàng phần thêm, sửa", () => void paintYellow(), { id: "cp-highlight", disabled: spans === 0 })),
      exportButtons({
        id: "cp",
        title: "BẢNG TÓM TẮT THAY ĐỔI",
        intro: () => [`Bản gốc: ${original?.name ?? ""}`, "Chỉ so phần chữ của thân văn bản; định dạng, đầu trang và chân trang không so."],
        sheet: "Thay đổi",
        fileName: "bang-tom-tat-thay-doi",
        rows: () => changeRows(list),
        landscape: true,
        onError: (text) => show("error", text),
      }),
      create("ol", { id: "cp-list", className: "cards" }, ...list.slice(0, MAX_SHOWN).map(changeCard)),
      ...(list.length > MAX_SHOWN ? [create("p", { className: "note", textContent: `Chỉ hiện ${MAX_SHOWN} thay đổi đầu; bảng tóm tắt có đủ ${list.length}.` })] : []),
    ];
  }

  function render(): void {
    const file = create("input", { type: "file", id: "cp-file", accept: ".docx,.docm,.dotx", hidden: true });
    file.addEventListener("change", () => {
      const chosen = file.files?.[0];
      if (chosen) void openFile(chosen);
    });
    body.replaceChildren(
      create("p", { className: "note", textContent: "Chọn tệp gốc rồi so với văn bản đang mở; hoặc chụp bản đang mở trước khi sửa, sửa xong thì so. Tệp chỉ được đọc trên máy này; bản chụp mất khi đóng bảng add-in." }),
      file,
      ...(isUnzipSupported() ? [] : [create("p", { className: "warning", textContent: "Bản Word này không đọc được tệp trong add-in; hãy dùng cách chụp bản đang mở." })]),
      create("div", { className: "rp-actions" }, button("Chọn tệp gốc (.docx)", () => file.click(), { id: "cp-choose", disabled: !isUnzipSupported() }), button("Chụp bản đang mở làm bản gốc", () => void capture(), { id: "cp-capture" })),
      create("p", { id: "cp-original", className: original ? "ok" : "note", textContent: original ? `Bản gốc: ${original.name} (${countFilled(original.paragraphs)} đoạn có chữ).` : "Chưa có bản gốc." }),
      create("div", { className: "rp-actions" }, button("So sánh", () => void compare(), { id: "cp-compare", disabled: !original })),
      ...results(),
      create(
        "details",
        { className: "cp-more" },
        create("summary", { textContent: "Bỏ tô vàng trước khi trình" }),
        create("p", { className: "note", textContent: "Bỏ mọi màu tô nền chữ trong thân văn bản, kể cả chỗ bạn tự tô. Ctrl+Z để hoàn tác." }),
        button("Bỏ tô nền cả văn bản", () => void run("bỏ tô nền", async () => clearHighlights().then(() => show("ok", "Đã bỏ tô nền trong thân văn bản."))), { id: "cp-clear" }),
      ),
    );
  }

  render();
}
