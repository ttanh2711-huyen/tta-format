import type { KeyValueStore } from "./storage";

/** Danh sách có mã `id` lưu dạng JSON trên máy: đọc bỏ dòng hỏng, ghi, thêm hoặc thay theo mã, gộp khi nhập cấu hình. */
export interface StoredList<T extends { id: string }> {
  key: string;
  parse: (value: unknown) => T[];
  list: (store: KeyValueStore) => T[];
  save: (store: KeyValueStore, item: T) => void;
  remove: (store: KeyValueStore, id: string) => void;
  /** Thêm các mục có mã chưa có; mục đã có giữ nguyên bản trên máy. Trả về số mục mới. */
  merge: (store: KeyValueStore, items: readonly T[]) => number;
}

export const newId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const cleanText = (text: string): string => text.replace(/\s+/g, " ").trim();

export function storedList<T extends { id: string }>(key: string, isItem: (value: unknown) => value is T): StoredList<T> {
  const parse = (value: unknown): T[] => (Array.isArray(value) ? value.filter(isItem) : []);
  const list = (store: KeyValueStore): T[] => {
    try {
      return parse(JSON.parse(store.get(key) ?? "[]"));
    } catch {
      return [];
    }
  };
  const write = (store: KeyValueStore, items: readonly T[]): void => store.set(key, JSON.stringify(items));
  return {
    key,
    parse,
    list,
    save: (store, item) => {
      const items = list(store);
      const at = items.findIndex((other) => other.id === item.id);
      write(store, at < 0 ? [...items, item] : items.map((other, i) => (i === at ? item : other)));
    },
    remove: (store, id) => write(store, list(store).filter((item) => item.id !== id)),
    merge: (store, items) => {
      const current = list(store);
      const ids = new Set(current.map((item) => item.id));
      const added = items.filter((item) => !ids.has(item.id) && ids.add(item.id));
      if (added.length > 0) write(store, [...current, ...added]);
      return added.length;
    },
  };
}

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
export const hasStrings = (value: Record<string, unknown>, keys: readonly string[]): boolean => keys.every((key) => typeof value[key] === "string");
