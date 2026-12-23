import { addBases, basisInsertLines, basisState, listBases, removeBasis, updateBasis } from "./canCu";
import { exportConfig, importConfig } from "./exportImport";
import { daysBetween, isIsoDay, isoDay, vnDay } from "./ngay";
import { memoryStore } from "./storage";

describe("ngày dạng yyyy-mm-dd", () => {
  it("nhận ngày có thật, tính khoảng cách qua cuối tháng, cuối năm, năm nhuận", () => {
    expect([isIsoDay("2028-02-29"), isIsoDay("2026-02-29"), isIsoDay("2026-1-5"), isIsoDay("")]).toEqual([true, false, false, false]);
    expect([daysBetween("2026-12-31", "2027-01-01"), daysBetween("2028-02-28", "2028-03-01"), daysBetween("2026-03-10", "2026-03-01")]).toEqual([1, 2, -9]);
    expect([vnDay("2026-01-05"), vnDay("")]).toEqual(["05/01/2026", ""]);
    // Theo giờ máy: 0 giờ 30 phút sáng vẫn là ngày đó, không lùi về hôm trước như giờ UTC.
    expect(isoDay(new Date(2026, 0, 5, 0, 30))).toBe("2026-01-05");
  });
});

describe("kho căn cứ", () => {
  it("mặc định trống; thêm nhiều dòng, bỏ dấu cuối và gạch đầu dòng, không thêm trùng", () => {
    const store = memoryStore();
    expect(listBases(store)).toEqual([]);
    expect(addBases(store, ["- Căn cứ A;", "", "Căn cứ B.", "căn cứ a"], "2026-12-01")).toBe(2);
    expect(listBases(store).map((b) => [b.text, b.checkedOn])).toEqual([["Căn cứ A", "2026-12-01"], ["Căn cứ B", "2026-12-01"]]);
    expect(addBases(store, ["Căn cứ C"], "2026-02-30")).toBe(1);
    expect(listBases(store)[2].checkedOn).toBe("");
  });

  it("nhắc khi chưa kiểm tra hiệu lực hoặc đã quá 180 ngày", () => {
    const store = memoryStore();
    addBases(store, ["Căn cứ A"]);
    const [basis] = listBases(store);
    expect(basisState(basis, "2026-12-23")).toBe("unchecked");
    updateBasis(store, basis.id, { checkedOn: "2026-06-26" });
    expect(basisState(listBases(store)[0], "2026-12-23")).toBe("ok");
    expect(basisState(listBases(store)[0], "2026-12-24")).toBe("stale");
    updateBasis(store, basis.id, { text: "  ", note: " đã sửa đổi " });
    expect(listBases(store)[0]).toMatchObject({ text: "Căn cứ A", note: "đã sửa đổi" });
    removeBasis(store, basis.id);
    expect(listBases(store)).toEqual([]);
  });

  it("đánh dấu không còn dùng, bỏ đánh dấu; dữ liệu cũ không có trường này vẫn đọc được và đi kèm xuất nhập", () => {
    const store = memoryStore();
    addBases(store, ["Căn cứ A"], "2026-12-01");
    const [basis] = listBases(store);
    expect(basis).not.toHaveProperty("replacedBy");
    updateBasis(store, basis.id, { replacedBy: " hết hiệu lực " });
    expect(basisState(listBases(store)[0], "2026-12-23")).toBe("replaced");
    const other = memoryStore();
    importConfig(other, exportConfig(store));
    expect(listBases(other)[0].replacedBy).toBe("hết hiệu lực");
    updateBasis(store, basis.id, { replacedBy: "" });
    expect(basisState(listBases(store)[0], "2026-12-23")).toBe("ok");
  });

  it("dòng chèn: dấu ; và . theo chuẩn, chuẩn Đảng có gạch đầu dòng", () => {
    expect(basisInsertLines(["Căn cứ A;", "Căn cứ B"], false)).toEqual(["Căn cứ A;", "Căn cứ B."]);
    expect(basisInsertLines(["Căn cứ A", "- Căn cứ B."], true)).toEqual(["- Căn cứ A;", "- Căn cứ B."]);
  });

  it("đi kèm xuất, nhập cấu hình; nhập lại không nhân đôi; mục sai cấu trúc bị bỏ", () => {
    const from = memoryStore();
    addBases(from, ["Căn cứ A", "Căn cứ B"], "2026-12-01");
    const to = memoryStore();
    addBases(to, ["Căn cứ A"]);
    expect(importConfig(to, exportConfig(from)).bases).toBe(1);
    expect(importConfig(to, exportConfig(from)).bases).toBe(0);
    const broken = JSON.parse(exportConfig(from)) as Record<string, unknown>;
    broken.bases = [{ id: "x", text: 5 }, "chữ", null];
    expect(importConfig(memoryStore(), JSON.stringify(broken))).toMatchObject({ ok: true, bases: 0 });
  });
});
