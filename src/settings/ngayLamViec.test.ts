import { addSpecialDays, isWorkingDay, listSpecialDays, weekdayOf, workingDaysBetween, workingDeadline } from "./ngayLamViec";
import { memoryStore } from "./storage";

// 23/12/2026 là thứ tư.
describe("tính hạn theo ngày làm việc", () => {
  it("không tính ngày nhận, trừ thứ bảy và chủ nhật; chọn tính cả ngày nhận thì sớm một ngày làm việc", () => {
    expect(weekdayOf("2026-12-23")).toBe("thứ tư");
    expect(workingDeadline("2026-12-23", 1, [])?.han).toBe("2026-12-24");
    expect(workingDeadline("2026-12-23", 3, [])?.han).toBe("2026-12-28");
    expect(workingDeadline("2026-12-23", 3, [], true)?.han).toBe("2026-12-25");
    expect(workingDeadline("2026-12-26", 1, [], true)?.han).toBe("2026-12-28");
  });

  it("trừ ngày nghỉ, tính ngày làm bù, báo năm chưa nhập ngày nghỉ", () => {
    const store = memoryStore();
    expect(addSpecialDays(store, "2026-12-24", "2026-12-25", "nghi", " nghỉ thử ")).toEqual({ added: 2 });
    expect(addSpecialDays(store, "2026-12-26", "", "lamBu", "")).toEqual({ added: 1 });
    const special = listSpecialDays(store);
    expect([isWorkingDay("2026-12-24", special), isWorkingDay("2026-12-26", special), isWorkingDay("2026-12-27", special)]).toEqual([false, true, false]);
    const deadline = workingDeadline("2026-12-23", 2, special);
    expect(deadline).toMatchObject({ han: "2026-12-28", missingYears: [] });
    expect(deadline?.special.map((d) => [d.ngay, d.loai, d.ghiChu])).toEqual([["2026-12-24", "nghi", "nghỉ thử"], ["2026-12-25", "nghi", "nghỉ thử"], ["2026-12-26", "lamBu", ""]]);
    expect(workingDeadline("2026-12-30", 5, special)?.missingYears).toEqual([2027]);
    expect(workingDaysBetween("2026-12-23", "2026-12-28", special)).toBe(2);
    expect(workingDaysBetween("2026-12-28", "2026-12-23", special)).toBe(0);
  });

  it("nhập lại ngày đã có thì thay, không thêm dòng; ngày sai thì báo", () => {
    const store = memoryStore();
    addSpecialDays(store, "2027-01-01", "", "nghi", "A");
    addSpecialDays(store, "2027-01-01", "", "nghi", "B");
    expect(listSpecialDays(store).map((d) => d.ghiChu)).toEqual(["B"]);
    expect(addSpecialDays(store, "", "", "nghi", "")).toHaveProperty("error");
    expect(addSpecialDays(store, "2027-02-10", "2027-02-01", "nghi", "")).toHaveProperty("error");
    expect(addSpecialDays(store, "2027-01-01", "2027-12-31", "nghi", "")).toHaveProperty("error");
    expect([workingDeadline("2026-12-23", 0, []), workingDeadline("2026-12-23", 1.5, []), workingDeadline("", 3, [])]).toEqual([undefined, undefined, undefined]);
  });
});
