import type { CheckDocument, Issue } from "./types";

/**
 * Phiếu kiểm trước khi trình: 11 mục theo danh mục kiểm tra của người dùng. Ba mục add-in kiểm tra được (thể thức, chỗ chưa xử
 * lý, đã chạy kiểm tra) điền từ kết quả bộ kiểm tra; mục từ ngữ đánh giá chủ quan chỉ gợi ý chỗ cần xem. Các mục còn lại (căn
 * cứ, thẩm quyền, người ký, số liệu…) add-in không kết luận thay người trình.
 */

export type SheetResult = "" | "dat" | "chua" | "khong";
export const RESULT_LABELS: Record<SheetResult, string> = { "": "Chưa xem", dat: "Đạt", chua: "Chưa đạt", khong: "Không áp dụng" };

export interface SheetItem {
  result: SheetResult;
  note: string;
}

export const SHEET_ITEMS = [
  "Căn cứ pháp lý còn hiệu lực, đúng số hiệu, đúng điều khoản",
  "Nội dung nằm trong thẩm quyền của cấp ban hành",
  "Người ký đúng thẩm quyền, đúng hình thức ký",
  "Số liệu có nguồn, có mốc thời gian chốt số",
  "Đủ thành phần thể thức; trích yếu đúng nội dung",
  "Mỗi nhiệm vụ có chủ trì, phối hợp, thời hạn, sản phẩm",
  "Nơi nhận đủ đơn vị thực hiện, phối hợp, lưu",
  "Không còn ký hiệu […], [TẠO], [LÁCH] chưa xử lý",
  "Không có từ ngữ đánh giá chủ quan",
  "Có phương án dự phòng nếu không được duyệt",
  "Đã kiểm tra bằng TTA-Format, không còn lỗi thể thức chưa xử lý",
] as const;

export const emptySheet = (): SheetItem[] => SHEET_ITEMS.map(() => ({ result: "", note: "" }));

/** Từ ngữ đánh giá chủ quan nên tránh trong văn bản trình lãnh đạo (danh sách của người dùng). */
const SUBJECTIVE = ["hết sức", "vô cùng", "đáng tiếc", "xuất sắc", "yếu kém", "buông lỏng", "rất"];
const SUBJECTIVE_PATTERN = new RegExp(`(?<!\\p{L})(?:${SUBJECTIVE.join("|")})(?!\\p{L})`, "giu");

/** Các từ đánh giá chủ quan thấy trong văn bản kèm số lần, nhiều nhất trước. */
export function subjectiveWords(doc: CheckDocument): Array<{ word: string; count: number }> {
  const counts = new Map<string, number>();
  for (const p of doc.paragraphs) for (const m of p.resolved.text.matchAll(SUBJECTIVE_PATTERN)) counts.set(m[0].toLowerCase(), (counts.get(m[0].toLowerCase()) ?? 0) + 1);
  return [...counts].map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count);
}

/** Mục (đếm từ 0) add-in điền từ kết quả kiểm tra. */
export const AUTO_ITEMS = { components: 4, placeholders: 7, subjective: 8, checked: 10 } as const;
/** Mục add-in chỉ thấy được chỗ chưa đạt, không kết luận là đạt: có lỗi thì ghi vào, không có thì để người trình tự kiểm. */
const FAIL_ONLY = [
  { item: 0, prefix: "basis.library." },
  { item: 3, prefix: "number." },
  { item: 5, prefix: "table.tasks." },
] as const;
const MAX_NOTES = 3;

/** Điền các mục add-in kiểm tra được; các mục khác giữ nguyên như người dùng đã chọn. */
export function fillFromCheck(sheet: readonly SheetItem[], issues: readonly Issue[], doc: CheckDocument): SheetItem[] {
  const next = sheet.map((item) => ({ ...item }));
  const missing = issues.filter((issue) => issue.ruleId.startsWith("missing."));
  const placeholders = issues.filter((issue) => issue.ruleId === "text.placeholder");
  const errors = issues.filter((issue) => issue.severity === "error");
  const warnings = issues.length - errors.length;
  const words = subjectiveWords(doc);

  // Đủ thành phần thì vẫn để người trình xác nhận: add-in không biết trích yếu có đúng nội dung hay không.
  next[AUTO_ITEMS.components] = missing.length > 0 ? { result: "chua", note: missing.map((issue) => issue.message).join(" ") } : { result: "", note: "Đủ thành phần; hãy đọc lại trích yếu so với nội dung." };
  next[AUTO_ITEMS.placeholders] = placeholders.length > 0 ? { result: "chua", note: `Còn ${placeholders.length} chỗ: ${[...new Set(placeholders.map((issue) => issue.actual ?? ""))].join(", ")}` } : { result: "dat", note: "" };
  next[AUTO_ITEMS.subjective] = { result: "", note: words.length > 0 ? `Cần xem lại: ${words.map(({ word, count }) => `"${word}" ${count} lần`).join(", ")}` : "Không thấy từ nào trong danh sách; hãy đọc lại vì danh sách không đủ mọi cách nói." };
  next[AUTO_ITEMS.checked] = { result: errors.length > 0 ? "chua" : "dat", note: errors.length > 0 ? `Còn ${errors.length} lỗi, ${warnings} cảnh báo` : warnings > 0 ? `Còn ${warnings} cảnh báo cần xem` : "" };
  for (const { item, prefix } of FAIL_ONLY) {
    const found = issues.filter((issue) => issue.ruleId.startsWith(prefix));
    // Người trình đã tự kết luận mục này thì giữ nguyên.
    if (found.length === 0 || next[item].result !== "") continue;
    const more = found.length > MAX_NOTES ? ` Còn ${found.length - MAX_NOTES} chỗ khác, xem ở mục Kiểm lỗi.` : "";
    next[item] = { result: "chua", note: found.slice(0, MAX_NOTES).map((issue) => issue.message).join(" ") + more };
  }
  return next;
}

export function sheetRows(sheet: readonly SheetItem[]): string[][] {
  return [["STT", "Nội dung kiểm", "Kết quả", "Ghi chú"], ...SHEET_ITEMS.map((label, i) => [String(i + 1), label, RESULT_LABELS[sheet[i]?.result ?? ""], sheet[i]?.note ?? ""])];
}

/** Số mục chưa xem và chưa đạt, để nhắc trước khi in phiếu. */
export function sheetSummary(sheet: readonly SheetItem[]): { open: number; failed: number } {
  return { open: sheet.filter((item) => item.result === "").length, failed: sheet.filter((item) => item.result === "chua").length };
}
