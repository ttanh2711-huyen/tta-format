import { FOLD_FROM_CHARS, isLongNote } from "./foldNotes";

describe("thu gọn ghi chú dài", () => {
  it("chỉ thu gọn ghi chú dài hơn ngưỡng; khoảng trắng hai đầu không tính", () => {
    expect(isLongNote("Chưa có hồ sơ nào.")).toBe(false);
    expect(isLongNote("a".repeat(FOLD_FROM_CHARS))).toBe(false);
    expect(isLongNote("a".repeat(FOLD_FROM_CHARS + 1))).toBe(true);
    expect(isLongNote(`   ${"a".repeat(FOLD_FROM_CHARS)}   `)).toBe(false);
  });
});
