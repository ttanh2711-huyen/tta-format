import type { KeyValueStore } from "./storage";

/** Kiểu đặt dấu thanh người dùng chọn cho bộ kiểm tra: "old" (hòa, ủy), "new" (hoà, uỷ), "auto" (theo kiểu dùng nhiều hơn trong văn bản). */
export type ToneChoice = "auto" | "old" | "new";

const KEY = "nd30.dauThanh";

export function toneChoice(store: KeyValueStore): ToneChoice {
  const value = store.get(KEY);
  return value === "old" || value === "new" ? value : "auto";
}

export function saveToneChoice(store: KeyValueStore, value: ToneChoice): void {
  store.set(KEY, value);
}
