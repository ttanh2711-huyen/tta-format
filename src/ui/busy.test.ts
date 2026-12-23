import { isBusyText } from "./busy";

describe("nhận thông báo đang chạy", () => {
  it.each(["Đang đọc tài liệu…", "Đang chụp tài liệu để có thể hoàn tác…", " Đang sửa… "])("%s: đang chạy", (text) => expect(isBusyText(text)).toBe(true));
  it.each(["Không thấy lỗi theo chuẩn Chính quyền (NĐ 30).", "Đang xem trước giao diện.", "Đã sửa 3 chỗ…", ""])("%s: không phải", (text) => expect(isBusyText(text)).toBe(false));
});
