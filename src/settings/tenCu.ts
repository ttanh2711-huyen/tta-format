import type { OldName } from "../checker/contentRules";
import type { KeyValueStore } from "./storage";

/**
 * Danh sách tên cũ (cơ quan, địa danh trước khi sắp xếp, hợp nhất) do người dùng tự nhập, mỗi dòng "Tên cũ => Tên mới". Mặc
 * định trống: add-in không tự suy ra tên cơ quan nào. Dùng chung cho cả hai chuẩn.
 */

const KEY = "nd30.tenCu";
const SEPARATOR = /\s*(?:=>|→|\t)\s*/u;
const clean = (text: string): string => text.replace(/\s+/g, " ").trim();

export function parseOldNames(value: unknown): OldName[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is OldName => typeof item === "object" && item !== null && typeof (item as OldName).from === "string" && typeof (item as OldName).to === "string")
    .map((item) => ({ from: clean(item.from), to: clean(item.to) }))
    .filter((item) => item.from !== "");
}

export function listOldNames(store: KeyValueStore): OldName[] {
  try {
    return parseOldNames(JSON.parse(store.get(KEY) ?? "[]"));
  } catch {
    return [];
  }
}

export function saveOldNames(store: KeyValueStore, names: readonly OldName[]): void {
  store.set(KEY, JSON.stringify(names));
}

/** Đọc ô nhập nhiều dòng; dòng trùng tên cũ giữ dòng sau; tên cũ quá ngắn bị từ chối vì dễ khớp nhầm. */
export function oldNamesFromText(text: string): { names: OldName[]; problems: string[] } {
  const names = new Map<string, OldName>();
  const problems: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    const [from = "", to = ""] = line.split(SEPARATOR).map(clean);
    if (from.length < 4) problems.push(`"${line.trim()}": tên cũ phải có ít nhất 4 ký tự.`);
    else if (from.toLowerCase() === to.toLowerCase()) problems.push(`"${line.trim()}": tên cũ và tên mới giống nhau.`);
    else names.set(from.toLowerCase(), { from, to });
  }
  return { names: [...names.values()], problems };
}

export const oldNamesToText = (names: readonly OldName[]): string => names.map(({ from, to }) => (to === "" ? from : `${from} => ${to}`)).join("\n");

/** Gộp danh sách nhập từ cấu hình: tên cũ đã có thì giữ bản đang có. Trả số dòng mới. */
export function mergeOldNames(store: KeyValueStore, incoming: readonly OldName[]): number {
  const current = listOldNames(store);
  const known = new Set(current.map((name) => name.from.toLowerCase()));
  const added = incoming.filter((name) => !known.has(name.from.toLowerCase()));
  if (added.length > 0) saveOldNames(store, [...current, ...added]);
  return added.length;
}
