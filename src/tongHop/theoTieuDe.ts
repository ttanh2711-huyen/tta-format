import { cleanText } from "../settings/danhSach";
import { isIsoDay } from "../settings/ngay";

/** Tìm cột theo chữ trong dòng tiêu đề của bảng dán từ Excel. Mỗi cột chỉ nhận một khoá; khoá đứng trước được chọn trước. */
export function readByHeader<P extends Record<string, RegExp>>(rows: readonly (readonly string[])[], patterns: P, required: ReadonlyArray<keyof P>): { header: number; at: Partial<Record<keyof P, number>> } | undefined {
  const keys = Object.keys(patterns) as Array<keyof P>;
  for (let header = 0; header < Math.min(rows.length, 10); header += 1) {
    const at: Partial<Record<keyof P, number>> = {};
    const used = new Set<number>();
    for (const key of keys) {
      const col = rows[header].findIndex((text, c) => !used.has(c) && patterns[key].test(cleanText(text)));
      if (col < 0) continue;
      at[key] = col;
      used.add(col);
    }
    if (required.every((key) => at[key] !== undefined)) return { header, at };
  }
  return undefined;
}

/** Ngày đầu tiên dạng ngày/tháng/năm (có thể kèm giờ) trong ô; trống nếu không có hoặc không phải ngày thật. */
export function dayInCell(text: string): string {
  const vn = /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?!\d)/u.exec(text);
  const iso = vn ? `${vn[3]}-${vn[2].padStart(2, "0")}-${vn[1].padStart(2, "0")}` : (/(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/u.exec(text)?.[0] ?? "");
  return isIsoDay(iso) ? iso : "";
}
