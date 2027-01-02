/**
 * Tên đơn vị hành chính dùng để nhắc khi soát chính tả. Chỉ chép từ nghị quyết, không tự thêm:
 * - Nghị quyết 202/2025/QH15 ngày 12/6/2025 về sắp xếp đơn vị hành chính cấp tỉnh (đối chiếu trên Báo Chính phủ ngày 02/01/2027);
 * - Nghị quyết 1668/NQ-UBTVQH15 ngày 16/6/2025 về sắp xếp đơn vị hành chính cấp xã của thành phố Cần Thơ (đối chiếu trên trang Xây dựng chính sách của Cổng Thông tin điện tử Chính phủ ngày 02/01/2027).
 * Có sắp xếp mới thì phải cập nhật tệp này.
 */

const split = (names: string): string[] => names.split(",").map((name) => name.trim());

/** Tỉnh không còn là đơn vị hành chính cấp tỉnh sau Nghị quyết 202/2025/QH15. */
export const FORMER_PROVINCES = split(
  "Hà Giang, Yên Bái, Bắc Kạn, Vĩnh Phúc, Hòa Bình, Bắc Giang, Thái Bình, Hải Dương, Hà Nam, Nam Định, Quảng Bình, Quảng Nam, Kon Tum, Bình Định, Ninh Thuận, Đắk Nông, Bình Thuận, Phú Yên, Bà Rịa - Vũng Tàu, Bình Dương, Bình Phước, Long An, Sóc Trăng, Hậu Giang, Bến Tre, Trà Vinh, Tiền Giang, Bạc Liêu, Kiên Giang",
);

/** 31 phường của thành phố Cần Thơ (Nghị quyết 1668/NQ-UBTVQH15). */
export const CAN_THO_WARDS = split(
  "Ninh Kiều, Cái Khế, Tân An, An Bình, Thới An Đông, Bình Thủy, Long Tuyền, Cái Răng, Hưng Phú, Ô Môn, Phước Thới, Thới Long, Trung Nhứt, Thuận Hưng, Thốt Nốt, Vị Thanh, Vị Tân, Long Bình, Long Mỹ, Long Phú 1, Đại Thành, Ngã Bảy, Phú Lợi, Sóc Trăng, Mỹ Xuyên, Vĩnh Phước, Vĩnh Châu, Khánh Hòa, Ngã Năm, Mỹ Quới, Tân Lộc",
);

/** 72 xã của thành phố Cần Thơ (Nghị quyết 1668/NQ-UBTVQH15). */
export const CAN_THO_COMMUNES = split(
  "Phong Điền, Nhơn Ái, Thới Lai, Đông Thuận, Trường Xuân, Trường Thành, Cờ Đỏ, Đông Hiệp, Trung Hưng, Vĩnh Thạnh, Vĩnh Trinh, Thạnh An, Thạnh Quới, Hỏa Lựu, Vị Thủy, Vĩnh Thuận Đông, Vị Thanh 1, Vĩnh Tường, Vĩnh Viễn, Xà Phiên, Lương Tâm, Thạnh Xuân, Tân Hòa, Trường Long Tây, Châu Thành, Đông Phước, Phú Hữu, Tân Bình, Hòa An, Phương Bình, Tân Phước Hưng, Hiệp Hưng, Phụng Hiệp, Thạnh Hòa, Hòa Tú, Gia Hòa, Nhu Gia, Ngọc Tố, Trường Khánh, Đại Ngãi, Tân Thạnh, Long Phú, Nhơn Mỹ, An Lạc Thôn, Kế Sách, Thới An Hội, Đại Hải, Phú Tâm, An Ninh, Thuận Hòa, Hồ Đắc Kiện, Mỹ Tú, Long Hưng, Mỹ Hương, Tân Long, Phú Lộc, Vĩnh Lợi, Lâm Tân, Thạnh Thới An, Tài Văn, Liêu Tú, Lịch Hội Thượng, Trần Đề, An Thạnh, Cù Lao Dung, Trường Long, Thạnh Phú, Thới Hưng, Phong Nẫm, Mỹ Phước, Lai Hòa, Vĩnh Hải",
);
