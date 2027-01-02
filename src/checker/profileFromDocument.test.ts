import { ND30 } from "../standards/nd30/profile";
import { agencyFromDocument } from "./profileFromDocument";
import { letter, report } from "./testDocs";

describe("lấy hồ sơ cơ quan từ văn bản", () => {
  it("đọc đúng chữ trong khối đầu, khối cuối", () => {
    const common = { parentLines: ["CƠ QUAN CHỦ QUẢN"], issuerLines: ["CHI CỤC A"], place: "Cần Thơ", positionLines: ["KT. CHI CỤC TRƯỞNG", "PHÓ CHI CỤC TRƯỞNG"], signerName: "Nguyễn Văn A" };
    // Báo cáo: bỏ chữ viết tắt tên loại; công văn: giữ cả chữ viết tắt đơn vị soạn thảo.
    expect(agencyFromDocument(report(), ND30)).toEqual({ ...common, abbrs: "CCA" });
    expect(agencyFromDocument(letter(), ND30)).toEqual({ ...common, abbrs: "CCA-VP" });
  });

  it("văn bản không có khối đầu thì để trống", () => {
    expect(agencyFromDocument({ pages: [], paragraphs: [] }, ND30)).toEqual({ parentLines: [], issuerLines: [], place: "", abbrs: "", positionLines: [], signerName: "" });
  });
});
