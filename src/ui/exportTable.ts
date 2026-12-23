import { buildTableDocx, type HeadCell } from "../checker/exportDocx";
import { buildXlsx } from "../ooxml/xlsx";
import { toBase64 } from "../ooxml/zipStore";
import { button, create } from "./dom";

export interface TableExport {
  id: string;
  /** Tiêu đề của bảng Word. */
  title: string;
  sheet: string;
  fileName: string;
  rows: () => string[][];
  landscape?: boolean;
  /** Các dòng đứng trên bảng trong bản Word. */
  intro?: () => string[];
  /** Bề rộng cột (phần trăm) và chiều cao hàng tối thiểu của bản Word. */
  widths?: readonly number[];
  minRowMm?: number;
  /** Phần đầu bảng nhiều tầng và cỡ chữ của bản Word. */
  head?: ReadonlyArray<ReadonlyArray<HeadCell>>;
  sizePt?: number;
  onError: (text: string) => void;
}

/** Hai nút xuất một bảng: mở trong Word và tải Excel. */
export function exportButtons(table: TableExport): HTMLElement {
  const word = button(
    "Mở bảng trong Word",
    () => {
      const base64 = toBase64(buildTableDocx(table.title, table.rows(), { landscape: table.landscape ?? true, intro: table.intro?.(), widths: table.widths, minRowMm: table.minRowMm, head: table.head, sizePt: table.sizePt }));
      void Word.run(async (context) => {
        context.application.createDocument(base64).open();
        await context.sync();
      }).catch((error: unknown) => table.onError(`Không mở được bảng: ${error instanceof Error ? error.message : String(error)}`));
    },
    { id: `${table.id}-word` },
  );
  const xlsx = create("a", { textContent: "Tải Excel (.xlsx)", id: `${table.id}-xlsx`, download: `${table.fileName}.xlsx`, href: "#" });
  xlsx.addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([buildXlsx(table.sheet, table.rows()).buffer as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    xlsx.href = url;
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });
  return create("div", { className: "rp-actions" }, word, xlsx);
}
