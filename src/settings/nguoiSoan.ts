import { cleanNguoiSoan } from "../ooxml/nguoiSoan";
import type { KeyValueStore } from "./storage";

/** Chữ viết tắt người soạn thảo, nhập một lần, dùng cho mọi văn bản. Mặc định trống. */
const KEY = "nd30.nguoiSoan";

export const loadNguoiSoan = (store: KeyValueStore): string => store.get(KEY) ?? "";

export function saveNguoiSoan(store: KeyValueStore, value: string): void {
  const text = cleanNguoiSoan(value);
  if (text === "") store.remove(KEY);
  else store.set(KEY, text);
}
