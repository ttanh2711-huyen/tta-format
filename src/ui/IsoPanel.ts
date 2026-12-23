import { isoDay, vnDay } from "../settings/ngay";
import { writeIsoLine } from "../office/isoHeader";
import { isoLine } from "../ooxml/isoLine";
import { button, create, errorText, field, messageLine } from "./dom";

const FIRST_PAGE = " Nếu văn bản đặt đầu trang riêng cho trang 1 thì hãy xem lại trang 1, bản Word này không cho add-in đọc thiết lập đó.";

/** Ghi (hoặc bỏ, khi `line` là null) dòng ISO ở đầu trang của văn bản đang mở rồi báo kết quả. */
export async function writeIsoHeader(line: string | null, show: (kind: "ok" | "warning" | "error", text: string) => void): Promise<void> {
  try {
    const { headers, firstPageUnknown } = await writeIsoLine(line);
    const text = headers === 0 ? "Đầu trang không có dòng thông tin ISO do add-in ghi." : line === null ? "Đã bỏ dòng thông tin ISO ở đầu trang." : "Đã ghi dòng thông tin ISO ở đầu trang.";
    show(headers === 0 || firstPageUnknown ? "warning" : "ok", `${text}${firstPageUnknown && headers > 0 ? FIRST_PAGE : ""}`);
  } catch (error) {
    show("error", `Không ghi được đầu trang: ${errorText(error)}`);
  }
}

/** Nhóm "Thông tin tài liệu ISO" ở mục Chèn thêm: mã hiệu, lần ban hành, ngày hiệu lực ở đầu trang của biểu mẫu nội bộ. */
export function mountIsoPanel(container: HTMLElement): void {
  const value = { maHieu: "", lan: "", ngay: isoDay(new Date()) };
  const { element: message, show } = messageLine("iso-message");
  const write = (line: string | null): Promise<void> => writeIsoHeader(line, show);

  container.append(
    create(
      "details",
      { id: "ip-group-iso" },
      create("summary", { textContent: "Thông tin tài liệu ISO ở đầu trang" }),
      create("p", { className: "note", textContent: "Dùng cho quy trình, biểu mẫu nội bộ, không dùng cho văn bản hành chính phát hành theo Nghị định 30. Đánh số trang trước rồi mới ghi dòng này. Cách trình bày là dòng chữ cỡ 11, căn phải; nếu cơ quan có mẫu riêng thì theo mẫu đó." }),
      create(
        "div",
        { className: "rg-form" },
        field("Mã hiệu", { id: "iso-code" }, (v) => (value.maHieu = v.trim())),
        field("Lần ban hành", { id: "iso-rev" }, (v) => (value.lan = v.trim())),
        field("Ngày hiệu lực", { id: "iso-date", type: "date", value: value.ngay }, (v) => (value.ngay = v)),
        create(
          "div",
          { className: "rp-actions" },
          button(
            "Ghi vào đầu trang",
            () => {
              if (value.maHieu === "" || value.lan === "" || vnDay(value.ngay) === "") return show("error", "Hãy nhập đủ mã hiệu, lần ban hành và ngày hiệu lực.");
              void write(isoLine({ maHieu: value.maHieu, lanBanHanh: value.lan, ngayHieuLuc: vnDay(value.ngay) }));
            },
            { id: "iso-write" },
          ),
          button("Bỏ dòng này", () => void write(null), { id: "iso-remove" }),
        ),
      ),
      message,
    ),
  );
}
