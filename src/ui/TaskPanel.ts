import { readTaskTables, type ReadTask } from "../checker/taskRules";
import type { CheckDocument } from "../checker/types";
import { readCheckDocument } from "../office/readDocument";
import { meetings } from "../settings/cuocHop";
import { cleanText } from "../settings/danhSach";
import { isoDay, vnDay } from "../settings/ngay";
import { addTasks, cleanTask, dueFromText, dueLabel, newTask, ordered, sourceOf, statusText, taskRows, tasks, taskStatus, taskSummary, taskDueState, validateTask, type Task } from "../settings/nhiemVu";
import type { KeyValueStore } from "../settings/storage";
import { button, choice, create, errorText, field, messageLine, removeButton } from "./dom";
import { exportButtons } from "./exportTable";

export interface TaskPanelDeps {
  store: KeyValueStore;
  /** Đọc văn bản đang mở; bỏ trống thì đọc từ Word. */
  readDoc?: () => Promise<CheckDocument>;
  onChange?: () => void;
}

const ALL = "*";

/** Số, ký hiệu của văn bản đang mở, chỉ khi đã có số. */
function numberOf(doc: CheckDocument): string {
  for (const p of doc.paragraphs.slice(0, 30)) {
    const found = /^\s*Số:?\s*(\d+\s*[/-]\s*\S+)/iu.exec(p.resolved.text);
    if (found) return cleanText(found[1]);
  }
  return "";
}

