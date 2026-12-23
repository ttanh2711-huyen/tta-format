import { cleanText } from "../settings/danhSach";
import { cleanTthc, newTthc, tthcFiles, validateTthc, waitingFor, type Channel, type TthcFile } from "../settings/hoSoTTHC";
import type { KeyValueStore } from "../settings/storage";
import { cleanIsoDoc, isoDocs, newIsoDoc, validateIsoDoc, type IsoDoc } from "../settings/taiLieuIso";
import { parsePasted } from "./bangDan";
import { dayInCell, readByHeader } from "./theoTieuDe";

/** Kết quả nhập một bảng dán từ Excel vào sổ. */
export interface PasteResult {
  added: number;
  updated: number;
  existed: number;
  /** Dòng không nhập được kèm lý do. */
  errors: string[];
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
/** Dòng trống hoặc dòng tiêu đề nhóm: không quá một ô có chữ. */
const isGroupRow = (row: readonly string[]): boolean => row.filter((cell) => cell !== "" && !/^(?:\d+|[IVXLC]+|[A-ZĐ])[.)]?$/u.test(cell)).length <= 1;
/** Dòng đánh số cột "(1) (2) (3)" hoặc "1 2 3" dưới tiêu đề. */
const isNumberRow = (row: readonly string[]): boolean => row.every((cell) => cell === "" || /^\(?\d+\)?$/u.test(cell));

const TTHC_COLUMNS = {
  maHoSo: /mã (?:số )?hồ sơ|số hồ sơ|^mã hs/iu,
  linhVuc: /lĩnh vực/iu,
  nguoiNop: /người nộp|chủ hồ sơ|tên (?:tổ chức|cá nhân)|họ (?:và )?tên/iu,
  tenTTHC: /tên (?:tthc|thủ tục|dịch vụ)|^thủ tục|^tthc/iu,
  hanGiay: /hẹn trả|hạn trả|hạn (?:xử lý|giải quyết)/iu,
  ngayNhan: /ngày (?:nhận|tiếp nhận|nộp)|^(?:tiếp )?nhận hồ sơ/iu,
  ngayXong: /ngày (?:có kết quả|trả|kết thúc|hoàn thành)|^trả kết quả/iu,
  coQuan: /cơ quan|đơn vị/iu,
};

/**
 * Nhập danh sách hồ sơ xuất từ hệ thống một cửa. Hồ sơ đã có (cùng mã) chỉ được ghi thêm ngày trả kết quả, những gì đã nhập tay giữ nguyên.
 */
export function pasteTthc(store: KeyValueStore, text: string, fallback: { linhVuc: string; hinhThuc: Channel }, today: string): PasteResult | { error: string } {
  const rows = parsePasted(text);
  const found = readByHeader(rows, TTHC_COLUMNS, ["tenTTHC", "ngayNhan", "hanGiay"]);
  if (!found) return { error: "Không thấy dòng tiêu đề có đủ cột tên thủ tục, ngày nhận và ngày hẹn trả. Hãy chép cả dòng tiêu đề." };
  const result: PasteResult = { added: 0, updated: 0, existed: 0, errors: [] };
  rows.slice(found.header + 1).forEach((row, i) => {
    if (isGroupRow(row) || isNumberRow(row)) return;
    const cell = (key: keyof typeof TTHC_COLUMNS): string => cleanText(row[found.at[key] ?? -1] ?? "");
    const fail = (why: string): void => void result.errors.push(`Dòng ${found.header + i + 2}: ${why}`);
    const ngayXong = dayInCell(cell("ngayXong"));
    if (cell("ngayXong") !== "" && ngayXong === "") return fail(`ngày trả "${cell("ngayXong")}" không đọc được.`);
    if (ngayXong > today) return fail("ngày trả kết quả ở sau hôm nay; ngày trong Excel có thể đang để kiểu tháng/ngày/năm.");
    const file: TthcFile = cleanTthc({
      ...newTthc(dayInCell(cell("ngayNhan"))),
      maHoSo: cell("maHoSo"),
      tenTTHC: cell("tenTTHC"),
      linhVuc: cell("linhVuc") || fallback.linhVuc,
      nguoiNop: cell("nguoiNop"),
      coQuan: cell("coQuan"),
      hinhThuc: fallback.hinhThuc,
      hanGiay: dayInCell(cell("hanGiay")),
      ketQua: ngayXong === "" ? "dangGiai" : "traKetQua",
      ngayXong,
    });
    if (file.ngayNhan > today) return fail("ngày nhận ở sau hôm nay; ngày trong Excel có thể đang để kiểu tháng/ngày/năm.");
    const list = tthcFiles.list(store);
    const old = list.find((f) => (file.maHoSo !== "" ? same(f.maHoSo, file.maHoSo) : f.ngayNhan === file.ngayNhan && same(f.tenTTHC, file.tenTTHC) && same(f.nguoiNop, file.nguoiNop)));
    if (old) {
      if (old.ketQua !== "dangGiai" || ngayXong === "") {
        result.existed += 1;
        return;
      }
      if (waitingFor(old)) return fail(`hồ sơ ${file.maHoSo} đang chờ bổ sung; hãy ghi ngày nhận đủ trước.`);
      if (ngayXong < old.ngayNhan) return fail("ngày trả kết quả trước ngày nhận.");
      tthcFiles.save(store, { ...old, ketQua: "traKetQua", ngayXong });
      result.updated += 1;
      return;
    }
    const errors = validateTthc(file, list);
    if (errors.length > 0) return fail(errors.join(" "));
    tthcFiles.save(store, file);
    result.added += 1;
  });
  return result;
}

