import { agencyCodeAdvice, authorityAdvice, placeAdvice, positionAdvice, toCommittee, toPartyOrg, upperLineAdvice } from "./quyCach";

describe("dòng cơ quan cấp trên (HD 05, I.2.1.2, I.2.1.3)", () => {
  it.each([
    ["ĐẢNG BỘ THÀNH PHỐ HÀ NỘI", "ĐẢNG UỶ PHƯỜNG BA ĐÌNH"],
    ["ĐẢNG BỘ QUỐC HỘI", "ĐẢNG UỶ KIỂM TOÁN NHÀ NƯỚC"],
    ["ĐẢNG BỘ BỘ Y TẾ", "ĐẢNG UỶ CỤC BẢO TRỢ XÃ HỘI"],
    ["ĐẢNG BỘ CỤC LƯU TRỮ", "CHI BỘ PHÒNG HÀNH CHÍNH - QUẢN TRỊ"],
    ["BAN CHẤP HÀNH TRUNG ƯƠNG", "BAN NỘI CHÍNH"],
    ["BAN CHẤP HÀNH TRUNG ƯƠNG", "THÔNG TẤN XÃ VIỆT NAM"],
    ["TỈNH UỶ CAO BẰNG", "TRƯỜNG CHÍNH TRỊ HOÀNG ĐÌNH GIONG"],
    ["ĐẢNG UỶ ĐẶC KHU TRƯỜNG SA", "BAN TỔ CHỨC"],
    ["TỈNH UỶ CÀ MAU", "TIỂU BAN VĂN KIỆN"],
    ["BAN TỔ CHỨC TRUNG ƯƠNG", "VỤ TỔ CHỨC - ĐIỀU LỆ"],
    ["BAN CHẤP HÀNH TRUNG ƯƠNG", "BAN CHỈ ĐẠO TRUNG ƯƠNG VỀ PHÁT TRIỂN KHOA HỌC,", "CÔNG NGHỆ, ĐỔI MỚI SÁNG TẠO VÀ CHUYỂN ĐỔI SỐ"],
    ["ĐẢNG BỘ", "BAN QUẢN LÝ KHU KINH TẾ", "CHI BỘ VĂN PHÒNG"],
    ["TỈNH UỶ ĐIỆN BIÊN"],
    ["QUÂN UỶ TRUNG ƯƠNG"],
    ["BAN CHẤP HÀNH TRUNG ƯƠNG"],
    ["UỶ BAN KIỂM TRA TỈNH UỶ SƠN LA - CÔNG AN TỈNH SƠN LA"],
  ])("ví dụ trong bản gốc không bị nhắc: %s / %s", (...lines) => expect(upperLineAdvice(lines)).toBeUndefined());

  it("cấp uỷ, chi bộ mà dòng trên ghi ĐẢNG UỶ, TỈNH UỶ, THÀNH UỶ", () => {
    expect(upperLineAdvice(["ĐẢNG UỶ SỞ Y TẾ", "CHI BỘ VĂN PHÒNG"])).toMatchObject({ line: 0, expected: "ĐẢNG BỘ SỞ Y TẾ" });
    expect(upperLineAdvice(["ĐẢNG ỦY XÃ A", "CHI BỘ ẤP B"])).toMatchObject({ expected: "ĐẢNG BỘ XÃ A" });
    expect(upperLineAdvice(["THÀNH UỶ CẦN THƠ", "ĐẢNG UỶ PHƯỜNG B"])).toMatchObject({ expected: "ĐẢNG BỘ THÀNH PHỐ CẦN THƠ" });
    expect(upperLineAdvice(["Tỉnh uỷ Cà Mau", "Đảng uỷ xã B"])).toMatchObject({ expected: "ĐẢNG BỘ TỈNH CÀ MAU" });
  });

  it("ban, văn phòng, uỷ ban kiểm tra mà dòng trên ghi ĐẢNG BỘ", () => {
    expect(upperLineAdvice(["ĐẢNG BỘ PHƯỜNG B", "BAN XÂY DỰNG ĐẢNG"])).toMatchObject({ line: 0, expected: "ĐẢNG UỶ PHƯỜNG B" });
    expect(upperLineAdvice(["ĐẢNG BỘ THÀNH PHỐ HÀ NỘI", "UỶ BAN KIỂM TRA"])).toMatchObject({ expected: "THÀNH UỶ HÀ NỘI" });
    // Tên đảng bộ gõ hai dòng: nhắc nhưng không tự sửa vì không biết có phải tỉnh, thành phố.
    expect(upperLineAdvice(["ĐẢNG BỘ", "THÀNH PHỐ HÀ NỘI", "VĂN PHÒNG"])?.expected).toBeUndefined();
  });

  it("thiếu dòng trên, thừa dòng trên, ghi Ban Chấp hành", () => {
    expect(upperLineAdvice(["CHI BỘ VĂN PHÒNG"])?.message).toContain("ĐẢNG BỘ");
    expect(upperLineAdvice(["ĐẢNG UỶ XÃ A"])).toBeDefined();
    expect(upperLineAdvice(["ĐẢNG UỶ CHÍNH PHỦ"])).toBeUndefined();
    expect(upperLineAdvice(["ĐẢNG CỘNG SẢN VIỆT NAM", "THÀNH UỶ CẦN THƠ"])?.message).toContain("chỉ ghi tên");
    expect(upperLineAdvice(["ĐẢNG BỘ TỈNH A", "BAN CHẤP HÀNH ĐẢNG BỘ XÃ B"])).toMatchObject({ line: 1 });
    expect(upperLineAdvice([])).toBeUndefined();
  });

  it("đổi tên qua lại", () => {
    expect(toCommittee(toPartyOrg("TỈNH UỶ CÀ MAU"))).toBe("TỈNH UỶ CÀ MAU");
    expect(toCommittee("ĐẢNG BỘ TP. HỒ CHÍ MINH")).toBe("THÀNH UỶ HỒ CHÍ MINH");
  });
});

