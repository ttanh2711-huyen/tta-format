import { ND30 } from "../standards/nd30/profile";
import { newTthc, tthcFiles } from "./hoSoTTHC";
import { newTask, tasks } from "./nhiemVu";
import { emptyIncoming, saveIncoming } from "./soVanBanDen";
import type { KeyValueStore } from "./storage";
import { isoDocs, newIsoDoc, type IsoDoc } from "./taiLieuIso";
import { dueItems } from "./viecDenHan";

const memory = (): KeyValueStore => {
  const map = new Map<string, string>();
  return { get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v), remove: (k) => void map.delete(k) };
};
const TODAY = "2026-12-23";
const iso = (id: string, hanRaSoat: string): IsoDoc => ({ ...newIsoDoc(), id, maHieu: id, ten: "Tài liệu", banHanh: [{ lan: "01", ngayHieuLuc: "2026-01-05", noiDung: "" }], hanRaSoat });

it("gộp việc của mọi sổ, hạn gần nhất trước, chỉ mở mục có việc", () => {
  const store = memory();
  const den = (thoiHan: string, soKyHieu: string): void => void saveIncoming(store, ND30, { ...emptyIncoming("2026-12-01"), trichYeu: "Công văn", thoiHan, soKyHieu });
  den("2026-12-25", "sắp");
  den("2026-12-21", "quá 2");
  den("2026-12-20", "quá 3");
  tasks.save(store, { ...newTask(), noiDung: "Việc xa", han: "2027-03-01" });
  tthcFiles.save(store, { ...newTthc("2026-12-07"), tenTTHC: "Thủ tục A", linhVuc: "Đê điều", maHoSo: "HS1", soNgay: 10 });
  tthcFiles.save(store, { ...newTthc("2026-12-07"), tenTTHC: "Thủ tục A", linhVuc: "Đê điều", maHoSo: "HS2", soNgay: 10, boSung: [{ thongBao: "2026-12-10", nhanDu: "" }] });
  tthcFiles.save(store, { ...newTthc("2026-12-07"), tenTTHC: "Thủ tục A", linhVuc: "Đê điều", maHoSo: "HS3", soNgay: 5, ketQua: "traKetQua", ngayXong: "2026-12-10" });
  const due = dueItems(store, ND30, TODAY);
  expect(due.overdue.map((e) => e.name)).toEqual(["quá 3", "quá 2", "TTHC: HS1"]);
  expect(due.soon.map((e) => e.name)).toEqual(["sắp", "Chờ bổ sung: HS2"]);
  expect(due.targets.map((t) => t.target)).toEqual(["register", "tthc"]);
});

it("tài liệu ISO báo trước 15 ngày, tài liệu hết hiệu lực thì không báo", () => {
  const store = memory();
  isoDocs.save(store, iso("QT-01", "2027-01-07"));
  isoDocs.save(store, iso("QT-02", "2027-01-08"));
  isoDocs.save(store, { ...iso("QT-03", "2026-12-01"), hetHieuLuc: "2026-12-10" });
  const due = dueItems(store, ND30, TODAY);
  expect(due.soon.map((e) => e.name)).toEqual(["Rà soát tài liệu QT-01"]);
  expect(due.overdue).toEqual([]);
});
