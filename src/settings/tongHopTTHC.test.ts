import { newTthc, type TthcFile } from "./hoSoTTHC";
import { asOf, lastClosed, pending, periodReport, periodsOf, received, reportNotes, solved, SUMMARY_HEAD, SUMMARY_HEADER, summaryRows, type PeriodReport } from "./tongHopTTHC";
import { layoutHead } from "../checker/exportDocx";

const file = (patch: Partial<TthcFile>): TthcFile => ({ ...newTthc("2026-12-01"), tenTTHC: "Thủ tục A", linhVuc: "Đê điều", soNgay: 5, hinhThuc: "trucTiep", ...patch });
const report = (list: TthcFile[], tu = "2026-11-15", den = "2026-12-14", today = "2026-12-23"): PeriodReport => {
  const r = periodReport(list, [], tu, den, today);
  if (!r) throw new Error("kỳ sai");
  return r;
};

describe("kỳ báo cáo", () => {
  it("mười hai kỳ, chốt từ ngày 15 đến ngày 14", () => {
    const list = periodsOf(2026);
    expect(list.map((p) => p.ten)).toEqual(["Tháng 1 năm 2026", "Tháng 2 năm 2026", "Quý I năm 2026", "Tháng 4 năm 2026", "Tháng 5 năm 2026", "06 tháng đầu năm 2026", "Tháng 7 năm 2026", "Tháng 8 năm 2026", "Quý III năm 2026", "Tháng 10 năm 2026", "Tháng 11 năm 2026", "Năm 2026"]);
    const range = (i: number): string => `${list[i].tu} ${list[i].den}`;
    expect(range(0)).toBe("2025-12-15 2026-01-14");
    expect(range(1)).toBe("2026-01-15 2026-02-14");
    expect(range(2)).toBe("2025-12-15 2026-03-14");
    expect(range(5)).toBe("2025-12-15 2026-06-14");
    expect(range(8)).toBe("2026-06-15 2026-09-14");
    expect(range(11)).toBe("2025-12-15 2026-12-14");
  });

  it("kỳ mở sẵn là kỳ vừa chốt số", () => {
    expect(lastClosed("2026-12-23").ten).toBe("Năm 2026");
    expect(lastClosed("2026-12-14").ten).toBe("Tháng 11 năm 2026");
    expect(lastClosed("2027-01-05").ten).toBe("Năm 2026");
  });
});

describe("Biểu 07a", () => {
  const list = [
    file({ id: "kyTruoc", ngayNhan: "2026-11-10", ketQua: "traKetQua", ngayXong: "2026-11-16" }),
    file({ id: "xongTruocKy", ngayNhan: "2026-11-02", ketQua: "traKetQua", ngayXong: "2026-11-09" }),
    file({ id: "truoc", hinhThuc: "toanTrinh", ketQua: "traKetQua", ngayXong: "2026-12-04" }),
    file({ id: "dung", hinhThuc: "motPhan", ketQua: "traKetQua", ngayXong: "2026-12-08" }),
    file({ id: "quaHanChuaXong", hinhThuc: "buuChinh", ketQua: "traKetQua", ngayXong: "2026-12-16" }),
    file({ id: "trong", ngayNhan: "2026-12-10" }),
    file({ id: "sauKy", ngayNhan: "2026-12-15" }),
    file({ id: "cho", linhVuc: "Thủy lợi", boSung: [{ thongBao: "2026-12-02", nhanDu: "2026-12-20" }] }),
    file({ id: "dong", linhVuc: "thủy lợi", ketQua: "dong", ngayXong: "2026-12-10", boSung: [{ thongBao: "2026-12-02", nhanDu: "" }] }),
  ];

  it("đếm theo tình trạng ở cuối kỳ, không lấy những gì xảy ra sau kỳ", () => {
    const { tong, linhVuc } = report(list);
    expect(tong).toMatchObject({ kyTruoc: 1, nhan: { toanTrinh: 1, motPhan: 1, buuChinh: 1, trucTiep: 3 }, truocHan: 2, dungHan: 1, quaHan: 0, trongHan: 2, treHan: 1, khac: 1, choBoSung: 1 });
    // kyTruoc nhận 10/11, hạn 17/11, trả 16/11: trước hạn.
    expect(linhVuc.map((c) => c.linhVuc)).toEqual(["Đê điều", "Thủy lợi"]);
  });

  it("tổng nhận bằng đã giải quyết, đang giải quyết và đóng, dừng cộng lại", () => {
    for (const [tu, den] of [["2026-11-15", "2026-12-14"], ["2026-10-15", "2026-11-14"], ["2026-12-15", "2027-01-14"], ["2025-12-15", "2026-12-14"]]) {
      const r = report(list, tu, den);
      for (const c of [...r.linhVuc, r.tong]) expect(received(c)).toBe(solved(c) + pending(c) + c.khac);
    }
  });

  it("số từ kỳ trước chuyển qua bằng số đang giải quyết cuối kỳ trước", () => {
    expect(report(list).tong.kyTruoc).toBe(pending(report(list, "2026-10-15", "2026-11-14").tong));
    expect(report(list, "2026-12-15", "2027-01-14").tong.kyTruoc).toBe(pending(report(list).tong));
  });

  it("kỳ chưa hết thì xét quá hạn đến hôm nay", () => {
    const r = report([file({ ngayNhan: "2026-12-16" })], "2026-12-15", "2027-01-14", "2026-12-23");
    expect(r.tong).toMatchObject({ trongHan: 1, treHan: 0 });
    expect(reportNotes(r, "2026-12-23").join()).toContain("chưa hết");
  });

  it("hồ sơ hẹn lại xét theo ngày hẹn mới, nhưng kỳ trước lúc hẹn lại vẫn tính theo hạn cũ", () => {
    const f = file({ ngayGiaHan: "2026-12-07", hanGiaHan: "2026-12-20" });
    expect(report([f]).tong).toMatchObject({ trongHan: 1, henLai: 1 });
    expect(asOf(f, "2026-12-06")).toMatchObject({ ngayGiaHan: "", hanGiaHan: "" });
  });

  it("nói rõ chỗ biểu không có cột và không tự nhét vào cột khác", () => {
    const text = reportNotes(report(list), "2026-12-23").join(" ");
    expect(text).toContain("1 hồ sơ đóng hoặc dừng");
    expect(text).toContain("1 hồ sơ đang chờ bổ sung");
    expect(reportNotes(report([file({ ketQua: "traKetQua", ngayXong: "2026-12-04" })]), "2026-12-23")).toEqual([]);
  });

  it("khoảng ngày sai thì không lập bảng", () => {
    expect(periodReport(list, [], "2026-12-15", "2026-12-14", "2026-12-23")).toBeUndefined();
    expect(periodReport(list, [], "", "2026-12-14", "2026-12-23")).toBeUndefined();
  });

  it("bảng đủ 15 cột, đầu bảng ghép kín 15 cột ở mọi hàng", () => {
    const rows = summaryRows(report(list));
    expect(rows.every((r) => r.length === 15)).toBe(true);
    expect(rows[rows.length - 1].slice(0, 3)).toEqual(["", "TỔNG CỘNG", String(received(report(list).tong))]);
    for (const row of layoutHead(SUMMARY_HEAD)) expect(row.reduce((sum, c) => sum + c.cols, 0)).toBe(SUMMARY_HEADER.length);
  });
});
