import { slideFrom } from "./slide";

describe("hướng trượt khi đổi tab", () => {
  it("theo vị trí của tab; lần đầu hoặc bấm lại tab đang mở thì không trượt", () => {
    expect(slideFrom(0, 3)).toBe("right");
    expect(slideFrom(3, 1)).toBe("left");
    expect(slideFrom(2, 2)).toBeNull();
    expect(slideFrom(-1, 2)).toBeNull();
  });
});
