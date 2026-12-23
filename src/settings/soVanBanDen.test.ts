import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import { exportConfig, importConfig } from "./exportImport";
import { dueEntries, dueState, dueText, emptyIncoming, INCOMING_HEADER, incomingRows, incomingYears, listIncoming, nextIncomingNumber, removeIncoming, saveIncoming, TRACKING_HEADER, trackingRows, validateIncoming, type IncomingInput } from "./soVanBanDen";
import { memoryStore } from "./storage";

const TODAY = "2026-12-23";
const input = (over: Partial<IncomingInput> = {}): IncomingInput => ({ ...emptyIncoming("2026-12-20"), soDen: "7", tacGia: "Cơ quan A", soKyHieu: "12/CV-A", ngayVanBan: "2026-12-18", trichYeu: "Công văn về việc B", donViNhan: "Phòng C", ...over });

describe("sổ văn bản đến", () => {
  it("ghi, sửa, xoá, liệt kê mới nhất trước, theo năm và theo chuẩn riêng; số đến kế tiếp trong năm", () => {
    const store = memoryStore();
    const a = saveIncoming(store, ND30, input());
    saveIncoming(store, ND30, input({ soDen: "12", ngayDen: "2026-12-21" }));
    saveIncoming(store, ND30, input({ soDen: "3", ngayDen: "2027-01-04" }));
    expect(listIncoming(store, ND30, 2026).map((e) => e.soDen)).toEqual(["12", "7"]);
    expect(incomingYears(store, ND30)).toEqual([2027, 2026]);
    expect([nextIncomingNumber(store, ND30, 2026), nextIncomingNumber(store, ND30, 2027), nextIncomingNumber(store, ND30, 2028)]).toEqual([13, 4, 1]);
    saveIncoming(store, ND30, { ...a, tienDo: "đang soạn" }, a.id);
    expect(listIncoming(store, ND30, 2026)).toHaveLength(2);
    expect(listIncoming(store, ND30, 2026)[1].tienDo).toBe("đang soạn");
    removeIncoming(store, ND30, a.id);
    expect(listIncoming(store, ND30, 2026)).toHaveLength(1);
    expect(listIncoming(store, HD05)).toEqual([]);
  });

  it("báo lỗi nhập: thiếu ngày đến, thiếu trích yếu, số đến không phải số, hạn trước ngày đến", () => {
    expect(validateIncoming(input())).toEqual([]);
    expect(validateIncoming(input({ ngayDen: "", trichYeu: " ", soDen: "7a" }))).toHaveLength(3);
    expect(validateIncoming(input({ thoiHan: "2026-12-19" }))).toEqual(["Thời hạn giải quyết không được trước ngày đến."]);
  });

  it("nhắc hạn: quá hạn, trong 3 ngày, còn xa; đã giải quyết hoặc không có hạn thì không nhắc", () => {
    const state = (thoiHan: string, xong = false) => dueState({ thoiHan, xong }, TODAY);
    expect(["2026-12-22", "2026-12-23", "2026-12-26", "2026-12-27", ""].map((d) => state(d))).toEqual(["overdue", "soon", "soon", "later", "none"]);
    expect(state("2026-12-01", true)).toBe("none");
    expect(dueText({ thoiHan: "2026-12-20", xong: false }, TODAY)).toBe("quá hạn 3 ngày (hạn 20/12/2026)");
    expect(dueText({ thoiHan: TODAY, xong: false }, TODAY)).toBe("đến hạn hôm nay (23/12/2026)");
    const store = memoryStore();
    saveIncoming(store, ND30, input({ thoiHan: "2026-12-25", soKyHieu: "sắp" }));
    saveIncoming(store, ND30, input({ thoiHan: "2026-12-21", soKyHieu: "quá 2" }));
    saveIncoming(store, ND30, input({ thoiHan: "2026-12-20", soKyHieu: "quá 3" }));
    const due = dueEntries(store, ND30, TODAY);
    expect(due.overdue.map((e) => e.soKyHieu)).toEqual(["quá 3", "quá 2"]);
    expect(due.soon.map((e) => e.soKyHieu)).toEqual(["sắp"]);
  });

  it("bảng xuất đủ cột của Phụ lục IV: sổ đăng ký 10 cột, sổ theo dõi 7 cột", () => {
    const store = memoryStore();
    saveIncoming(store, ND30, input({ soDen: "8", ngayDen: "2026-12-21", xong: true, thoiHan: "2026-12-30", soTraLoi: "09/B" }));
    saveIncoming(store, ND30, input());
    const entries = listIncoming(store, ND30);
    expect([INCOMING_HEADER.length, TRACKING_HEADER.length]).toEqual([10, 7]);
    expect(incomingRows(entries)[1]).toEqual(["20/12/2026", "7", "Cơ quan A", "12/CV-A", "18/12/2026", "Công văn về việc B", "Phòng C", "", "", ""]);
    expect(trackingRows(entries)[2]).toEqual(["8", "Công văn về việc B, số 12/CV-A, ngày 18/12/2026, Cơ quan A", "Phòng C", "30/12/2026", "Đã giải quyết", "09/B", ""]);
  });

  it("đi kèm xuất, nhập cấu hình; dữ liệu hỏng thì bỏ qua", () => {
    const from = memoryStore();
    saveIncoming(from, ND30, input());
    saveIncoming(from, HD05, input());
    const to = memoryStore();
    expect(importConfig(to, exportConfig(from)).incomingEntries).toBe(2);
    expect(importConfig(to, exportConfig(from)).incomingEntries).toBe(0);
    to.set(`nd30.vbden.${ND30.id}`, '[{"id":"x","ngayDen":"31/12"}]');
    expect(listIncoming(to, ND30)).toEqual([]);
  });
});
