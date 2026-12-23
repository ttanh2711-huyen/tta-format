import { buildAllCopies, buildCopy, checkTemplate, parseList, type MergeList, type TemplateCheck } from "../hangLoat/tronThu";
import { readOpenParts } from "../office/readFile";
import { isUnzipSupported } from "../ooxml/unzip";
import { toBase64, type ZipEntry } from "../ooxml/zipStore";
import { button, choice, create, errorText, messageLine } from "./dom";

export interface HangLoatDeps {
  /** Đọc các phần của văn bản đang mở; bỏ trống thì đọc từ Word. */
  readParts?: () => Promise<ZipEntry[]>;
}

const MAX_TOTAL_BYTES = 200 * 1024 * 1024;

/** Mục "Hàng loạt": từ văn bản đang mở và danh sách dán từ Excel, tạo mỗi dòng một văn bản. */
export function mountHangLoatPanel(container: HTMLElement, deps: HangLoatDeps = {}): { setList: (text: string) => void } {
  const readParts = deps.readParts ?? readOpenParts;
  const { element: message, show } = messageLine("hl-message");
  let text = "";
  let list: MergeList | undefined;
  let nameField = "";
  let ready: { parts: ZipEntry[]; check: TemplateCheck } | undefined;
  let busy = false;
  let url = "";

  const area = create("textarea", { id: "hl-list", rows: 5, placeholder: "Dán danh sách từ Excel, dòng đầu là tên cột. Ví dụ: Tên xã, Người nhận, Thời hạn" });
  const fields = create("div", {});
  const result = create("div", {});
  container.append(
    create("p", { className: "note", textContent: "Dùng văn bản đang mở làm mẫu: chỗ nào thay đổi theo từng nơi nhận thì chèn trường như {{Tên xã}}. Mỗi dòng của danh sách thành một văn bản riêng. Văn bản đang mở không bị sửa ngoài các trường bạn chèn; số văn bản không tự cấp." }),
    message,
    create("h3", { textContent: "1. Danh sách" }),
    area,
    fields,
    result,
  );

  async function run(what: string, action: () => Promise<void>): Promise<void> {
    if (busy) return;
    busy = true;
    show("ok", `Đang ${what}…`);
    try {
      await action();
    } catch (error) {
      show("error", `Không ${what} được: ${errorText(error)}.`);
    } finally {
      busy = false;
    }
  }

  const insertField = (name: string): Promise<void> =>
    run("chèn trường", async () => {
      await Word.run(async (context) => {
        context.document.getSelection().insertText(`{{${name}}}`, "End");
        await context.sync();
      });
      forget();
      show("ok", `Đã chèn {{${name}}} tại con trỏ.`);
    });

  /** Mẫu hoặc danh sách vừa đổi: kết quả kiểm tra cũ không còn đúng. */
  function forget(): void {
    ready = undefined;
    if (url !== "") URL.revokeObjectURL(url);
    url = "";
    result.replaceChildren();
  }

  const checkNow = (): Promise<void> =>
    run("kiểm tra mẫu", async () => {
      if (!list) return;
      const parts = await readParts();
      forget();
      ready = { parts, check: checkTemplate(parts, list) };
      renderResult(ready, list);
      const { used, unknown } = ready.check;
      if (used.length === 0 && unknown.length === 0) show("error", "Mẫu chưa có trường nào. Đặt con trỏ vào chỗ cần thay rồi bấm tên cột ở bước 2.");
      else if (unknown.length > 0) show("error", `Danh sách không có cột ${unknown.map((name) => `"${name}"`).join(", ")}. Hãy sửa tên trường trong mẫu hoặc thêm cột, rồi kiểm tra lại.`);
      else show("ok", "Mẫu và danh sách khớp nhau.");
    });

  function renderResult({ parts, check }: { parts: ZipEntry[]; check: TemplateCheck }, data: MergeList): void {
    if (check.used.length === 0 || check.unknown.length > 0) return;
    const count = data.rows.length;
    const tooBig = parts.reduce((sum, part) => sum + part.data.length, 0) * count > MAX_TOTAL_BYTES;
    const link = create("a", { id: "hl-download", textContent: "Tải tệp .zip", download: `hang-loat-${count}-van-ban.zip`, hidden: true });
    const blanks = check.blanks;
    result.replaceChildren(
      ...(check.unused.length > 0 ? [create("p", { className: "note", textContent: `Cột không dùng trong mẫu: ${check.unused.join(", ")}.` })] : []),
      ...(blanks.length > 0
        ? [create("p", { className: "warning", textContent: `${blanks.length} ô trống (${blanks.slice(0, 5).map(({ row, field }) => `dòng ${row}: ${field}`).join("; ")}${blanks.length > 5 ? "…" : ""}). Chỗ đó ghi "[… tên cột]" để bạn điền.` })]
        : []),
      ...(tooBig ? [create("p", { className: "error", textContent: "Mẫu có ảnh lớn hoặc danh sách quá dài nên tổng dung lượng vượt mức add-in tạo được. Hãy chia nhỏ danh sách." })] : []),
      create(
        "div",
        { className: "rg-form" },
        choice("Đặt tên tệp theo cột", "hl-name", data.fields.map((name) => [name, name] as const), nameField, (v) => {
          nameField = v;
          link.hidden = true;
        }),
      ),
      create(
        "div",
        { className: "rp-actions" },
        button(
          "Mở thử văn bản đầu tiên",
          () =>
            void run("mở văn bản", async () => {
              const base64 = toBase64(buildCopy(parts, data, 0));
              await Word.run(async (context) => {
                context.application.createDocument(base64).open();
                await context.sync();
              });
              show("ok", "Đã mở văn bản đầu tiên trong cửa sổ mới.");
            }),
          { id: "hl-preview", disabled: tooBig },
        ),
        button(
          `Tạo ${count} văn bản`,
          () =>
            void run("tạo văn bản", async () => {
              const zip = buildAllCopies(parts, data, nameField);
              if (url !== "") URL.revokeObjectURL(url);
              url = URL.createObjectURL(new Blob([zip.buffer as ArrayBuffer], { type: "application/zip" }));
              link.href = url;
              link.hidden = false;
              show("ok", `Đã tạo ${count} văn bản. Bấm "Tải tệp .zip" rồi giải nén. Nên mở vài tệp xem lại trước khi ký, gửi.`);
              await Promise.resolve();
            }),
          { id: "hl-create", disabled: tooBig },
        ),
        link,
      ),
    );
  }

  function readList(): void {
    forget();
    const parsed = text.trim() === "" ? undefined : parseList(text);
    list = parsed && !("error" in parsed) ? parsed : undefined;
    if (!parsed) {
      show("", "");
      fields.replaceChildren();
      return;
    }
    if ("error" in parsed) {
      show("error", parsed.error);
      fields.replaceChildren();
      return;
    }
    show("ok", `Danh sách có ${parsed.rows.length} dòng, ${parsed.fields.length} cột.`);
    if (!parsed.fields.includes(nameField)) nameField = parsed.fields[0];
    fields.replaceChildren(
      create("h3", { textContent: "2. Chèn trường vào mẫu" }),
      create("p", { className: "note", textContent: "Đặt con trỏ trong văn bản rồi bấm tên cột. Gõ tay {{Tên cột}} cũng được." }),
      create("div", { className: "rp-actions", id: "hl-fields" }, ...parsed.fields.map((name) => button(name, () => void insertField(name)))),
      create("h3", { textContent: "3. Kiểm tra rồi tạo" }),
      create("div", { className: "rp-actions" }, button("Kiểm tra mẫu", () => void checkNow(), { id: "hl-check", disabled: !isUnzipSupported() })),
      ...(isUnzipSupported() ? [] : [create("p", { className: "warning", textContent: "Bản Word này không giải nén được tệp trong add-in nên không tạo hàng loạt được; cần Microsoft 365." })]),
    );
  }

  area.addEventListener("input", () => {
    text = area.value;
    readList();
  });
  return {
    setList: (value) => {
      area.value = value;
      text = value;
      readList();
    },
  };
}
