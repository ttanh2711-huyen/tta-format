import { isReport, mergeNoiNhan, routeRecipients } from "./reportRecipients";

describe("nơi nhận của báo cáo theo cấp cơ quan nhận", () => {
  it("nhận ra tên loại báo cáo", () => {
    expect(isReport("Báo cáo")).toBe(true);
    expect(isReport("BÁO CÁO kiểm điểm")).toBe(true);
    expect(isReport("Tờ trình")).toBe(false);
    expect(isReport(undefined)).toBe(false);
  });

  it("báo cáo gửi cấp trên: cơ quan nhận ở Kính gửi", () => {
    expect(routeRecipients("Báo cáo", ["- Ủy ban nhân dân thành phố;"], "capTren")).toEqual({ kinhGui: ["Ủy ban nhân dân thành phố"], noiNhan: [] });
  });

  it("báo cáo gửi ngang cấp: không có Kính gửi, cơ quan nhận xuống Nơi nhận", () => {
    expect(routeRecipients("Báo cáo", ["Sở Tài chính", " "], "ngangCap")).toEqual({ kinhGui: [], noiNhan: ["Sở Tài chính"] });
  });

  it("văn bản khác báo cáo giữ Kính gửi dù chọn ngang cấp", () => {
    expect(routeRecipients("Tờ trình", ["Sở Tài chính"], "ngangCap")).toEqual({ kinhGui: ["Sở Tài chính"], noiNhan: [] });
  });

  it("đưa xuống Nơi nhận: bỏ Như trên, cơ quan nhận đứng đầu, không trùng", () => {
    expect(mergeNoiNhan(["Như trên", "Sở Tài chính;", "Chủ tịch UBND"], ["Sở Tài chính"])).toEqual(["Sở Tài chính", "Chủ tịch UBND"]);
    expect(mergeNoiNhan(["Như trên"], [])).toEqual(["Như trên"]);
  });
});
