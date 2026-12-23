import { browserStore } from "./storage";

describe("kho lưu trên máy", () => {
  it("bộ nhớ đầy thì báo và vẫn đọc được bản mới nhất trong phiên; ghi lại được thì dùng bản đã lưu", () => {
    const saved = new Map([["k", "cũ"]]);
    let full = true;
    Object.assign(globalThis, {
      window: {
        localStorage: {
          getItem: (key: string) => saved.get(key) ?? null,
          setItem: (key: string, value: string) => {
            if (full) throw new Error("QuotaExceededError");
            saved.set(key, value);
          },
          removeItem: (key: string) => saved.delete(key),
        },
      },
    });
    let warned = 0;
    const store = browserStore(() => (warned += 1));
    expect(store.get("k")).toBe("cũ");
    store.set("k", "mới");
    expect([store.get("k"), saved.get("k"), warned]).toEqual(["mới", "cũ", 1]);
    full = false;
    store.set("k", "mới hơn");
    expect([store.get("k"), saved.get("k"), warned]).toEqual(["mới hơn", "mới hơn", 1]);
    store.remove("k");
    expect(store.get("k")).toBeNull();
  });
});
