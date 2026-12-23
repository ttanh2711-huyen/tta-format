import { exportConfig, importConfig } from "./exportImport";
import { dossiers, dossierState, nextLevel, opinionProblems, opinionRows, progressRows, validateStep, type Dossier, type SubmitStep } from "./hoSoTrinh";
import { addSpecialDays, listSpecialDays } from "./ngayLamViec";
import { backupState, markBackup, snoozeBackup } from "./saoLuu";
import { memoryStore } from "./storage";
import { rounds } from "../tongHop/tongHop";

const step = (over: Partial<SubmitStep> = {}): SubmitStep => ({ cap: "Lãnh đạo phòng", ngayTrinh: "2026-12-21", ngayTra: "", ketQua: "", lyDo: "", ...over });
const dossier = (over: Partial<Dossier> = {}): Dossier => ({ id: "h1", ten: "Tờ trình A", soKyHieu: "", han: "", xong: false, buoc: [], yKien: [], ...over });

describe("tiến trình trình duyệt", () => {
  it("đồng ý thì gợi ý cấp sau, trả lại thì gợi ý trình lại cấp đó", () => {
    expect(nextLevel(dossier())).toBe("Lãnh đạo phòng");
    expect(nextLevel(dossier({ buoc: [step({ ketQua: "dat", ngayTra: "2026-12-22" })] }))).toBe("Lãnh đạo Chi cục");
    expect(nextLevel(dossier({ buoc: [step({ cap: "Lãnh đạo Chi cục", ketQua: "tra", ngayTra: "2026-12-22", lyDo: "x" })] }))).toBe("Lãnh đạo Chi cục");
    expect(nextLevel(dossier({ buoc: [step({ cap: "Sở", ketQua: "dat", ngayTra: "2026-12-22" })] }))).toBe("");
  });

  it("báo thiếu ngày trả, thiếu lý do trả, ngày đi lùi", () => {
    expect(validateStep(step())).toEqual([]);
    expect(validateStep(step({ ketQua: "tra" }))).toEqual(["Hãy chọn ngày trả.", "Hãy ghi lý do trả lại."]);
    expect(validateStep(step({ ketQua: "dat", ngayTra: "2026-12-20" }))).toEqual(["Ngày trả không được trước ngày trình."]);
    expect(validateStep(step({ ngayTra: "2026-12-22" }))).toEqual(["Đã có ngày trả thì hãy chọn kết quả."]);
    expect(validateStep(step(), step({ ketQua: "tra", ngayTra: "2026-12-22" }))).toEqual(["Ngày trình không được trước lần trình liền trước."]);
  });

  it("cho biết đang ở cấp nào bao nhiêu ngày làm việc; bảng đếm lần trình theo từng cấp", () => {
    expect(dossierState(dossier({ buoc: [step()] }), "2026-12-28", [])).toBe("Đang ở Lãnh đạo phòng từ 21/12/2026, 5 ngày làm việc");
    const d = dossier({ buoc: [step({ ketQua: "tra", ngayTra: "2026-12-22", lyDo: "Bổ sung số liệu" }), step({ ngayTrinh: "2026-12-23", ngayTra: "2026-12-24", ketQua: "dat" }), step({ cap: "Lãnh đạo Chi cục", ngayTrinh: "2026-12-24" })] });
    expect(progressRows([d, dossier({ ten: "B" })], []).slice(1)).toEqual([
      ["1", "Tờ trình A", "", "1", "Lãnh đạo phòng", "21/12/2026", "22/12/2026", "1", "Trả lại", "Bổ sung số liệu"],
      ["2", "Tờ trình A", "", "2", "Lãnh đạo phòng", "23/12/2026", "24/12/2026", "1", "Đồng ý", ""],
      ["3", "Tờ trình A", "", "1", "Lãnh đạo Chi cục", "24/12/2026", "", "", "Đang chờ", ""],
      ["4", "B", "", "", "", "", "", "", "Chưa trình", ""],
    ]);
  });
});

describe("bảng tiếp thu, giải trình", () => {
  it("chỗ thiếu ghi […] và được báo; tiếp thu toàn bộ thì không bắt buộc lý do", () => {
    const list = [
      { coQuan: "Đơn vị A", noiDung: "Sửa mục 1", xuLy: "tiepThu", giaiTrinh: "" },
      { coQuan: "Đơn vị B", noiDung: "Bỏ mục 2", xuLy: "giaiTrinh", giaiTrinh: "" },
      { coQuan: "Đơn vị C", noiDung: "Thêm mục 3", xuLy: "", giaiTrinh: "" },
    ] as const;
    expect(opinionRows(list).slice(1).map((r) => r.slice(3))).toEqual([["Tiếp thu", ""], ["Giải trình", "[…]"], ["[…]", "[…]"]]);
    expect(opinionProblems(list)).toEqual(["Ý kiến 2 thiếu lý do giải trình.", "Ý kiến 3 thiếu tiếp thu hay giải trình."]);
  });
});

describe("sao lưu", () => {
  it("chuyển hồ sơ trình, ngày nghỉ, đợt tổng hợp sang máy khác; nhập lại không trùng, dữ liệu hỏng bị bỏ", () => {
    const from = memoryStore();
    dossiers.save(from, dossier({ buoc: [step()] }));
    addSpecialDays(from, "2027-01-01", "", "nghi", "");
    rounds.save(from, { id: "r1", ten: "Báo cáo", ky: "tháng 11", donViTinh: "", donVi: ["Xã A"], nop: [] });
    const to = memoryStore();
    addSpecialDays(to, "2027-01-01", "", "nghi", "đã có");
    expect(importConfig(to, exportConfig(from))).toMatchObject({ ok: true, dossiers: 1, specialDays: 0, rounds: 1 });
    expect(importConfig(to, exportConfig(from))).toMatchObject({ dossiers: 0, specialDays: 0, rounds: 0 });
    expect(dossiers.list(to)).toEqual(dossiers.list(from));
    expect(listSpecialDays(to).map((d) => d.ghiChu)).toEqual(["đã có"]);
    expect(dossiers.parse([dossier({ han: "hôm qua" }), { id: "x" }, null, dossier({ buoc: [{ cap: "A" } as never] })])).toEqual([]);
  });

  it("nhắc khi có sổ mà chưa sao lưu hoặc quá 14 ngày; hoãn thì 3 ngày sau nhắc lại", () => {
    const store = memoryStore();
    expect(backupState(store, "2026-12-23").due).toBe(false);
    dossiers.save(store, dossier());
    expect(backupState(store, "2026-12-23")).toMatchObject({ due: true, last: "" });
    snoozeBackup(store, "2026-12-23");
    expect([backupState(store, "2026-12-25").due, backupState(store, "2026-12-26").due]).toEqual([false, true]);
    markBackup(store, "2026-12-26");
    expect([backupState(store, "2027-01-08").due, backupState(store, "2027-01-09").due]).toEqual([false, true]);
  });
});
