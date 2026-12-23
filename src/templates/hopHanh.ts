import { agenda, invitees, inviteeText, INVITEE_FIELD, linesOf, type Meeting, EMPTY_MEETING } from "../settings/cuocHop";
import { cleanText } from "../settings/danhSach";
import { isIsoDay } from "../settings/ngay";
import { dueLabel, type Task } from "../settings/nhiemVu";
import { TASK_HEADERS, taskTable, type Outline, type OutlineLine, type TableSpec } from "./khungNoiDung";

/**
 * Nội dung bốn văn bản của một cuộc họp, lấy từ thông tin nhập một lần. Giấy mời theo Mẫu 1.7 và biên bản theo Mẫu 1.9 của Nghị
 * định 30; chương trình và thông báo kết luận không có mẫu riêng nên là bố cục đề xuất. Chỗ chưa có thông tin ghi "[… ]".
 */
export type MeetingDocKind = "giay-moi" | "chuong-trinh" | "bien-ban" | "thong-bao";

export interface MeetingContext {
  /** Chuẩn Đảng: không dùng câu chữ của mẫu Nghị định 30. */
  party: boolean;
  /** Tên cơ quan ban hành ở Khối đầu. */
  issuer: string;
}

const need = (value: string, hint: string): string => (value.trim() === "" ? `[… ${hint}]` : cleanText(value));

/** Phụ lục II Nghị định 30: viết hoa chữ chỉ thứ trong tuần khi không dùng chữ số. */
const WEEKDAYS = ["Chủ nhật", "thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy"];

/** "ngày 05 tháng 01 năm 2027": thêm số 0 trước ngày dưới 10 và tháng 1, 2. */
function dateWords(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `ngày ${d} tháng ${Number(m) <= 2 ? m : Number(m)} năm ${y}`;
}

export function whenText(meeting: Pick<Meeting, "ngay" | "gio">): string {
  const time = meeting.gio === "" ? "[… giờ]" : `${meeting.gio.slice(0, 2)} giờ ${meeting.gio.slice(3)} phút`;
  if (!isIsoDay(meeting.ngay)) return `${time}, [… ngày]`;
  const [y, m, d] = meeting.ngay.split("-").map(Number);
  return `${time}, ${WEEKDAYS[new Date(y, m - 1, d).getDay()]}, ${dateWords(meeting.ngay)}`;
}

/** Tên cuộc họp đặt giữa câu: "Cuộc họp…", "Hội nghị…" viết thường chữ đầu. */
function inlineName(meeting: Meeting): string {
  const name = need(meeting.ten, "tên cuộc họp");
  return /^(?:Cuộc|Hội|Buổi|Phiên|Họp|Lễ)\s/u.test(name) ? name[0].toLowerCase() + name.slice(1) : name;
}

const sentenceEnd = (text: string): string => text.replace(/[\s.;,/]+$/u, "");

function invitation(meeting: Meeting, { party, issuer }: MeetingContext, perInvitee: boolean): OutlineLine[] {
  const people = invitees(meeting).map(inviteeText);
  const several = !perInvitee && people.length > 1;
  const who = perInvitee ? `{{${INVITEE_FIELD}}}` : several ? "" : need(people[0] ?? "", "cơ quan, tổ chức, cá nhân được mời");
  const list: OutlineLine[] = several ? people.map((text, i) => ({ text: `- ${text}${i === people.length - 1 ? "." : ";"}` })) : [];
  const chair = need(meeting.chuTri, "người chủ trì");
  const place = need(meeting.diaDiem, "địa điểm");
  const note = sentenceEnd(cleanText(meeting.luuY));
  if (party) {
    return [
      { label: "Kính mời:", text: who },
      ...list,
      { label: "Đến dự:", text: inlineName(meeting) },
      { label: "Chủ trì:", text: chair },
      { label: "Thời gian:", text: whenText(meeting) },
      { label: "Địa điểm:", text: place },
      ...(note === "" ? [] : [{ text: `${note}.` }]),
      { text: "Rất mong sự có mặt của quý vị." },
    ];
  }
  return [
    { text: several ? `${issuer} trân trọng kính mời:` : `${issuer} trân trọng kính mời: ${who}` },
    ...list,
    { text: `Tới dự ${inlineName(meeting)}` },
    { text: `Chủ trì: ${chair}` },
    { text: `Thời gian: ${whenText(meeting)}` },
    { text: `Địa điểm: ${place}` },
    { text: `${note === "" ? "[… các vấn đề cần lưu ý]" : note}./.` },
  ];
}