/** Mục "Nhiệm vụ": sổ theo dõi nhiệm vụ được giao, đọc được từ bảng phân công của văn bản đang mở. */
export function mountTaskPanel(container: HTMLElement, deps: TaskPanelDeps): { refresh: () => void; openMeeting: (id: string) => void } {
  const { store } = deps;
  const readDoc = deps.readDoc ?? readCheckDocument;
  const { element: message, show } = messageLine("tk-message");
  const body = create("div", {});
  container.append(message, body);
  let editing = "";
  let filter = ALL;
  let found: { list: ReadTask[]; picked: Set<number>; nguon: string; cuocHop: string } | undefined;
  let busy = false;

  /** Giá trị lọc: "h:" + mã cuộc họp, "n:" + tên văn bản giao, hoặc tất cả. */
  const matches = (task: Task): boolean => filter === ALL || (filter.startsWith("h:") ? task.cuocHop === filter.slice(2) : sourceOf(task) === filter.slice(2));
  const today = (): string => isoDay(new Date());
  const meetingName = (id: string): string => meetings.list(store).find((m) => m.id === id)?.ten ?? "";

  function done(text: string): void {
    editing = "";
    render();
    deps.onChange?.();
    show("ok", text);
  }

  const meetingChoice = (id: string, value: string, onPick: (v: string) => void): HTMLElement[] => {
    const list = meetings.list(store);
    return list.length === 0 ? [] : [choice("Thuộc cuộc họp (nếu có)", id, [["", "Không"], ...list.map((m) => [m.id, `${m.ten}${m.ngay === "" ? "" : ` (${vnDay(m.ngay)})`}`] as const)], value, onPick)];
  };

  function form(task?: Task): HTMLElement {
    const value: Task = task ? { ...task } : { ...newTask(), cuocHop: filter.startsWith("h:") ? filter.slice(2) : "", nguon: filter.startsWith("n:") && filter !== `n:${sourceOf(newTask())}` ? filter.slice(2) : "" };
    const problem = create("p", { className: "error" });
    problem.setAttribute("role", "alert");
    const finished = field("Ngày hoàn thành", { id: "tk-ngayXong", type: "date", value: value.ngayXong }, (v) => (value.ngayXong = v));
    const check = create("input", { type: "checkbox", id: "tk-xong", checked: value.xong });
    finished.hidden = !value.xong;
    check.addEventListener("change", () => {
      value.xong = check.checked;
      value.ngayXong = value.xong ? value.ngayXong || today() : "";
      const input = finished.querySelector("input");
      if (input) input.value = value.ngayXong;
      finished.hidden = !value.xong;
    });
    return create(
      "div",
      { className: "rg-form" },
      field("Nhiệm vụ", { id: "tk-noiDung", value: value.noiDung }, (v) => (value.noiDung = v)),
      field("Văn bản giao", { id: "tk-nguon", value: value.nguon, placeholder: "Ví dụ: Thông báo số … ngày …" }, (v) => (value.nguon = v)),
      ...meetingChoice("tk-cuocHop", value.cuocHop, (v) => (value.cuocHop = v)),
      field("Chủ trì", { id: "tk-chuTri", value: value.chuTri }, (v) => (value.chuTri = v)),
      field("Phối hợp", { id: "tk-phoiHop", value: value.phoiHop }, (v) => (value.phoiHop = v)),
      field("Hạn (ngày cụ thể, dùng để nhắc)", { id: "tk-han", type: "date", value: value.han }, (v) => (value.han = v)),
      field("Thời hạn ghi trong văn bản (nếu khác ngày trên)", { id: "tk-hanGhi", value: value.hanGhi, placeholder: "Ví dụ: Quý I/2027, Thường xuyên" }, (v) => (value.hanGhi = v)),
      field("Sản phẩm", { id: "tk-sanPham", value: value.sanPham }, (v) => (value.sanPham = v)),
      create("label", { className: "check" }, check, " Đã xong"),
      finished,
      field("Kết quả, ghi chú", { id: "tk-ketQua", value: value.ketQua }, (v) => (value.ketQua = v)),
      problem,
      create(
        "div",
        { className: "rp-actions" },
        button(
          "Lưu",
          () => {
            const clean = cleanTask(value);
            const errors = validateTask(clean);
            problem.textContent = errors.join(" ");
            if (errors.length > 0) return;
            tasks.save(store, clean);
            if (!matches(clean)) filter = ALL;
            done("Đã lưu nhiệm vụ.");
          },
          { id: "tk-save" },
        ),
        button("Đóng", () => {
          editing = "";
          render();
        }),
      ),
    );
  }

  async function read(): Promise<void> {
    if (busy) return;
    busy = true;
    show("ok", "Đang đọc bảng phân công…");
    try {
      const doc = await readDoc();
      const list = readTaskTables(doc);
      found = list.length === 0 ? undefined : { list, picked: new Set(list.keys()), nguon: numberOf(doc), cuocHop: filter.startsWith("h:") ? filter.slice(2) : "" };
      editing = "";
      render();
      if (list.length === 0) show("error", 'Không thấy bảng phân công đã điền. Bảng cần có dòng tiêu đề với cột nhiệm vụ (hoặc nội dung, công việc) và cột "Chủ trì".');
      else show("ok", `Tìm thấy ${list.length} nhiệm vụ. Xem lại rồi đưa vào sổ.`);
    } catch (error) {
      show("error", `Không đọc được văn bản: ${errorText(error)}.`);
    } finally {
      busy = false;
    }
  }

  function foundBox(data: NonNullable<typeof found>): HTMLElement {
    const add = button(
      "Đưa vào sổ",
      () => {
        const list = data.list
          .filter((_, i) => data.picked.has(i))
          .map((item) => {
            const han = dueFromText(item.thoiHan);
            // Ô thời hạn chỉ có đúng một ngày thì không cần giữ thêm nguyên văn.
            const plain = /^\d{1,2}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*\d{4}\.?$/u.test(item.thoiHan);
            return cleanTask({ ...newTask(), noiDung: item.noiDung, chuTri: item.chuTri, phoiHop: item.phoiHop, han, hanGhi: han !== "" && plain ? "" : item.thoiHan, sanPham: item.sanPham, nguon: data.nguon, cuocHop: data.cuocHop });
          });
        const { added, existed } = addTasks(store, list);
        const undated = list.filter((t) => t.han === "").length;
        found = undefined;
        filter = ALL;
        done(`Đã thêm ${added} nhiệm vụ${existed > 0 ? `, bỏ qua ${existed} nhiệm vụ đã có` : ""}.${undated > 0 ? ` ${undated} nhiệm vụ không ghi ngày cụ thể nên không nhắc hạn; bấm Sửa để chọn ngày.` : ""}`);
      },
      { id: "tk-import" },
    );
    const paint = (): void => {
      add.textContent = `Đưa ${data.picked.size} nhiệm vụ vào sổ`;
      add.disabled = data.picked.size === 0;
    };
    paint();
    return create(
      "div",
      { className: "rg-form", id: "tk-found" },
      field("Văn bản giao", { id: "tk-found-nguon", value: data.nguon, placeholder: "Ví dụ: Thông báo số … ngày …" }, (v) => (data.nguon = v)),
      ...meetingChoice("tk-found-cuocHop", data.cuocHop, (v) => (data.cuocHop = v)),
      create(
        "ul",
        { className: "cards" },
        ...data.list.map((item, i) => {
          const check = create("input", { type: "checkbox", checked: data.picked.has(i) });
          check.addEventListener("change", () => {
            if (check.checked) data.picked.add(i);
            else data.picked.delete(i);
            paint();
          });
          const han = dueFromText(item.thoiHan);
          return create(
            "li",
            {},
            create("label", { className: "check" }, check, ` ${item.noiDung}`),
            create("div", { className: "note", textContent: [`Chủ trì: ${item.chuTri || "chưa ghi"}`, `thời hạn: ${item.thoiHan || "chưa ghi"}`].join("; ") }),
            ...(han === "" ? [create("div", { className: "warning", textContent: "Không có ngày cụ thể nên chưa nhắc hạn được." })] : []),
          );
        }),
      ),
      create(
        "div",
        { className: "rp-actions" },
        add,
        button("Bỏ", () => {
          found = undefined;
          render();
        }),
      ),
    );
  }

  function card(task: Task): HTMLElement {
    if (editing === task.id) return create("li", {}, form(task));
    const day = today();
    const status = taskStatus(task, day);
    const tone = status === "quaHan" ? "error" : status === "xong" ? "ok" : taskDueState(task, day) === "soon" || status === "xongTre" ? "warning" : "note";
    const due = dueLabel(task);
    const who = [task.chuTri === "" ? "Chưa ghi chủ trì" : `Chủ trì: ${task.chuTri}`, task.phoiHop === "" ? "" : `phối hợp: ${task.phoiHop}`, task.sanPham === "" ? "" : `sản phẩm: ${task.sanPham}`].filter(Boolean).join("; ");
    const from = [task.nguon, meetingName(task.cuocHop)].filter(Boolean).join("; ");
    return create(
      "li",
      {},
      create("strong", { textContent: task.noiDung }),
      create("div", { className: "note", textContent: who }),
      ...(from === "" ? [] : [create("div", { className: "note", textContent: `Giao tại: ${from}` })]),
      create("div", { className: tone, textContent: `${due === "" ? "" : `Hạn: ${due}. `}${statusText(task, day)}` }),
      ...(task.ketQua === "" ? [] : [create("div", { className: "note", textContent: `Kết quả: ${task.ketQua}` })]),
      create(
        "div",
        { className: "rp-actions" },
        button(task.xong ? "Mở lại" : "Đã xong", () => {
          tasks.save(store, task.xong ? { ...task, xong: false, ngayXong: "" } : { ...task, xong: true, ngayXong: day });
          done(task.xong ? "Đã mở lại nhiệm vụ." : `Đã ghi xong ngày ${vnDay(day)}. Xong ngày khác thì bấm Sửa.`);
        }),
        button("Sửa", () => {
          editing = task.id;
          render();
          document.getElementById("tk-noiDung")?.focus();
        }),
        removeButton("Xoá", () => {
          tasks.remove(store, task.id);
          done("Đã xoá nhiệm vụ.");
        }),
      ),
    );
  }

  function render(): void {
    show("", "");
    const all = tasks.list(store);
    const sources = [...new Set(all.map(sourceOf))];
    const inMeetings = meetings.list(store).filter((m) => filter === `h:${m.id}` || all.some((t) => t.cuocHop === m.id));
    const options: Array<readonly [string, string]> = [[ALL, `Tất cả (${all.length})`], ...inMeetings.map((m) => [`h:${m.id}`, `Cuộc họp: ${m.ten}`] as const), ...sources.map((name) => [`n:${name}`, name] as const)];
    if (!options.some(([key]) => key === filter)) filter = ALL;
    const shown = ordered(all.filter(matches));
    const running = shown.filter((t) => !t.xong);
    const finished = shown.filter((t) => t.xong);
    body.replaceChildren(
      create("p", { className: "note", textContent: "Theo dõi nhiệm vụ giao trong thông báo kết luận, kế hoạch, công văn. Nhiệm vụ có ngày hạn được nhắc ở tab Nhanh." }),
      create(
        "div",
        { className: "rp-actions" },
        button("Đọc bảng phân công đang mở", () => void read(), { id: "tk-read" }),
        button("Thêm nhiệm vụ", () => {
          editing = "new";
          found = undefined;
          render();
          document.getElementById("tk-noiDung")?.focus();
        }, { id: "tk-add" }),
      ),
      ...(found ? [foundBox(found)] : []),
      ...(editing === "new" ? [form()] : []),
      ...(options.length > 2 || filter !== ALL
        ? [
            create("div", { className: "rg-form" }, choice("Xem", "tk-filter", options, filter, (v) => {
              filter = v;
              render();
            })),
          ]
        : []),
      ...(shown.length === 0
        ? [create("p", { className: "note", textContent: all.length === 0 ? "Chưa có nhiệm vụ nào." : "Cuộc họp này chưa có nhiệm vụ nào trong sổ." })]
        : [create("p", { id: "tk-summary", textContent: taskSummary(shown, today()) }), create("ul", { id: "tk-list", className: "cards" }, ...running.map(card))]),
      ...(finished.length > 0
        ? [create("details", { open: finished.some((t) => t.id === editing) }, create("summary", { textContent: `Đã xong (${finished.length})` }), create("ul", { className: "cards" }, ...finished.map(card)))]
        : []),
      ...(shown.length > 0
        ? [
            create("h4", { textContent: "Bảng tiến độ" }),
            exportButtons({
              id: "tk-report",
              title: "BẢNG THEO DÕI TIẾN ĐỘ THỰC HIỆN NHIỆM VỤ",
              intro: () => [taskSummary(shown, today())],
              sheet: "Tiến độ",
              fileName: "tien-do-nhiem-vu",
              widths: [5, 22, 12, 11, 11, 9, 10, 11, 9],
              rows: () => taskRows(shown, today()),
              onError: (text) => show("error", text),
            }),
          ]
        : []),
    );
  }

  render();
  return {
    refresh: render,
    openMeeting: (id) => {
      filter = `h:${id}`;
      editing = "";
      found = undefined;
      render();
    },
  };
}
