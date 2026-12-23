import { cleanText, hasStrings, isRecord, newId, storedList } from "./danhSach";
import { daysBetween, isIsoDay, vnDay } from "./ngay";
import { dueState } from "./soVanBanDen";
import type { KeyValueStore } from "./storage";

/** Sổ theo dõi nhiệm vụ được giao trong thông báo kết luận, kế hoạch, công văn. Người dùng nhập hoặc đọc từ bảng phân công. */
export interface Task {
  id: string;
  noiDung: string;
  chuTri: string;
  phoiHop: string;
  /** Hạn dạng ngày; trống nếu văn bản không ghi ngày cụ thể. */
  han: string;
  /** Nguyên văn thời hạn trong văn bản, ví dụ "Quý I/2027", "Thường xuyên". */
  hanGhi: string;
  sanPham: string;
  /** Văn bản giao nhiệm vụ. */
  nguon: string;
  /** Mã cuộc họp nếu nhiệm vụ thuộc một cuộc họp trong add-in. */
  cuocHop: string;
  xong: boolean;
  ngayXong: string;
  ketQua: string;
}

const TEXT_KEYS = ["noiDung", "chuTri", "phoiHop", "hanGhi", "sanPham", "nguon", "cuocHop", "ketQua"] as const;
const day = (value: unknown): boolean => value === "" || (typeof value === "string" && isIsoDay(value));

export const tasks = storedList<Task>(
  "nd30.nhiemvu",
  (v): v is Task => isRecord(v) && hasStrings(v, ["id", ...TEXT_KEYS]) && v.noiDung !== "" && day(v.han) && day(v.ngayXong) && typeof v.xong === "boolean",
);

export const newTask = (): Task => ({ id: newId(), noiDung: "", chuTri: "", phoiHop: "", han: "", hanGhi: "", sanPham: "", nguon: "", cuocHop: "", xong: false, ngayXong: "", ketQua: "" });

export function cleanTask(task: Task): Task {
  const copy = { ...task };
  for (const key of TEXT_KEYS) copy[key] = cleanText(copy[key]);
  return copy;
}

export function validateTask(task: Task): string[] {
  const errors: string[] = [];
  if (cleanText(task.noiDung) === "") errors.push("Hãy nhập nội dung nhiệm vụ.");
  if (task.xong && !isIsoDay(task.ngayXong)) errors.push("Đã xong thì hãy chọn ngày hoàn thành.");
  if (!task.xong && task.ngayXong !== "") errors.push("Đã có ngày hoàn thành thì hãy đánh dấu đã xong.");
  return errors;
}

/** Ngày cụ thể trong chữ ghi thời hạn; nhiều ngày thì lấy ngày cuối; không có ngày đủ năm thì trống. */
export function dueFromText(text: string): string {
  const found = [...text.matchAll(/(?<!\d)(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})(?!\d)|ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/giu)]
    .map((m) => `${m[3] ?? m[6]}-${(m[2] ?? m[5]).padStart(2, "0")}-${(m[1] ?? m[4]).padStart(2, "0")}`)
    .filter(isIsoDay);
  return found[found.length - 1] ?? "";
}

/** Thời hạn để in: nguyên văn nếu có, không thì ngày. */
export const dueLabel = (task: Pick<Task, "han" | "hanGhi">): string => (task.hanGhi !== "" ? task.hanGhi : vnDay(task.han));

const asDue = (task: Task): { thoiHan: string; xong: boolean } => ({ thoiHan: task.han, xong: task.xong });
export const taskDueState = (task: Task, today: string): ReturnType<typeof dueState> => dueState(asDue(task), today);

export type TaskStatus = "xong" | "xongTre" | "quaHan" | "dangLam" | "chuaRoHan";
export function taskStatus(task: Task, today: string): TaskStatus {
  if (task.xong) return task.han !== "" && task.ngayXong > task.han ? "xongTre" : "xong";
  if (task.han === "") return "chuaRoHan";
  return task.han < today ? "quaHan" : "dangLam";
}

export function statusText(task: Task, today: string): string {
  const status = taskStatus(task, today);
  if (status === "xong") return task.han === "" ? `Đã xong ngày ${vnDay(task.ngayXong)}` : `Đã xong ngày ${vnDay(task.ngayXong)}, đúng hạn`;
  if (status === "xongTre") return `Đã xong ngày ${vnDay(task.ngayXong)}, trễ ${daysBetween(task.han, task.ngayXong)} ngày`;
  if (status === "quaHan") return `Quá hạn ${daysBetween(task.han, today)} ngày`;
  return status === "chuaRoHan" ? "Đang thực hiện, chưa có ngày hạn cụ thể" : "Đang thực hiện, còn trong hạn";
}

/** Việc chưa xong đứng trước, hạn gần nhất lên đầu, việc chưa có ngày hạn xuống sau. */
export const ordered = (list: readonly Task[]): Task[] =>
  [...list].sort((a, b) => Number(a.xong) - Number(b.xong) || (a.han || "9999").localeCompare(b.han || "9999"));

export const sourceOf = (task: Task): string => (task.nguon === "" ? "Chưa ghi văn bản giao" : task.nguon);

/** Thêm các nhiệm vụ chưa có; trùng cả nội dung, chủ trì và văn bản giao thì coi là đã có. */
export function addTasks(store: KeyValueStore, list: readonly Task[]): { added: number; existed: number } {
  const keyOf = (t: Task): string => [t.noiDung, t.chuTri, t.nguon].join("\n").toLowerCase();
  const known = new Set(tasks.list(store).map(keyOf));
  const fresh = list.filter((t) => !known.has(keyOf(t)) && known.add(keyOf(t)));
  return { added: tasks.merge(store, fresh), existed: list.length - fresh.length };
}

export const TASK_REPORT_HEADER = ["TT", "Nhiệm vụ", "Văn bản giao", "Chủ trì", "Phối hợp", "Thời hạn", "Sản phẩm", "Tình trạng", "Kết quả, ghi chú"] as const;

export function taskRows(list: readonly Task[], today: string): string[][] {
  return [[...TASK_REPORT_HEADER], ...ordered(list).map((t, i) => [String(i + 1), t.noiDung, t.nguon, t.chuTri, t.phoiHop, dueLabel(t), t.sanPham, statusText(t, today), t.ketQua])];
}

export function taskSummary(list: readonly Task[], today: string): string {
  const count = (...wanted: TaskStatus[]): number => list.filter((t) => wanted.includes(taskStatus(t, today))).length;
  const late = count("xongTre");
  return `Tính đến ngày ${vnDay(today)}: ${list.length} nhiệm vụ; đã xong ${count("xong", "xongTre")}${late > 0 ? ` (trễ hạn ${late})` : ""}; quá hạn ${count("quaHan")}; đang thực hiện còn trong hạn ${count("dangLam")}; chưa có ngày hạn cụ thể ${count("chuaRoHan")}.`;
}
