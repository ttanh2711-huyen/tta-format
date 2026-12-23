import { tthcFiles } from "../settings/hoSoTTHC";
import type { KeyValueStore } from "../settings/storage";
import { currentIssue, isoDocs } from "../settings/taiLieuIso";
import { bookRows } from "../settings/hoSoTTHC";
import { pasteIsoDocs, pasteText, pasteTthc, type PasteResult } from "./nhapSo";
import { dayInCell } from "./theoTieuDe";

const memory = (): KeyValueStore => {
  const map = new Map<string, string>();
  return { get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v), remove: (k) => void map.delete(k) };
};
const TODAY = "2026-12-23";
const FALLBACK = { linhVuc: "Đê điều", hinhThuc: "toanTrinh" as const };
const table = (...rows: string[][]): string => rows.map((r) => r.join("\t")).join("\n");
const paste = (store: KeyValueStore, text: string): PasteResult => {
  const r = pasteTthc(store, text, FALLBACK, TODAY);
  if ("error" in r) throw new Error(r.error);
  return r;
};
const HEAD = ["STT", "Mã hồ sơ", "Tên TTHC", "Người nộp", "Ngày tiếp nhận", "Ngày hẹn trả", "Ngày trả kết quả"];

it("đọc ngày trong ô, kể cả có giờ", () => {
  expect(dayInCell("08:30 05/01/2027")).toBe("2027-01-05");
  expect(dayInCell("2027-01-05 08:30")).toBe("2027-01-05");
  expect(dayInCell("12/25/2026")).toBe("");
  expect(dayInCell("")).toBe("");
});

describe("nhập hồ sơ TTHC", () => {
  it("bỏ dòng tên bảng, dòng số cột, dòng nhóm; báo dòng sai kèm số dòng", () => {
    const store = memory();
    const text = table(["DANH SÁCH HỒ SƠ"], HEAD, ["(1)", "(2)", "(3)", "(4)", "(5)", "(6)", "(7)"], ["I", "", "Nhóm A", "", "", "", ""], ["1", "HS1", "Thủ tục A", "Đơn vị X", "01/12/2026 08:00", "15/12/2026", "14/12/2026"], ["2", "HS2", "Thủ tục A", "", "02/12/2026", "", ""], ["3", "HS3", "Thủ tục A", "", "12/25/2026", "30/12/2026", ""]);
    const r = paste(store, text);
    expect(r).toMatchObject({ added: 1, updated: 0, existed: 0 });
    expect(r.errors).toHaveLength(2);
    expect(r.errors[0]).toMatch(/^Dòng 6: .*ngày hẹn trả/);
    expect(tthcFiles.list(store)[0]).toMatchObject({ maHoSo: "HS1", linhVuc: "Đê điều", nguoiNop: "Đơn vị X", ngayNhan: "2026-12-01", hanGiay: "2026-12-15", ketQua: "traKetQua", ngayXong: "2026-12-14" });
  });

  it("dán lại thì chỉ ghi thêm ngày trả, giữ thông tin đã nhập tay", () => {
    const store = memory();
    paste(store, table(HEAD, ["1", "HS1", "Thủ tục A", "", "01/12/2026", "15/12/2026", ""]));
    const [saved] = tthcFiles.list(store);
    tthcFiles.save(store, { ...saved, ghiChu: "Đã gọi điện" });
    expect(paste(store, table(HEAD, ["1", "hs1", "Tên khác", "", "01/12/2026", "15/12/2026", ""]))).toMatchObject({ added: 0, updated: 0, existed: 1 });
    expect(paste(store, table(HEAD, ["1", "HS1", "Thủ tục A", "", "01/12/2026", "15/12/2026", "16/12/2026"]))).toMatchObject({ added: 0, updated: 1 });
    expect(tthcFiles.list(store)).toHaveLength(1);
    expect(tthcFiles.list(store)[0]).toMatchObject({ ghiChu: "Đã gọi điện", tenTTHC: "Thủ tục A", ketQua: "traKetQua", ngayXong: "2026-12-16" });
  });

  it("không ghi đè hồ sơ đang chờ bổ sung, ngày ở tương lai, số căn cước", () => {
    const store = memory();
    paste(store, table(HEAD, ["1", "HS1", "Thủ tục A", "", "01/12/2026", "15/12/2026", ""]));
    tthcFiles.save(store, { ...tthcFiles.list(store)[0], boSung: [{ thongBao: "2026-12-02", nhanDu: "" }] });
    const r = paste(store, table(HEAD, ["1", "HS1", "Thủ tục A", "", "01/12/2026", "15/12/2026", "16/12/2026"], ["2", "HS2", "Thủ tục A", "", "01/12/2026", "15/12/2026", "05/01/2027"], ["3", "HS3", "Thủ tục A", "Người A 012345678901", "01/12/2026", "15/12/2026", ""]));
    expect(r).toMatchObject({ added: 0, updated: 0 });
    expect(r.errors.join(" ")).toMatch(/chờ bổ sung.*sau hôm nay.*căn cước/);
  });

  it("đọc lại được chính sổ do add-in xuất", () => {
    const store = memory();
    paste(store, table(HEAD, ["1", "HS1", "Thủ tục A", "Đơn vị X", "01/12/2026", "15/12/2026", "14/12/2026"]));
    const other = memory();
    expect(paste(other, table(...bookRows(tthcFiles.list(store), [])))).toMatchObject({ added: 1, errors: [] });
    expect(tthcFiles.list(other)[0]).toMatchObject({ maHoSo: "HS1", nguoiNop: "Đơn vị X", ngayNhan: "2026-12-01", hanGiay: "2026-12-15", ngayXong: "2026-12-14" });
  });

  it("thiếu cột bắt buộc thì nói rõ", () => {
    expect(pasteTthc(memory(), table(["STT", "Tên TTHC"], ["1", "A"]), FALLBACK, TODAY)).toHaveProperty("error");
    expect(pasteTthc(memory(), "", FALLBACK, TODAY)).toHaveProperty("error");
  });
});

it("nhập danh mục tài liệu ISO", () => {
  const store = memory();
  const text = table(["TT", "Mã hiệu", "Tên tài liệu", "Loại", "Lần ban hành/sửa đổi", "Ngày hiệu lực", "Phòng"], ["1", "QT-01", "Quy trình mẫu", "Quy trình", "02", "05/01/2026", "Phòng A"], ["2", "BM-01", "Biểu mẫu", "", "", "05/01/2026", ""]);
  const r = pasteIsoDocs(store, text);
  expect(r).toMatchObject({ added: 1, existed: 0 });
  expect("errors" in r && r.errors[0]).toContain("Dòng 3: Hãy nhập lần ban hành");
  const [doc] = isoDocs.list(store);
  expect(doc).toMatchObject({ maHieu: "QT-01", ten: "Quy trình mẫu", loai: "Quy trình", donVi: "Phòng A" });
  expect(currentIssue(doc)).toMatchObject({ lan: "02", ngayHieuLuc: "2026-01-05" });
  expect(pasteIsoDocs(store, text)).toMatchObject({ added: 0, existed: 1 });
});

it("lời báo nêu đủ số thêm, số cập nhật, số bỏ qua và vài lỗi đầu", () => {
  expect(pasteText({ added: 2, updated: 1, existed: 3, errors: [] }, "hồ sơ")).toBe("Đã thêm 2 hồ sơ, ghi ngày trả cho 1, giữ nguyên 3 đã có.");
  expect(pasteText({ added: 0, updated: 0, existed: 0, errors: Array(7).fill("Dòng x.") as string[] }, "hồ sơ")).toContain("7 dòng chưa nhập được.");
});
