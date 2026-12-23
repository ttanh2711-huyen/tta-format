import { cleanText, hasStrings, isRecord, storedList } from "./danhSach";
import { isIsoDay } from "./ngay";

/**
 * Cuộc họp: nhập một lần rồi dùng cho giấy mời, chương trình, danh sách ký tên, biên bản và thông báo kết luận. Các ô nhiều dòng
 * giữ nguyên chữ người dùng gõ; mỗi dòng tách cột bằng dấu gạch đứng hoặc tab (dán từ Excel).
 */
export interface Meeting {
  id: string;
  ten: string;
  ngay: string;
  gio: string;
  diaDiem: string;
  chuTri: string;
  thuKy: string;
  /** Mỗi dòng: cơ quan, đơn vị | họ tên | chức vụ. */
  thanhPhan: string;
  /** Mỗi dòng: thời gian | nội dung | người thực hiện. */
  chuongTrinh: string;
  luuY: string;
  /** Mỗi dòng một ý kết luận. */
  ketLuan: string;
}

export const MEETING_KEYS = ["ten", "ngay", "gio", "diaDiem", "chuTri", "thuKy", "thanhPhan", "chuongTrinh", "luuY", "ketLuan"] as const;
export const EMPTY_MEETING: Omit<Meeting, "id"> = { ten: "", ngay: "", gio: "", diaDiem: "", chuTri: "", thuKy: "", thanhPhan: "", chuongTrinh: "", luuY: "", ketLuan: "" };

const isTime = (text: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);

export const meetings = storedList<Meeting>(
  "nd30.cuochop",
  (v): v is Meeting => isRecord(v) && hasStrings(v, ["id", ...MEETING_KEYS]) && (v.ngay === "" || isIsoDay(v.ngay as string)) && (v.gio === "" || isTime(v.gio as string)),
);

export const linesOf = (text: string): string[] => text.split(/\r?\n/).filter((line) => line.trim() !== "");
const cells = (line: string): string[] => line.split(/[|\t]/).map(cleanText);

export interface Invitee {
  donVi: string;
  hoTen: string;
  chucVu: string;
}

export function invitees(meeting: Pick<Meeting, "thanhPhan">): Invitee[] {
  return linesOf(meeting.thanhPhan).map((line) => {
    const [donVi = "", hoTen = "", chucVu = ""] = cells(line);
    return { donVi, hoTen, chucVu };
  });
}

export const inviteeText = (one: Invitee): string => [one.hoTen, one.chucVu, one.donVi].filter((text) => text !== "").join(", ");

export interface AgendaItem {
  thoiGian: string;
  noiDung: string;
  nguoi: string;
}

/** Ô đầu là giờ, phút ("8h00", "08:00 - 08:15", "15 phút") thì là cột thời gian; không thì dòng bắt đầu bằng nội dung. */
const TIME_CELL = /^(?:từ\s+)?\d{1,2}\s*(?:[:h]|giờ|phút)/iu;

export function agenda(meeting: Pick<Meeting, "chuongTrinh">): AgendaItem[] {
  return linesOf(meeting.chuongTrinh).map((line) => {
    const parts = cells(line);
    const timed = parts.length > 2 || (parts.length === 2 && (TIME_CELL.test(parts[0]) || parts[0] === ""));
    const [thoiGian = "", noiDung = "", nguoi = ""] = timed ? parts : ["", ...parts];
    return { thoiGian, noiDung, nguoi };
  });
}

/** Thông tin còn thiếu; văn bản tạo ra ghi "[… ]" ở chỗ đó. */
export function meetingGaps(meeting: Meeting): string[] {
  const gaps: Array<[string, string]> = [
    [meeting.ngay, "ngày"],
    [meeting.gio, "giờ"],
    [meeting.diaDiem, "địa điểm"],
    [meeting.chuTri, "chủ trì"],
    [meeting.thanhPhan, "thành phần"],
    [meeting.chuongTrinh, "chương trình"],
  ];
  return gaps.filter(([value]) => value.trim() === "").map(([, label]) => label);
}

export const ATTENDANCE_HEADER = ["TT", "Cơ quan, đơn vị", "Họ và tên", "Chức vụ", "Ký tên"] as const;
export const EXTRA_ATTENDANCE_ROWS = 5;

/** Danh sách ký tên: ô chưa biết để trống cho người dự ghi tay, kèm vài dòng trống cho người đến thêm. */
export function attendanceRows(meeting: Meeting, extra = EXTRA_ATTENDANCE_ROWS): string[][] {
  const known = invitees(meeting).map((one) => [one.donVi, one.hoTen, one.chucVu, ""]);
  const blank = Array.from({ length: extra }, () => ["", "", "", ""]);
  return [[...ATTENDANCE_HEADER], ...[...known, ...blank].map((row, i) => [String(i + 1), ...row])];
}

/** Tên trường của giấy mời khi tạo mỗi nơi một giấy, và danh sách để dán vào mục Hàng loạt. */
export const INVITEE_FIELD = "Kính mời";
export const inviteeList = (meeting: Meeting): string => [INVITEE_FIELD, ...invitees(meeting).map(inviteeText)].join("\n");