const ISO_COLUMNS = {
  maHieu: /mã (?:hiệu|số|tài liệu)|^(?:số )?ký hiệu|^mã$/iu,
  loai: /loại/iu,
  hanRaSoat: /rà soát/iu,
  ten: /tên/iu,
  lan: /lần (?:ban hành|sửa đổi|soát xét)|phiên bản/iu,
  ngay: /hiệu lực|ngày (?:ban hành|áp dụng)/iu,
  donVi: /đơn vị|phòng|bộ phận|nơi giữ/iu,
};

/** Nhập danh mục tài liệu ISO có sẵn; tài liệu cùng mã hiệu đã có thì giữ nguyên. */
export function pasteIsoDocs(store: KeyValueStore, text: string): PasteResult | { error: string } {
  const rows = parsePasted(text);
  const found = readByHeader(rows, ISO_COLUMNS, ["maHieu", "ten", "lan", "ngay"]);
  if (!found) return { error: "Không thấy dòng tiêu đề có đủ cột mã hiệu, tên tài liệu, lần ban hành và ngày hiệu lực. Hãy chép cả dòng tiêu đề." };
  const result: PasteResult = { added: 0, updated: 0, existed: 0, errors: [] };
  rows.slice(found.header + 1).forEach((row, i) => {
    if (isGroupRow(row) || isNumberRow(row)) return;
    const cell = (key: keyof typeof ISO_COLUMNS): string => cleanText(row[found.at[key] ?? -1] ?? "");
    const doc: IsoDoc = cleanIsoDoc({ ...newIsoDoc(), maHieu: cell("maHieu"), ten: cell("ten"), loai: cell("loai"), donVi: cell("donVi"), hanRaSoat: dayInCell(cell("hanRaSoat")), banHanh: [{ lan: cell("lan"), ngayHieuLuc: dayInCell(cell("ngay")), noiDung: "" }] });
    const list = isoDocs.list(store);
    if (doc.maHieu !== "" && list.some((d) => same(d.maHieu, doc.maHieu))) {
      result.existed += 1;
      return;
    }
    const errors = validateIsoDoc(doc, list);
    if (errors.length > 0) return void result.errors.push(`Dòng ${found.header + i + 2}: ${errors.join(" ")}`);
    isoDocs.save(store, doc);
    result.added += 1;
  });
  return result;
}

const MAX_SHOWN = 5;
export function pasteText(result: PasteResult, what: string): string {
  const parts = [`Đã thêm ${result.added} ${what}`, ...(result.updated > 0 ? [`ghi ngày trả cho ${result.updated}`] : []), ...(result.existed > 0 ? [`giữ nguyên ${result.existed} đã có`] : [])];
  const failed = result.errors.length === 0 ? "" : ` ${result.errors.length} dòng chưa nhập được. ${result.errors.slice(0, MAX_SHOWN).join(" ")}${result.errors.length > MAX_SHOWN ? " …" : ""}`;
  return `${parts.join(", ")}.${failed}`;
}
