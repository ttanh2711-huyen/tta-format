import { exportConfig, importConfig } from "./exportImport";
import { bookRows, BOOK_HEADER, dueOf, fileStatus, fileWarnings, missingHolidayYears, newTthc, orderedFiles, reminderOf, sameProcedure, statusLine, supplementReceived, tthcFiles, validateExtension, validateSupplement, validateTthc, type TthcFile } from "./hoSoTTHC";
import type { SpecialDay } from "./ngayLamViec";
import { bookEntries } from "./saoLuu";
import type { KeyValueStore } from "./storage";
import { isoDocs, newIsoDoc } from "./taiLieuIso";

const memory = (): KeyValueStore => {
  const map = new Map<string, string>();
  return { get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v), remove: (k) => void map.delete(k) };
};
const off = (ngay: string): SpecialDay => ({ id: ngay, ngay, loai: "nghi", ghiChu: "" });
// Thứ hai 07/12/2026 là ngày nhận mặc định.
const file = (patch: Partial<TthcFile> = {}): TthcFile => ({ ...newTthc("2026-12-07"), tenTTHC: "Thủ tục A", linhVuc: "Lĩnh vực A", soNgay: 10, ...patch });
const han = (f: TthcFile, special: SpecialDay[] = []): string => dueOf(f, special).han;

describe("hạn trả kết quả", () => {
  it("đếm ngày làm việc, không tính ngày nhận, trừ ngày nghỉ đã nhập", () => {
    expect(han(file())).toBe("2026-12-21");
    expect(han(file(), [off("2026-12-15")])).toBe("2026-12-22");
    expect(dueOf(file(), []).missingYears).toEqual([2026]);
    expect(dueOf(file(), [off("2026-12-15")]).missingYears).toEqual([]);
  });

  it("theo ngày lịch thì cộng thẳng và báo khi rơi vào ngày nghỉ", () => {
    expect(dueOf(file({ donVi: "lich", soNgay: 5 }), [])).toMatchObject({ han: "2026-12-12", roiNgayNghi: true });
    expect(dueOf(file({ donVi: "lich", soNgay: 7 }), [])).toMatchObject({ han: "2026-12-14", roiNgayNghi: false });
  });

  it("ngày trên giấy hẹn thay ngày tự tính, ngày hẹn lại thay cả hai", () => {
    expect(han(file({ hanGiay: "2026-12-24" }))).toBe("2026-12-24");
    expect(han(file({ hanGiay: "2026-12-24", ngayGiaHan: "2026-12-22", hanGiaHan: "2026-12-30" }))).toBe("2026-12-30");
  });

  it("chờ bổ sung thì không có hạn; nhận đủ thì tính lại từ đầu", () => {
    const waiting = file({ boSung: [{ thongBao: "2026-12-09", nhanDu: "" }] });
    expect(dueOf(waiting, [])).toMatchObject({ han: "", nguon: "cho" });
    // 10 ngày làm việc sau thứ hai 14/12.
    expect(han(supplementReceived(waiting, "2026-12-14", ""))).toBe("2026-12-28");
  });

  it("chế độ tính tiếp chỉ trừ thời gian chờ", () => {
    // Đã dùng 2 ngày (8, 9/12), còn 8 ngày sau 14/12.
    expect(han(file({ cachTinh: "tiep", boSung: [{ thongBao: "2026-12-09", nhanDu: "2026-12-14" }] }))).toBe("2026-12-24");
    // Thông báo sau khi đã hết hạn thì không được cộng thêm.
    expect(han(file({ cachTinh: "tiep", soNgay: 2, boSung: [{ thongBao: "2026-12-11", nhanDu: "2026-12-14" }] }))).toBe("2026-12-09");
    // Thông báo đúng ngày cuối: hết ngày, hạn là ngày nhận đủ.
    expect(han(file({ cachTinh: "tiep", soNgay: 2, boSung: [{ thongBao: "2026-12-09", nhanDu: "2026-12-14" }] }))).toBe("2026-12-14");
  });

  it("nhận đủ sau khi đã hẹn lại: bỏ ngày hẹn cũ nhưng vẫn nhớ đã dùng lần hẹn lại", () => {
    const next = supplementReceived(file({ hanGiay: "2026-12-20", ngayGiaHan: "2026-12-10", hanGiaHan: "2026-12-30", boSung: [{ thongBao: "2026-12-11", nhanDu: "" }] }), "2026-12-14", "");
    expect(next).toMatchObject({ hanGiay: "", hanGiaHan: "", ngayGiaHan: "2026-12-10" });
    expect(han(next)).toBe("2026-12-28");
  });
});

