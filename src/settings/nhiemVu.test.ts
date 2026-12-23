import { exportConfig, importConfig } from "./exportImport";
import { meetings, EMPTY_MEETING } from "./cuocHop";
import { addTasks, dueFromText, dueLabel, newTask, ordered, statusText, taskRows, tasks, taskSummary, validateTask, type Task } from "./nhiemVu";
import { bookEntries } from "./saoLuu";
import type { KeyValueStore } from "./storage";

const memory = (): KeyValueStore => {
  const map = new Map<string, string>();
  return { get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v), remove: (k) => void map.delete(k) };
};
const task = (patch: Partial<Task>): Task => ({ ...newTask(), noiDung: "Việc A", ...patch });
const TODAY = "2026-12-23";

describe("thời hạn ghi trong văn bản", () => {
  it.each([
    ["05/01/2027", "2027-01-05"],
    ["5-1-2027", "2027-01-05"],
    ["Trước ngày 15.02.2027", "2027-02-15"],
    ["ngày 05 tháng 01 năm 2027", "2027-01-05"],
    ["Từ 01/01/2027 đến 20/01/2027", "2027-01-20"],
    ["01/01/2027 - 20/01/2027", "2027-01-20"],
    ["31/02/2027", ""],
    ["Quý I/2027", ""],
    ["Tháng 01/2027", ""],
    ["30/6", ""],
    ["Thường xuyên", ""],
    ["", ""],
  ])("%s", (text, day) => expect(dueFromText(text)).toBe(day));
});

describe("tình trạng nhiệm vụ", () => {
  it.each([
    [{ han: "2026-12-20" }, "Quá hạn 3 ngày"],
    [{ han: TODAY }, "Đang thực hiện, còn trong hạn"],
    [{ hanGhi: "Quý I/2027" }, "Đang thực hiện, chưa có ngày hạn cụ thể"],
    [{ han: "2026-12-20", xong: true, ngayXong: "2026-12-20" }, "Đã xong ngày 20/12/2026, đúng hạn"],
    [{ han: "2026-12-20", xong: true, ngayXong: "2026-12-22" }, "Đã xong ngày 22/12/2026, trễ 2 ngày"],
    [{ hanGhi: "Thường xuyên", xong: true, ngayXong: "2026-12-22" }, "Đã xong ngày 22/12/2026"],
  ])("%j", (patch, text) => expect(statusText(task(patch), TODAY)).toBe(text));

  it("bảng tiến độ: việc gần hạn lên đầu, việc xong xuống cuối, ô chưa có để trống", () => {
    const list = [task({ noiDung: "Xong", xong: true, ngayXong: "2026-12-01", han: "2026-12-01" }), task({ noiDung: "Không ngày", hanGhi: "Quý I/2027" }), task({ noiDung: "Sau", han: "2027-02-01" }), task({ noiDung: "Trước", han: "2026-12-01" })];
    expect(ordered(list).map((t) => t.noiDung)).toEqual(["Trước", "Sau", "Không ngày", "Xong"]);
    expect(taskRows(list, TODAY)[3]).toEqual(["3", "Không ngày", "", "", "", "Quý I/2027", "", "Đang thực hiện, chưa có ngày hạn cụ thể", ""]);
    expect(taskSummary(list, TODAY)).toBe("Tính đến ngày 23/12/2026: 4 nhiệm vụ; đã xong 1; quá hạn 1; đang thực hiện còn trong hạn 1; chưa có ngày hạn cụ thể 1.");
    expect(dueLabel(task({ han: "2026-12-01" }))).toBe("01/12/2026");
  });
  it("đã xong phải có ngày", () => {
    expect(validateTask(task({ xong: true }))).toHaveLength(1);
    expect(validateTask(task({ noiDung: " " }))).toHaveLength(1);
    expect(validateTask(task({}))).toEqual([]);
  });
});

describe("sổ nhiệm vụ", () => {
  it("đọc lại cùng văn bản không ghi trùng; cùng việc ở văn bản khác thì vẫn thêm", () => {
    const store = memory();
    expect(addTasks(store, [task({ nguon: "12/TB" }), task({ nguon: "12/TB" })])).toEqual({ added: 1, existed: 1 });
    expect(addTasks(store, [task({ nguon: "12/TB" }), task({ nguon: "13/TB" })])).toEqual({ added: 1, existed: 1 });
  });
  it("sao lưu và khôi phục cả cuộc họp, nhiệm vụ; bỏ dòng hỏng", () => {
    const from = memory();
    const to = memory();
    meetings.save(from, { id: "m1", ...EMPTY_MEETING, ten: "Cuộc họp A" });
    tasks.save(from, task({ id: "t1", cuocHop: "m1" }));
    expect(bookEntries(from)).toBe(2);
    expect(importConfig(to, exportConfig(from))).toMatchObject({ ok: true, meetings: 1, tasks: 1 });
    expect(importConfig(to, exportConfig(from))).toMatchObject({ meetings: 0, tasks: 0 });
    expect(tasks.parse([{ id: "x" }, task({ han: "32/13" }), task({})])).toHaveLength(1);
    expect(meetings.parse([{ id: "m", ...EMPTY_MEETING, gio: "25:00" }])).toHaveLength(0);
  });
});
