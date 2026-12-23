/** Ngày dạng "yyyy-mm-dd" (giá trị của ô chọn ngày), tính theo giờ trên máy, không theo UTC. */
const pad = (n: number): string => String(n).padStart(2, "0");

export const isoDay = (date: Date): string => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function isIsoDay(text: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return false;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isoDay(date) === text;
}

/** Số ngày từ `from` tới `to`; âm nếu `to` đã qua. */
export function daysBetween(from: string, to: string): number {
  const utc = (day: string): number => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** "2026-01-05" thành "05/01/2026"; không phải ngày thì trả rỗng. */
export const vnDay = (iso: string): string => (isIsoDay(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
