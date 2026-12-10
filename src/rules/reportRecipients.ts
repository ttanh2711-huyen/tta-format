/**
 * Nơi nhận của báo cáo: gửi cơ quan cấp trên thì cơ quan nhận ghi ở "Kính gửi"; gửi cơ quan ngang cấp (đồng cấp với cơ
 * quan gửi) thì không có "Kính gửi", cơ quan nhận đưa xuống "Nơi nhận" ở khối cuối. Văn bản khác giữ nguyên "Kính gửi".
 */

export type ReportLevel = "capTren" | "ngangCap";

const clean = (s: string): string => s.replace(/\s+/g, " ").trim();
const strip = (s: string): string => clean(s).replace(/^[-–—+•]\s*/u, "").replace(/[;.,]+$/u, "").trim();
/** Khoá so trùng một mục nơi nhận: bỏ gạch đầu dòng, dấu câu cuối, không phân biệt hoa thường. */
export const recipientKey = (s: string): string => strip(s).toLowerCase();

/** Tên loại là báo cáo ("Báo cáo", "Báo cáo kiểm điểm ..."). */
export const isReport = (typeName: string | undefined): boolean => /^báo cáo(?![\p{L}])/iu.test(clean(typeName ?? ""));

/** Chia cơ quan nhận: phần ghi ở "Kính gửi" và phần đưa xuống "Nơi nhận". */
export function routeRecipients(typeName: string | undefined, recipients: readonly string[], level: ReportLevel): { kinhGui: string[]; noiNhan: string[] } {
  const names = recipients.map(strip).filter((name) => name !== "");
  return isReport(typeName) && level === "ngangCap" ? { kinhGui: [], noiNhan: names } : { kinhGui: names, noiNhan: [] };
}

/** Nơi nhận ở khối cuối sau khi đưa cơ quan nhận xuống: không còn "Kính gửi" nên bỏ "Như trên"; cơ quan nhận đứng đầu, không trùng. */
export function mergeNoiNhan(footer: readonly string[], moved: readonly string[]): string[] {
  if (moved.length === 0) return [...footer];
  const key = recipientKey;
  const rest = footer.filter((item) => key(item) !== "" && key(item) !== "như trên" && !moved.some((name) => key(name) === key(item)));
  return [...moved.map(strip), ...rest];
}