describe("tình trạng", () => {
  const paid = (ngayXong: string): TthcFile => file({ ketQua: "traKetQua", ngayXong });
  it.each([
    [file(), "2026-12-21", "trongHan", "Đến hạn hôm nay"],
    [file(), "2026-12-22", "treHan", "Quá hạn 1 ngày"],
    [paid("2026-12-18"), "2026-12-30", "truocHan", "Đã trả ngày 18/12/2026, trước hạn 3 ngày"],
    [paid("2026-12-21"), "2026-12-30", "dungHan", "Đã trả ngày 21/12/2026, đúng hạn"],
    [paid("2026-12-23"), "2026-12-30", "quaHan", "Đã trả ngày 23/12/2026, quá hạn 2 ngày"],
    [file({ ketQua: "dung", ngayXong: "2026-12-10" }), "2026-12-30", "ketThucKhac", "Đã dừng ngày 10/12/2026"],
    [file({ boSung: [{ thongBao: "2026-12-09", nhanDu: "" }] }), "2026-12-30", "choBoSung", "Chờ bổ sung từ ngày 09/12/2026, chưa tính hạn"],
  ])("%#", (f, today, status, text) => {
    expect(fileStatus(f, [], today)).toBe(status);
    expect(statusLine(f, [], today)).toBe(text);
  });

  it("nhắc ba mốc của Điều 19: thông báo 03 ngày làm việc, đóng sau 15 ngày, xin lỗi trước 01 ngày", () => {
    const special = [off("2026-01-01")];
    expect(fileWarnings(file({ boSung: [{ thongBao: "2026-12-10", nhanDu: "" }] }), special, "2026-12-11")).toEqual([]);
    expect(fileWarnings(file({ boSung: [{ thongBao: "2026-12-11", nhanDu: "" }] }), special, "2026-12-14").join()).toContain("sau 4 ngày làm việc");
    expect(fileWarnings(file({ boSung: [{ thongBao: "2026-12-09", nhanDu: "" }] }), special, "2026-12-24")).toEqual([]);
    expect(fileWarnings(file({ boSung: [{ thongBao: "2026-12-09", nhanDu: "" }] }), special, "2026-12-25").join()).toContain("đóng hồ sơ");
    expect(fileWarnings(file(), special, "2026-12-18").join()).toContain("chậm nhất ngày 20/12/2026");
    expect(fileWarnings(file(), special, "2026-12-21")).toEqual([]);
    expect(fileWarnings(file({ ngayGiaHan: "2026-12-18", hanGiaHan: "2026-12-23" }), special, "2026-12-22")).toEqual([]);
    expect(missingHolidayYears([file(), file({ soNgay: 30 }), file({ ketQua: "traKetQua", ngayXong: "2026-12-08" })], special)).toEqual([2027]);
    expect(missingHolidayYears([file({ hanGiay: "2026-12-20" })], [])).toEqual([]);
  });

  it("nhắc ở tab Nhanh theo hạn trả, khi chờ bổ sung thì theo ngày thứ 15", () => {
    expect(reminderOf(file(), [])).toEqual({ thoiHan: "2026-12-21", xong: false, cho: false });
    expect(reminderOf(file({ boSung: [{ thongBao: "2026-12-09", nhanDu: "" }] }), [])).toEqual({ thoiHan: "2026-12-24", xong: false, cho: true });
  });

  it("hồ sơ chưa xong đứng trước theo hạn", () => {
    const list = [file({ id: "xong", ketQua: "traKetQua", ngayXong: "2026-12-10" }), file({ id: "sau", soNgay: 20 }), file({ id: "truoc", soNgay: 3 })];
    expect(orderedFiles(list, []).map((f) => f.id)).toEqual(["truoc", "sau", "xong"]);
  });
});

