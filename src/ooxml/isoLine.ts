/** Dòng thông tin kiểm soát tài liệu ISO ở đầu trang. Ba thông tin do người dùng nhập; không phải thể thức của Nghị định 30. */
export interface IsoInfo {
  maHieu: string;
  lanBanHanh: string;
  /** Ngày hiệu lực dạng dd/mm/yyyy, ghi nguyên như người dùng nhập. */
  ngayHieuLuc: string;
}

export const isoLine = (info: IsoInfo): string => `Mã hiệu: ${info.maHieu}; Lần ban hành: ${info.lanBanHanh}; Ngày hiệu lực: ${info.ngayHieuLuc}`;
/** Nhận đúng dòng do add-in ghi, để ghi lại hoặc bỏ mà không đụng chữ khác ở đầu trang. */
export const isIsoLine = (text: string): boolean => /^Mã hiệu: .*; Lần ban hành: .*; Ngày hiệu lực: /u.test(text.trim());
