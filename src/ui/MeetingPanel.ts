import { attendanceRows, EMPTY_MEETING, EXTRA_ATTENDANCE_ROWS, inviteeList, invitees, meetingGaps, meetings, MEETING_KEYS, type Meeting } from "../settings/cuocHop";
import { cleanText, newId } from "../settings/danhSach";
import { isoDay, vnDay } from "../settings/ngay";
import { tasks } from "../settings/nhiemVu";
import type { KeyValueStore } from "../settings/storage";
import { meetingDoc, meetingSubject, minutesSignLines, whenText, type MeetingDocKind } from "../templates/hopHanh";
import { button, create, field, messageLine, removeButton } from "./dom";
import { exportButtons } from "./exportTable";
import type { PreparedContent } from "./NewDocWizard";

export interface MeetingPanelDeps {
  store: KeyValueStore;
  /** Đưa nội dung vào trình tạo văn bản và mở mục đó. */
  onCreate: (content: PreparedContent) => void;
  /** Đưa danh sách mời sang mục Hàng loạt và mở mục đó. */
  onBatch: (list: string) => void;
  /** Mở sổ nhiệm vụ của cuộc họp. */
  onTasks: (meetingId: string) => void;
  onChange?: () => void;
}

const DOCS: ReadonlyArray<readonly [MeetingDocKind, string]> = [
  ["giay-moi", "Giấy mời"],
  ["chuong-trinh", "Chương trình"],
  ["bien-ban", "Biên bản"],
  ["thong-bao", "Thông báo kết luận"],
];
const MULTILINE = new Set<string>(["thanhPhan", "chuongTrinh", "ketLuan"]);