describe("kiểm tra khi nhập", () => {
  it("thiếu tên, lĩnh vực, thời hạn thì báo", () => {
    expect(validateTthc(file({ tenTTHC: " ", linhVuc: "", soNgay: 0 }), [])).toHaveLength(3);
    expect(validateTthc(file(), [])).toEqual([]);
    expect(validateTthc(file({ soNgay: 0, hanGiay: "2026-12-20" }), [])).toEqual([]);
    expect(validateTthc(file({ soNgay: Number("1.5") }), []).join()).toContain("số ngày");
  });

  it("trùng mã, ngày ngược, trả kết quả khi còn chờ bổ sung", () => {
    expect(validateTthc(file({ maHoSo: "hs-1" }), [file({ id: "x", maHoSo: "HS-1" })]).join()).toContain("đã có");
    expect(validateTthc(file({ ketQua: "traKetQua", ngayXong: "2026-12-01" }), []).join()).toContain("trước ngày nhận");
    expect(validateTthc(file({ ketQua: "traKetQua", ngayXong: "" }), []).join()).toContain("chọn ngày trả");
    expect(validateTthc(file({ ketQua: "traKetQua", ngayXong: "2026-12-12", boSung: [{ thongBao: "2026-12-09", nhanDu: "" }] }), []).join()).toContain("chờ bổ sung");
    expect(validateTthc(file({ ketQua: "dong", ngayXong: "2026-12-30", boSung: [{ thongBao: "2026-12-09", nhanDu: "" }] }), [])).toEqual([]);
  });

  it("chặn dãy 12 chữ số giống số căn cước ở người nộp và ghi chú, không chặn mã hồ sơ, số điện thoại", () => {
    expect(validateTthc(file({ nguoiNop: "Người A 012345678901" }), []).join()).toContain("căn cước");
    expect(validateTthc(file({ ghiChu: "012 345 678 901" }), []).join()).toContain("căn cước");
    expect(validateTthc(file({ maHoSo: "000.00.00.H00-261207-0001", ghiChu: "0123456789" }), [])).toEqual([]);
  });

  it("bổ sung: ngày thông báo sau ngày nhận hoặc lần nhận đủ trước", () => {
    const f = file({ boSung: [{ thongBao: "2026-12-09", nhanDu: "2026-12-14" }] });
    expect(validateSupplement(f, 1, { thongBao: "2026-12-10", nhanDu: "" }).join()).toContain("14/12/2026");
    expect(validateSupplement(f, 1, { thongBao: "2026-12-15", nhanDu: "2026-12-14" })).toHaveLength(1);
    expect(validateSupplement(f, 1, { thongBao: "2026-12-15", nhanDu: "" })).toEqual([]);
  });

  it("hẹn lại: ngày mới phải sau hạn hiện tại", () => {
    expect(validateExtension(file(), "2026-12-18", "2026-12-21", []).join()).toContain("21/12/2026");
    expect(validateExtension(file(), "2026-12-18", "2026-12-25", [])).toEqual([]);
    expect(validateExtension(file(), "", "2026-12-25", [])).toHaveLength(1);
  });

  it("thủ tục đã có thì lấy lại thông tin của hồ sơ gần nhất", () => {
    expect(sameProcedure([file({ soNgay: 5 }), file({ soNgay: 7, coQuan: "Đơn vị B" })], " thủ tục  a ")).toMatchObject({ soNgay: 7, coQuan: "Đơn vị B", linhVuc: "Lĩnh vực A" });
    expect(sameProcedure([file()], "")).toBeUndefined();
  });
});

it("sổ đủ 11 cột của Mẫu số 08, để trống địa chỉ và ký nhận", () => {
  const rows = bookRows([file({ maHoSo: "B", ngayNhan: "2026-12-08" }), file({ maHoSo: "A", ketQua: "traKetQua", ngayXong: "2026-12-18", cachNhan: "Trực tiếp" }), file({ maHoSo: "C", ngayNhan: "2026-12-09", boSung: [{ thongBao: "2026-12-10", nhanDu: "" }] })], []);
  expect(rows[0]).toEqual([...BOOK_HEADER]);
  expect(rows.every((r) => r.length === 11)).toBe(true);
  expect(rows[1]).toEqual(["1", "A", "Thủ tục A", "", "", "", "07/12/2026", "21/12/2026", "18/12/2026", "Trực tiếp", ""]);
  expect(rows[3][7]).toBe("Chờ bổ sung");
});

it("sao lưu, nhập lại không nhân đôi, bỏ dòng hỏng và tính vào nhắc sao lưu", () => {
  const from = memory();
  const to = memory();
  tthcFiles.save(from, file({ id: "a" }));
  isoDocs.save(from, { ...newIsoDoc(), id: "b", maHieu: "QT-01", ten: "Quy trình mẫu", banHanh: [{ lan: "01", ngayHieuLuc: "2026-01-05", noiDung: "" }] });
  expect(bookEntries(from)).toBe(2);
  expect(importConfig(to, exportConfig(from))).toMatchObject({ ok: true, tthc: 1, isoDocs: 1 });
  expect(importConfig(to, exportConfig(from))).toMatchObject({ tthc: 0, isoDocs: 0 });
  expect(tthcFiles.parse([{}, file({ soNgay: 0 }), file({ ketQua: "dong" }), { ...file(), hinhThuc: "khac" }, { ...file(), boSung: [{ thongBao: "" }] }, file()])).toHaveLength(1);
});
