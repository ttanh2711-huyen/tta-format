import { daysBetween, isIsoDay } from "./ngay";
import type { KeyValueStore } from "./storage";

/**
 * Kho căn cứ pháp lý do người dùng tự nhập: nguyên văn căn cứ, ngày kiểm tra hiệu lực gần nhất và ghi chú. Add-in không có sẵn
 * căn cứ nào và không tra cứu hiệu lực; chỉ nhắc khi chưa ghi ngày kiểm tra hoặc đã kiểm tra quá lâu.
 */
export interface LegalBasis {
  id: string;
  text: string;
  /** Ngày kiểm tra hiệu lực gần nhất (yyyy-mm-dd); trống nếu chưa kiểm tra. */
  checkedOn: string;
  note: string;
  /** Người dùng đánh dấu không còn dùng: "hết hiệu lực", "bị thay thế bởi …"; không có là còn dùng (có từ 1.0.28). */
  replacedBy?: string;
}

const KEY = "nd30.canCu";
/** Quá bấy nhiêu ngày từ lần kiểm tra gần nhất thì nhắc kiểm tra lại. */
export const RECHECK_DAYS = 180;
const clean = (text: string): string => text.replace(/\s+/g, " ").trim();
/** Bỏ gạch đầu dòng và dấu cuối: khi chèn, add-in tự đặt dấu theo chuẩn. */
export const cleanBasis = (text: string): string => clean(text).replace(/^[-–•]\s*/u, "").replace(/[;.,\s]+$/u, "");

export function parseBases(value: unknown): LegalBasis[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is LegalBasis => {
    if (typeof item !== "object" || item === null) return false;
    const b = item as Record<string, unknown>;
    return typeof b.id === "string" && typeof b.text === "string" && b.text.trim() !== "" && typeof b.checkedOn === "string" && (b.checkedOn === "" || isIsoDay(b.checkedOn)) && typeof b.note === "string" && (b.replacedBy === undefined || typeof b.replacedBy === "string");
  });
}

export function listBases(store: KeyValueStore): LegalBasis[] {
  try {
    return parseBases(JSON.parse(store.get(KEY) ?? "[]"));
  } catch {
    return [];
  }
}

const write = (store: KeyValueStore, list: readonly LegalBasis[]): void => store.set(KEY, JSON.stringify(list));
const newId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Thêm mỗi dòng một căn cứ; dòng đã có (không phân biệt hoa thường) bị bỏ qua. Trả số căn cứ mới. */
export function addBases(store: KeyValueStore, lines: readonly string[], checkedOn = "", note = ""): number {
  const list = listBases(store);
  const known = new Set(list.map((b) => b.text.toLowerCase()));
  let added = 0;
  for (const text of lines.map(cleanBasis)) {
    if (text === "" || known.has(text.toLowerCase())) continue;
    known.add(text.toLowerCase());
    list.push({ id: newId(), text, checkedOn: isIsoDay(checkedOn) ? checkedOn : "", note: clean(note) });
    added += 1;
  }
  if (added > 0) write(store, list);
  return added;
}

export function updateBasis(store: KeyValueStore, id: string, change: Partial<Omit<LegalBasis, "id">>): void {
  write(
    store,
    listBases(store).map((b) => {
      if (b.id !== id) return b;
      const text = change.text === undefined ? b.text : cleanBasis(change.text) || b.text;
      const checkedOn = change.checkedOn === undefined ? b.checkedOn : isIsoDay(change.checkedOn) ? change.checkedOn : "";
      const replacedBy = change.replacedBy === undefined ? b.replacedBy : clean(change.replacedBy);
      return { id, text, checkedOn, note: change.note === undefined ? b.note : clean(change.note), ...(replacedBy ? { replacedBy } : {}) };
    }),
  );
}

export function removeBasis(store: KeyValueStore, id: string): void {
  write(store, listBases(store).filter((b) => b.id !== id));
}

/** Gộp căn cứ nhập từ cấu hình: trùng mã hoặc trùng nguyên văn thì giữ bản đang có. */
export function mergeBases(store: KeyValueStore, incoming: readonly LegalBasis[]): number {
  const list = listBases(store);
  const ids = new Set(list.map((b) => b.id));
  const texts = new Set(list.map((b) => b.text.toLowerCase()));
  const added = incoming.filter((b) => !ids.has(b.id) && !texts.has(b.text.toLowerCase()));
  if (added.length > 0) write(store, [...list, ...added]);
  return added.length;
}

export type BasisState = "replaced" | "unchecked" | "stale" | "ok";

export function basisState(basis: LegalBasis, today: string): BasisState {
  if (basis.replacedBy) return "replaced";
  if (basis.checkedOn === "") return "unchecked";
  return daysBetween(basis.checkedOn, today) > RECHECK_DAYS ? "stale" : "ok";
}

/** Các dòng để chèn: ";" cuối mỗi căn cứ, "." cuối căn cứ cuối; chuẩn Đảng có gạch đầu dòng. */
export function basisInsertLines(texts: readonly string[], dash: boolean): string[] {
  const lines = texts.map(cleanBasis).filter((text) => text !== "");
  return lines.map((text, i) => `${dash ? "- " : ""}${text}${i === lines.length - 1 ? "." : ";"}`);
}
