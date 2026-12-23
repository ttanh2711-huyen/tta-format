import { exportConfig, importConfig } from "./exportImport";
import { memoryStore } from "./storage";
import { listOldNames, oldNamesFromText, oldNamesToText, saveOldNames } from "./tenCu";

describe("danh sách tên cũ", () => {
  it("mặc định trống; đọc từng dòng, tên mới có thể bỏ trống, dòng trùng lấy dòng sau", () => {
    expect(listOldNames(memoryStore())).toEqual([]);
    const { names, problems } = oldNamesFromText("Chi cục A  => Chi cục B\n\nHuyện C\nchi cục a → Chi cục D\nABC => X\nSở Y => sở y");
    expect(names).toEqual([{ from: "chi cục a", to: "Chi cục D" }, { from: "Huyện C", to: "" }]);
    expect(problems).toHaveLength(2);
    expect(oldNamesToText(names)).toBe("chi cục a => Chi cục D\nHuyện C");
  });

  it("đi kèm xuất, nhập cấu hình; nhập không đè tên đang có; dữ liệu hỏng thì coi như trống", () => {
    const from = memoryStore();
    saveOldNames(from, [{ from: "Chi cục A", to: "Chi cục B" }, { from: "Huyện C", to: "" }]);
    const to = memoryStore();
    saveOldNames(to, [{ from: "Chi cục A", to: "Chi cục Z" }]);
    expect(importConfig(to, exportConfig(from)).oldNames).toBe(1);
    expect(listOldNames(to)).toEqual([{ from: "Chi cục A", to: "Chi cục Z" }, { from: "Huyện C", to: "" }]);
    to.set("nd30.tenCu", "{hỏng");
    expect(listOldNames(to)).toEqual([]);
  });
});
