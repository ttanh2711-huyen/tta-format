import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import { exportConfig, importConfig } from "./exportImport";
import { addTerm, changeTerm, foldYearCounters, listCounters, listTerms, nextNumber, NO_TERM, numberingType, periodLabel, periodOf, recordNumber, removeTerm } from "./soVanBan";
import { memoryStore } from "./storage";

const at = (store: ReturnType<typeof memoryStore>, day: string, abbr: string): number => nextNumber(store, HD05, periodOf(store, HD05, day), abbr);

describe("số văn bản Đảng theo nhiệm kỳ (HD 05, I.3.1.1)", () => {
  it("sang năm mới đi tiếp, sang nhiệm kỳ mới về 01; văn bản ký trước ngày bắt đầu vẫn thuộc nhiệm kỳ cũ", () => {
    const store = memoryStore();
    expect(addTerm(store, HD05, "2025-06-15", true)).toBe("");
    recordNumber(store, HD05, periodOf(store, HD05, "2026-12-30"), "NQ", 41);
    expect(at(store, "2027-01-04", "NQ")).toBe(42);
    expect(addTerm(store, HD05, "2030-06-20", true)).toBe("");
    expect(at(store, "2030-06-20", "NQ")).toBe(1);
    expect(at(store, "2030-06-19", "NQ")).toBe(42);
  });

  it("chính quyền vẫn đếm theo năm", () => {
    const store = memoryStore();
    recordNumber(store, ND30, periodOf(store, ND30, "2026-12-30"), "QĐ", 41);
    expect(nextNumber(store, ND30, periodOf(store, ND30, "2027-01-04"), "QĐ")).toBe(1);
    expect([periodLabel(ND30, 2026), periodLabel(HD05, 20250615), periodLabel(HD05, NO_TERM)]).toEqual(["năm 2026", "nhiệm kỳ từ 15/6/2025", "nhiệm kỳ hiện tại"]);
  });

  it("bộ đếm theo năm của bản cũ gộp lại, giữ số lớn nhất; chạy lại không đổi", () => {
    const store = memoryStore();
    recordNumber(store, HD05, 2026, "BC", 12);
    recordNumber(store, HD05, 2027, "BC", 3);
    recordNumber(store, ND30, 2026, "BC", 9);
    foldYearCounters(store, HD05, "2027-01-04");
    foldYearCounters(store, ND30, "2027-01-04");
    foldYearCounters(store, HD05, "2027-01-04");
    expect(listCounters(store, HD05)).toEqual([{ year: NO_TERM, typeKey: "BC", last: 12 }]);
    expect(listCounters(store, ND30)).toEqual([{ year: 2026, typeKey: "BC", last: 9 }]);
    // Nhập ngày bắt đầu nhiệm kỳ: số đang ghi đi theo, kể cả công văn.
    recordNumber(store, HD05, NO_TERM, null, 7);
    addTerm(store, HD05, "2025-06-15", true);
    expect(listCounters(store, HD05).map((c) => [c.year, c.typeKey, c.last])).toEqual([[20250615, "-", 7], [20250615, "BC", 12]]);
  });

  it("sửa ngày thì số đi theo; xoá nhiệm kỳ không mất số; ngày trùng, ngày sai bị từ chối", () => {
    const store = memoryStore();
    addTerm(store, HD05, "2025-06-15", true);
    recordNumber(store, HD05, 20250615, "NQ", 5);
    expect(changeTerm(store, HD05, "2025-06-15", "2025-07-01")).toBe("");
    expect([listTerms(store, HD05), at(store, "2026-01-01", "NQ")]).toEqual([["2025-07-01"], 6]);
    expect(addTerm(store, HD05, "2025-07-01", true)).not.toBe("");
    expect(addTerm(store, HD05, "2025-02-30", true)).not.toBe("");
    removeTerm(store, HD05, "2025-07-01");
    expect([listTerms(store, HD05), at(store, "2026-01-01", "NQ")]).toEqual([[], 6]);
  });

  it("văn bản đại hội dùng một dãy số cho mọi tên loại", () => {
    expect([numberingType(HD05, "BC", "ĐH"), numberingType(HD05, "BB", " đh "), numberingType(HD05, "BC", "ĐU"), numberingType(ND30, "BC", "ĐH")]).toEqual(["ĐH", "ĐH", "BC", "BC"]);
  });

  it("đi cùng xuất, nhập cấu hình; tệp của bản cũ (đếm theo năm) vào nhiệm kỳ hiện tại", () => {
    const source = memoryStore();
    addTerm(source, HD05, "2025-06-15", true);
    recordNumber(source, HD05, 20250615, "NQ", 41);
    const target = memoryStore();
    recordNumber(target, HD05, NO_TERM, "BC", 4);
    importConfig(target, exportConfig(source));
    expect(listTerms(target, HD05)).toEqual(["2025-06-15"]);
    expect(listCounters(target, HD05).map((c) => [c.year, c.typeKey, c.last])).toEqual([[20250615, "BC", 4], [20250615, "NQ", 41]]);
    const old = JSON.parse(exportConfig(memoryStore())) as Record<string, unknown>;
    old.counters = { [HD05.id]: [{ year: 2026, typeKey: "NQ", last: 50 }] };
    delete old.terms;
    importConfig(target, JSON.stringify(old));
    expect(listCounters(target, HD05).find((c) => c.typeKey === "NQ")).toEqual({ year: 20250615, typeKey: "NQ", last: 50 });
  });
});