function agendaDoc(meeting: Meeting): OutlineLine[] {
  const items = agenda(meeting);
  const rows = (items.length > 0 ? items : [{ thoiGian: "", noiDung: "", nguoi: "" }]).map((item, i) => [String(i + 1), item.thoiGian || "[…]", item.noiDung || "[…]", item.nguoi || "[…]"]);
  const table: TableSpec = { headers: ["TT", "Thời gian", "Nội dung", "Người thực hiện"], widths: [8, 20, 44, 28], rows: rows.length, center: [0, 1], cells: rows };
  return [
    { text: `1. Thời gian: ${whenText(meeting)}` },
    { text: `2. Địa điểm: ${need(meeting.diaDiem, "địa điểm")}` },
    { text: `3. Chủ trì: ${need(meeting.chuTri, "người chủ trì")}` },
    { text: "4. Nội dung chương trình:" },
    { table },
    // Đoạn sau bảng: không có thì Word nhập bảng này với bảng của khối cuối.
    { text: meeting.luuY.trim() === "" ? "" : `Lưu ý: ${sentenceEnd(cleanText(meeting.luuY))}./.` },
  ];
}

function minutes(meeting: Meeting, { party }: MeetingContext): OutlineLine[] {
  const people = invitees(meeting).map(inviteeText);
  const items = agenda(meeting);
  const conclusions = linesOf(meeting.ketLuan).map(cleanText);
  return [
    { text: `${party ? "Thời gian" : "Thời gian bắt đầu"}: ${whenText(meeting)}` },
    { text: `Địa điểm: ${need(meeting.diaDiem, "địa điểm")}` },
    ...(people.length > 1
      ? [{ text: "Thành phần tham dự:" }, ...people.map((text, i) => ({ text: `- ${text}${i === people.length - 1 ? "." : ";"}` }))]
      : [{ text: `Thành phần tham dự: ${need(people[0] ?? "", "thành phần tham dự")}` }]),
    { text: `${party ? "Chủ trì" : "Chủ trì (chủ tọa)"}: ${need(meeting.chuTri, "người chủ trì")}` },
    { text: `Thư ký (người ghi biên bản): ${need(meeting.thuKy, "người ghi biên bản")}` },
    { text: "Nội dung:" },
    ...(items.length > 0
      ? items.flatMap((item, i): OutlineLine[] => [{ sub: `${i + 1}. ${item.noiDung}${item.nguoi === "" ? "" : ` (${item.nguoi})`}` }, { text: "[… diễn biến, ý kiến phát biểu]" }])
      : [{ text: "[… diễn biến cuộc họp, ý kiến phát biểu]" }]),
    { sub: `${items.length > 0 ? `${items.length + 1}. ` : ""}Kết luận của người chủ trì` },
    ...(conclusions.length > 0 ? conclusions.map((text) => ({ text: `- ${text}` })) : [{ text: "[… nội dung kết luận]" }]),
    { text: `Cuộc họp kết thúc vào […] giờ […], ngày […] tháng […] năm […]./.` },
  ];
}

/** Bảng phân công của thông báo kết luận: nhiệm vụ đã ghi trong sổ, không có thì ba hàng trống. */
function assigned(tasks: readonly Task[]): TableSpec {
  if (tasks.length === 0) return taskTable(3);
  const blank = (text: string): string => (text === "" ? "[…]" : text);
  return { ...taskTable(1), headers: TASK_HEADERS, rows: tasks.length, cells: tasks.map((t, i) => [String(i + 1), t.noiDung, blank(t.chuTri), blank(t.phoiHop), blank(dueLabel(t)), blank(t.sanPham)]) };
}