describe("ký hiệu đảng uỷ, chi bộ (I.3.1.2.b)", () => {
  it.each(["ĐU", "ĐUQS", "ĐUCA", "ĐUBP", "ĐUCATW", "CB", "TU", "UBKTTW", "BTGDVTU", "BTCTU-BNCTU", "BTCĐU", "VPĐU", "BCĐ", "ĐH", "…", ""])("%s đúng", (code) => expect(agencyCodeAdvice(code)).toBeUndefined());
  it.each([["ĐUX", "ĐU"], ["ĐUXA", "ĐU"], ["ĐUP", "ĐU"], ["CBCCTL", "CB"], ["ĐUX-UBND", "ĐU-UBND"]])("%s phải là %s", (code, expected) => expect(agencyCodeAdvice(code)).toMatchObject({ expected }));
});

describe("địa danh (I.4.1.1)", () => {
  it.each(["Hà Nội", "Cần Thơ", "Ba Đình", "Phường Ngô Quyền", "Thành phố Huế", "TP Huế", "Phường Phú Thọ", "Thành phố Hồ Chí Minh", "TP. Hồ Chí Minh", "…", "[…]", "", "Xã Lê Lợi"])("%s không bị nhắc", (place) => expect(placeAdvice(place)).toBeUndefined());
  it.each([["Xã Tân Lập", "Tân Lập"], ["Phường Ba Đình,", "Ba Đình"], ["TP. Cần Thơ", "Cần Thơ"], ["Đặc khu Phú Quý", "Phú Quý"], ["Tỉnh An Giang", "An Giang"], ["Huế", "Thành phố Huế"], ["Hồ Chí Minh", "Thành phố Hồ Chí Minh"]])("%s nên ghi %s", (place, expected) => expect(placeAdvice(place)).toMatchObject({ expected }));
  it("một âm tiết khác: nhắc nhưng không đoán cấp hành chính", () => expect(placeAdvice("Vinh")?.expected).toBeUndefined());
});

describe("quyền hạn và chức vụ người ký (I.7.1.1, I.7.1.2)", () => {
  it.each([["T/M BAN THƯỜNG VỤ", ""], ["T/M CHI BỘ", "CHI BỘ A"], ["K/T TRƯỞNG BAN", "BAN TỔ CHỨC"], ["K/T CHÁNH VĂN PHÒNG", ""], ["T/L BAN THƯỜNG VỤ", ""], ["Q. TRƯỞNG BAN", ""], ["TRƯỞNG BAN", ""], ["K/T CHỦ NHIỆM", "CƠ QUAN UỶ BAN KIỂM TRA"]])("%s đúng", (line, issuer) => expect(authorityAdvice(line, issuer)).toBeUndefined());
  it.each(["K/T BÍ THƯ", "KT. BÍ THƯ", "K/T CHỦ NHIỆM", "T/M BÍ THƯ", "PHÓ BÍ THƯ", "BÍ THƯ"])("%s bị nhắc", (line) => expect(authorityAdvice(line)).toBeDefined());
  it("chi bộ được gợi ý đúng T/M CHI BỘ", () => {
    expect(authorityAdvice("K/T BÍ THƯ", "CHI BỘ CHI CỤC A")?.message).toContain("dòng đầu ghi T/M CHI BỘ,");
  });
  it("chức vụ không ghi kèm tên cấp uỷ, cơ quan, trừ ban chỉ đạo, hội đồng, liên cơ quan", () => {
    expect(positionAdvice("PHÓ BÍ THƯ ĐẢNG UỶ XÃ")).toMatchObject({ expected: "PHÓ BÍ THƯ" });
    expect(positionAdvice("K/T TRƯỞNG BAN TỔ CHỨC")).toMatchObject({ expected: "K/T TRƯỞNG BAN" });
    expect(positionAdvice("CHỦ NHIỆM UỶ BAN KIỂM TRA")).toMatchObject({ expected: "CHỦ NHIỆM" });
    for (const line of ["PHÓ BÍ THƯ", "PHÓ BÍ THƯ THƯỜNG TRỰC", "TRƯỞNG BAN", "CHÁNH VĂN PHÒNG", "ĐẢNG UỶ VIÊN"]) expect(positionAdvice(line)).toBeUndefined();
    expect(positionAdvice("PHÓ BÍ THƯ ĐẢNG UỶ XÃ", "BAN CHỈ ĐẠO 35")).toBeUndefined();
    expect(positionAdvice("TRƯỞNG BAN TỔ CHỨC", "BAN TỔ CHỨC - VĂN PHÒNG")).toBeUndefined();
  });
});
