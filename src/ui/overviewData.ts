import { STATUS_LABELS, type Compliance, type RowStatus } from "../checker/compliance";
import { groupIssues } from "../checker/issueGroups";
import type { Issue } from "../checker/types";
import { LEVELS, lastStep, type Dossier } from "../settings/hoSoTrinh";

/** Số liệu của màn Tổng quan ở tab "Nhanh": hàm thuần, không đụng giao diện. */

export interface GaugeStats {
  /** Số thành phần thể thức đạt. */
  passed: number;
  /** Số thành phần add-in đã xét được (đạt, sai, thiếu, cần xem). */
  total: number;
  /** "2 sai, 1 thiếu"; rỗng khi không còn mục chưa đạt. */
  pending: string;
  /** Số thành phần add-in chưa kiểm được, người dùng phải tự xem. */
  unchecked: number;
}

export function gaugeStats({ rows }: Compliance): GaugeStats {
  const count = (status: RowStatus): number => rows.filter((row) => row.status === status).length;
  const open = (["thieu", "sai", "xem"] as const).filter((status) => count(status) > 0);
  const passed = count("dat");
  return {
    passed,
    total: passed + open.reduce((sum, status) => sum + count(status), 0),
    pending: open.map((status) => `${count(status)} ${STATUS_LABELS[status].toLowerCase()}`).join(", "),
    unchecked: count("chuaKiem"),
  };
}

export interface Bar {
  label: string;
  count: number;
}

/** Số chỗ cần sửa theo khu vực, nhiều nhất trước; quá `max` khu vực thì phần còn lại gộp một dòng. */
export function categoryBars(issues: readonly Issue[], includeWarnings: boolean, max = 5): Bar[] {
  const picked = issues.filter((issue) => includeWarnings || issue.severity === "error");
  const all = groupIssues(picked)
    .map(({ label, count }) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
  if (all.length <= max) return all;
  return [...all.slice(0, max - 1), { label: "Khu vực khác", count: all.slice(max - 1).reduce((sum, bar) => sum + bar.count, 0) }];
}

export interface DossierColumns {
  /** Hồ sơ đang chờ ở từng cấp, rồi hồ sơ bị trả lại. */
  columns: Bar[];
  /** Hồ sơ chưa xong nằm ngoài các cột: chưa trình, chờ trình cấp tiếp theo, hoặc cấp gõ tay. */
  others: number;
  open: number;
}

export function dossierColumns(list: readonly Dossier[]): DossierColumns {
  const open = list.filter((dossier) => !dossier.xong);
  const waiting = (level: string): number => open.filter((d) => lastStep(d)?.ketQua === "" && lastStep(d)?.cap === level).length;
  const columns = [...LEVELS.map((level) => ({ label: level as string, count: waiting(level) })), { label: "Trả lại", count: open.filter((d) => lastStep(d)?.ketQua === "tra").length }];
  return { columns, others: open.length - columns.reduce((sum, column) => sum + column.count, 0), open: open.length };
}

export interface Week {
  /** Thứ Hai đầu tuần, dạng yyyy-mm-dd. */
  start: string;
  count: number;
}

const DAY_MS = 86_400_000;

/** Thứ Hai của tuần chứa ngày `iso`, tính theo UTC để không lệch vì múi giờ. */
function monday(iso: string): number {
  const time = Date.parse(`${iso}T00:00:00Z`);
  return time - ((new Date(time).getUTCDay() + 6) % 7) * DAY_MS;
}

/** Đếm theo tuần (thứ Hai đến Chủ nhật) trong `weeks` tuần gần nhất, tuần này ở cuối. Ngày sai dạng bị bỏ qua. */
export function weeklyCounts(days: readonly string[], today: string, weeks = 8): Week[] {
  const last = monday(today);
  const starts = Array.from({ length: weeks }, (_, i) => last - (weeks - 1 - i) * 7 * DAY_MS);
  const marks = days.filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day)).map(monday);
  return starts.map((start) => ({ start: new Date(start).toISOString().slice(0, 10), count: marks.filter((mark) => mark === start).length }));
}

/** Đường cong qua các điểm của biểu đồ (thuộc tính d của path SVG). */
export function curvePath(points: ReadonlyArray<readonly [number, number]>): string {
  return points
    .map(([x, y], i) => {
      if (i === 0) return `M${x},${y}`;
      const [px, py] = points[i - 1];
      const half = (x - px) / 2;
      return `C${px + half},${py} ${x - half},${y} ${x},${y}`;
    })
    .join(" ");
}

export interface Feature {
  label: string;
  /** Nơi chức năng nằm, hiện cạnh tên. */
  where: string;
  /** Từ ngữ phụ để tìm, không hiện. */
  hint?: string;
  run: () => void;
}

/** Chữ thường, bỏ dấu tiếng Việt, để gõ không dấu vẫn tìm thấy. */
export const plainText = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

/** Chức năng có đủ mọi từ đã gõ; khớp ở tên xếp trước khớp ở mô tả. */
export function searchFeatures(features: readonly Feature[], query: string, max = 5): Feature[] {
  const words = plainText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const has = (text: string): boolean => words.every((word) => plainText(text).includes(word));
  const byName = features.filter((feature) => has(feature.label));
  const byHint = features.filter((feature) => !has(feature.label) && has(`${feature.label} ${feature.where} ${feature.hint ?? ""}`));
  return [...byName, ...byHint].slice(0, max);
}