/** "Ông", "Bà", "Đồng chí" đứng giữa câu thì viết thường. */
const midSentence = (name: string): string => name.replace(/^(?:Ông|Bà|Đồng chí)(?=\s)/u, (title) => title.charAt(0).toLowerCase() + title.slice(1));

function notice(meeting: Meeting, { issuer }: MeetingContext, tasks: readonly Task[]): OutlineLine[] {
  const chair = midSentence(need(meeting.chuTri, "người chủ trì"));
  const people = invitees(meeting).map(inviteeText);
  const conclusions = linesOf(meeting.ketLuan).map(cleanText);
  const when = isIsoDay(meeting.ngay) ? dateWords(meeting.ngay).replace(/^n/, "N") : "Ngày […] tháng […] năm […]";
  return [
    { text: `${when}, tại ${need(meeting.diaDiem, "địa điểm")}, ${chair} đã chủ trì ${inlineName(meeting)}. Tham dự có: ${people.length > 0 ? people.join("; ") : "[… thành phần tham dự]"}.` },
    { text: `Sau khi nghe [… đơn vị, cá nhân] báo cáo và ý kiến của các đại biểu dự họp, ${chair} kết luận như sau:` },
    { heading: "I. Nội dung kết luận" },
    ...(conclusions.length > 0 ? conclusions : ["[… nội dung kết luận thứ nhất]", "[… nội dung kết luận thứ hai]"]).map((text, i) => ({ text: `${i + 1}. ${text}` })),
    { heading: "II. Phân công nhiệm vụ" },
    { table: assigned(tasks) },
    { text: `${issuer} thông báo để các cơ quan, đơn vị liên quan biết, thực hiện./.` },
  ];
}

export interface MeetingDocOptions {
  /** Giấy mời: để trường "{{Kính mời}}" để tạo mỗi nơi một giấy bằng mục Hàng loạt. */
  perInvitee?: boolean;
  /** Thông báo kết luận: nhiệm vụ của cuộc họp trong sổ theo dõi. */
  tasks?: readonly Task[];
}

export function meetingDoc(kind: MeetingDocKind, meeting: Meeting, context: MeetingContext, options: MeetingDocOptions = {}): OutlineLine[] {
  if (kind === "giay-moi") return invitation(meeting, context, options.perInvitee === true);
  if (kind === "chuong-trinh") return agendaDoc(meeting);
  if (kind === "bien-ban") return minutes(meeting, context);
  return notice(meeting, context, options.tasks ?? []);
}

/** Trích yếu gợi ý ở Khối đầu. */
export function meetingSubject(kind: MeetingDocKind, meeting: Meeting): string {
  return kind === "thong-bao" ? `Kết luận tại ${inlineName(meeting)}` : need(meeting.ten, "tên cuộc họp");
}

/** Các dòng của ô khối ký biên bản, theo cách ghi của trình tạo văn bản: thư ký bên trái, chủ trì bên phải. */
export function minutesSignLines(meeting: Meeting, party: boolean): string {
  const name = (text: string): string => cleanText(text.split(",")[0]).replace(/^(?:ông|bà|đồng chí|đ\/c)\s+/iu, "");
  return [`${party ? "Người ghi biên bản" : "Thư ký"} | | ${name(meeting.thuKy)}`, `${party ? "Chủ trì hội nghị" : "Chủ tọa"} | | ${name(meeting.chuTri)}`].join("\n");
}

/** Khung thông báo kết luận để chèn vào văn bản đang soạn, không gắn với cuộc họp nào. */
export const NOTICE_OUTLINE: Outline = {
  id: "ket-luan-hop",
  label: "Thông báo kết luận họp",
  lines: notice({ id: "", ...EMPTY_MEETING }, { party: false, issuer: "[… cơ quan ban hành]" }, []),
};