/** Mục "Cuộc họp": nhập thông tin một lần, tạo bộ văn bản của cuộc họp. */
export function mountMeetingPanel(container: HTMLElement, deps: MeetingPanelDeps): { refresh: () => void } {
  const { store } = deps;
  const { element: message, show } = messageLine("mt-message");
  const body = create("div", {});
  container.append(message, body);
  let editing = "";
  let opened = "";

  function form(meeting?: Meeting): HTMLElement {
    const value = { ...EMPTY_MEETING, ...meeting };
    const area = (label: string, key: "thanhPhan" | "chuongTrinh" | "ketLuan", rows: number, hint: string): HTMLElement => {
      const input = create("textarea", { id: `mt-${key}`, rows, value: value[key], placeholder: hint });
      input.addEventListener("input", () => (value[key] = input.value));
      return create("label", {}, label, input);
    };
    const problem = create("p", { className: "error" });
    problem.setAttribute("role", "alert");
    return create(
      "div",
      { className: "rg-form" },
      field("Tên cuộc họp", { id: "mt-ten", value: value.ten, placeholder: "Ví dụ: Cuộc họp triển khai…" }, (v) => (value.ten = v)),
      field("Ngày họp", { id: "mt-ngay", type: "date", value: value.ngay }, (v) => (value.ngay = v)),
      field("Giờ bắt đầu", { id: "mt-gio", type: "time", value: value.gio }, (v) => (value.gio = v.slice(0, 5))),
      field("Địa điểm", { id: "mt-diaDiem", value: value.diaDiem }, (v) => (value.diaDiem = v)),
      field("Chủ trì", { id: "mt-chuTri", value: value.chuTri, placeholder: "Họ tên, chức vụ" }, (v) => (value.chuTri = v)),
      field("Thư ký (người ghi biên bản)", { id: "mt-thuKy", value: value.thuKy, placeholder: "Họ tên, chức vụ" }, (v) => (value.thuKy = v)),
      area("Thành phần, mỗi dòng: cơ quan | họ tên | chức vụ", "thanhPhan", 4, "Phòng A\nPhòng B | Họ tên | Chức vụ"),
      area("Chương trình, mỗi dòng: thời gian | nội dung | người thực hiện", "chuongTrinh", 4, "08:00 | Khai mạc | Người chủ trì"),
      field("Lưu ý cho người dự (nếu có)", { id: "mt-luuY", value: value.luuY, placeholder: "Ví dụ: mang theo số liệu đến ngày…" }, (v) => (value.luuY = v)),
      area("Kết luận, mỗi dòng một ý (ghi sau khi họp)", "ketLuan", 4, ""),
      create("p", { className: "note", textContent: "Dán được hai, ba cột từ Excel. Họ tên, chức vụ, thời gian chưa biết thì bỏ trống." }),
      problem,
      create(
        "div",
        { className: "rp-actions" },
        button(
          "Lưu",
          () => {
            if (cleanText(value.ten) === "") {
              problem.textContent = "Hãy nhập tên cuộc họp.";
              return;
            }
            const saved: Meeting = { ...value, id: meeting?.id ?? newId() };
            for (const key of MEETING_KEYS) saved[key] = MULTILINE.has(key) ? value[key].trim() : cleanText(value[key]);
            meetings.save(store, saved);
            editing = "";
            opened = saved.id;
            render();
            deps.onChange?.();
            show("ok", `Đã lưu "${saved.ten}".`);
          },
          { id: "mt-save" },
        ),
        button("Đóng", () => {
          editing = "";
          render();
        }),
      ),
    );
  }

  function start(kind: MeetingDocKind, meeting: Meeting, perInvitee = false): void {
    const own = tasks.list(store).filter((task) => task.cuocHop === meeting.id);
    deps.onCreate({
      source: `"${meeting.ten}"`,
      entryKey: kind,
      subject: meetingSubject(kind, meeting),
      lines: (context) => meetingDoc(kind, meeting, context, { perInvitee, tasks: own }),
      signLines: kind === "bien-ban" ? (party) => minutesSignLines(meeting, party) : undefined,
    });
  }

  function detail(meeting: Meeting): HTMLElement[] {
    const gaps = meetingGaps(meeting);
    const people = invitees(meeting);
    const count = tasks.list(store).filter((task) => task.cuocHop === meeting.id).length;
    return [
      ...(gaps.length > 0 ? [create("p", { className: "warning", textContent: `Chưa có ${gaps.join(", ")}; văn bản tạo ra ghi "[…]" ở chỗ đó.` })] : []),
      create("h4", { textContent: "Tạo văn bản" }),
      create("div", { className: "rp-actions" }, ...DOCS.map(([kind, label]) => button(label, () => start(kind, meeting), { id: `mt-doc-${kind}` }))),
      ...(people.length > 1
        ? [
            create("h4", { textContent: `Mỗi nơi một giấy mời (${people.length} nơi)` }),
            create("p", { className: "note", textContent: "Bước 1 tạo giấy mời mẫu có trường {{Kính mời}}. Bước 2 mở mục Hàng loạt với danh sách đã điền sẵn." }),
            create(
              "div",
              { className: "rp-actions" },
              button("1. Tạo giấy mời mẫu", () => start("giay-moi", meeting, true), { id: "mt-batch-template" }),
              button("2. Mở mục Hàng loạt", () => deps.onBatch(inviteeList(meeting)), { id: "mt-batch-list" }),
            ),
          ]
        : []),
      create("h4", { textContent: "Danh sách ký tên" }),
      exportButtons({
        id: "mt-attendance",
        title: "DANH SÁCH ĐẠI BIỂU DỰ HỌP",
        intro: () => [`Nội dung: ${meeting.ten}`, `Thời gian: ${whenText(meeting)}`, `Địa điểm: ${meeting.diaDiem === "" ? "[… địa điểm]" : meeting.diaDiem}`],
        sheet: "Ký tên",
        fileName: "danh-sach-ky-ten",
        landscape: false,
        widths: [7, 29, 26, 20, 18],
        minRowMm: 9,
        rows: () => attendanceRows(meeting),
        onError: (text) => show("error", text),
      }),
      create("p", { className: "note", textContent: `Có sẵn ${EXTRA_ATTENDANCE_ROWS} dòng trống cho người đến thêm.` }),
      create("h4", { textContent: "Sau cuộc họp" }),
      create("p", { className: "note", textContent: "Ghi kết luận bằng nút Sửa, ghi nhiệm vụ vào sổ rồi mới tạo thông báo kết luận: bảng phân công lấy từ sổ." }),
      create(
        "div",
        { className: "rp-actions" },
        button(`Nhiệm vụ của cuộc họp (${count})`, () => deps.onTasks(meeting.id), { id: "mt-tasks" }),
        button("Sửa", () => {
          editing = meeting.id;
          render();
          document.getElementById("mt-ten")?.focus();
        }, { id: "mt-edit" }),
        removeButton("Xoá cuộc họp", () => {
          meetings.remove(store, meeting.id);
          render();
          deps.onChange?.();
          show("ok", count > 0 ? "Đã xoá cuộc họp; nhiệm vụ của cuộc họp vẫn còn trong sổ." : "Đã xoá cuộc họp.");
        }),
      ),
    ];
  }

  function card(meeting: Meeting): HTMLElement {
    if (editing === meeting.id) return create("li", {}, form(meeting));
    const open = opened === meeting.id;
    return create(
      "li",
      {},
      create("strong", { textContent: meeting.ten }),
      create("div", { className: "note", textContent: [meeting.ngay === "" ? "Chưa có ngày" : `${meeting.gio === "" ? "" : `${meeting.gio}, `}${vnDay(meeting.ngay)}`, meeting.diaDiem].filter(Boolean).join("; ") }),
      create(
        "div",
        { className: "rp-actions" },
        button(open ? "Thu gọn" : "Mở", () => {
          opened = open ? "" : meeting.id;
          render();
        }),
      ),
      ...(open ? detail(meeting) : []),
    );
  }

  function render(): void {
    show("", "");
    const today = isoDay(new Date());
    const all = meetings.list(store);
    // Cuộc họp sắp tới gần nhất đứng đầu, cuộc họp đã qua xếp từ mới tới cũ.
    const coming = all.filter((m) => m.ngay === "" || m.ngay >= today).sort((a, b) => (a.ngay || "9999").localeCompare(b.ngay || "9999") || a.gio.localeCompare(b.gio));
    const past = all.filter((m) => m.ngay !== "" && m.ngay < today).sort((a, b) => b.ngay.localeCompare(a.ngay));
    body.replaceChildren(
      create("p", { className: "note", textContent: "Nhập thông tin cuộc họp một lần, tạo giấy mời, chương trình, danh sách ký tên, biên bản và thông báo kết luận. Dữ liệu chỉ nằm trên máy này." }),
      editing === "new"
        ? form()
        : button("Thêm cuộc họp", () => {
            editing = "new";
            render();
            document.getElementById("mt-ten")?.focus();
          }, { id: "mt-add" }),
      ...(all.length === 0 ? [create("p", { className: "note", textContent: "Chưa có cuộc họp nào." })] : [create("ul", { id: "mt-list", className: "cards" }, ...coming.map(card))]),
      ...(past.length > 0
        ? [create("details", { id: "mt-past", open: coming.length === 0 || past.some((m) => m.id === opened || m.id === editing) }, create("summary", { textContent: `Đã họp (${past.length})` }), create("ul", { className: "cards" }, ...past.map(card)))]
        : []),
    );
  }

  render();
  return { refresh: render };
}
