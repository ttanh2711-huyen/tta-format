import { addMonths, currentIssue, historyRows, HISTORY_HEADER, isoDocs, isoReview, LIST_HEADER, listRows, newIsoDoc, orderedDocs, reissued, reviewed, validateIsoDoc, validateIssue, type IsoDoc } from "./taiLieuIso";

const doc = (patch: Partial<IsoDoc> = {}): IsoDoc => ({ ...newIsoDoc(), maHieu: "QT-01", ten: "Quy trình mẫu", banHanh: [{ lan: "01", ngayHieuLuc: "2026-01-05", noiDung: "Ban hành lần đầu" }], ...patch });

it("cộng tháng, ngày không có thì lấy cuối tháng", () => {
  expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
  expect(addMonths("2026-12-15", 12)).toBe("2027-12-15");
  expect(addMonths("2027-08-31", 6)).toBe("2028-02-29");
});

it("thiếu mã, tên, lần ban hành, ngày hiệu lực hoặc trùng mã thì báo", () => {
  expect(validateIsoDoc(newIsoDoc(), [])).toHaveLength(4);
  expect(validateIsoDoc(doc(), [])).toEqual([]);
  expect(validateIsoDoc(doc({ maHieu: "qt-01 " }), [doc()]).join()).toContain("đã có");
  expect(validateIsoDoc(doc({ chuKy: NaN }), []).join()).toContain("Chu kỳ");
});

it("ban hành lại giữ lịch sử, đặt lại ngày rà soát theo chu kỳ", () => {
  const next = reissued(doc({ chuKy: 12, hanRaSoat: "2027-01-05" }), { lan: " 02 ", ngayHieuLuc: "2026-06-01", noiDung: "Sửa bước 3" });
  expect(currentIssue(next)).toEqual({ lan: "02", ngayHieuLuc: "2026-06-01", noiDung: "Sửa bước 3" });
  expect(next.banHanh).toHaveLength(2);
  expect(next.hanRaSoat).toBe("2027-06-01");
  expect(validateIssue({ lan: "01", ngayHieuLuc: "2026-06-01", noiDung: "" }, doc().banHanh).join()).toContain("đã có");
  expect(validateIssue({ lan: "02", ngayHieuLuc: "2025-06-01", noiDung: "" }, doc().banHanh).join()).toContain("trước lần");
});

it("rà soát: có chu kỳ thì đặt lần tới, không có thì để trống; hết hiệu lực thì thôi nhắc", () => {
  expect(reviewed(doc({ chuKy: 6 }), "2026-12-23")).toMatchObject({ ngayRaSoat: "2026-12-23", hanRaSoat: "2027-06-23" });
  expect(reviewed(doc({ hanRaSoat: "2026-12-01" }), "2026-12-23").hanRaSoat).toBe("");
  expect(isoReview(doc({ hanRaSoat: "2026-12-01", hetHieuLuc: "2026-12-02" })).xong).toBe(true);
});

it("danh mục và lịch sử", () => {
  const list = [doc({ id: "c", maHieu: "QT-10" }), doc({ id: "a", maHieu: "QT-2", hetHieuLuc: "2026-05-01", hanRaSoat: "2026-12-01" }), doc({ id: "b", maHieu: "QT-3", hanRaSoat: "2027-01-05" })];
  expect(orderedDocs(list).map((d) => d.id)).toEqual(["b", "c", "a"]);
  const rows = listRows(list);
  expect(rows.every((r) => r.length === LIST_HEADER.length)).toBe(true);
  expect(rows[1]).toEqual(["1", "QT-3", "Quy trình mẫu", "", "01", "05/01/2026", "", "05/01/2027", "Còn hiệu lực"]);
  expect(rows[3].slice(7)).toEqual(["", "Hết hiệu lực từ ngày 01/05/2026"]);
  expect(historyRows([reissued(doc(), { lan: "02", ngayHieuLuc: "2026-06-01", noiDung: "Sửa" })])).toEqual([[...HISTORY_HEADER], ["1", "QT-01", "Quy trình mẫu", "01", "05/01/2026", "Ban hành lần đầu"], ["2", "QT-01", "Quy trình mẫu", "02", "01/06/2026", "Sửa"]]);
});

it("bỏ dữ liệu hỏng", () => {
  expect(isoDocs.parse([doc(), doc({ banHanh: [] }), doc({ hanRaSoat: "x" }), {}, null])).toHaveLength(1);
});
