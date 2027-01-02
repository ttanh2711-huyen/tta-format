import { buildCheckDocument } from "../checker/documentModel";
import { parseStyleTable } from "../ooxml/styleResolver";
import { extractDocModel } from "../rules/docModel";
import type { CheckDocument, Issue } from "../checker/types";
import { mountApp, setStatus } from "./app";

/**
 * Trang xem trước giao diện (chỉ có ở bản phát triển, không vào bản phát hành): giả lập Office và Word tối thiểu để dựng
 * bảng TTA-Format ngoài Word, dùng để xem và chụp giao diện. Mọi thao tác ghi vào tài liệu báo lỗi "chỉ xem trước".
 */
type Loose = Record<string, unknown>;

const reject = (): Promise<never> => Promise.reject(new Error("Đang xem trước giao diện, không có tài liệu Word."));

const globals = globalThis as unknown as Loose;
globals.Office = {
  HostType: { Word: "Word" },
  onReady: (callback: (info: { host: string }) => void) => Promise.resolve(callback({ host: "Word" })),
  context: { requirements: { isSetSupported: () => true }, document: {} },
};
globals.Word = { run: reject };

/** Lỗi mẫu cho nút "Kiểm tra" của bản xem trước, để xem cách gom nhóm. */
const at = (index: number, excerpt: string) => ({ kind: "paragraph" as const, index, excerpt });
const SAMPLE_ISSUES: Issue[] = [
  { ruleId: "missing.hoTen", severity: "error", message: "Thiếu họ và tên người ký dưới chức vụ.", reference: "Phụ lục I", location: at(14, "PHÓ CHI CỤC TRƯỞNG") },
  { ruleId: "text.placeholder", severity: "error", message: 'Còn chỗ chưa xử lý "[…]"; hãy điền hoặc xoá.', reference: "Văn bản chưa hoàn chỉnh", location: at(9, "Tổng số […] hộ…"), actual: "[…]" },
  { ruleId: "page.margin.left", severity: "error", message: "Lề trái 25 mm không đúng; chuẩn cho phép 30-35 mm.", reference: "Phụ lục I, mục I.5", location: { kind: "page", section: 1 } },
  { ruleId: "font.size", severity: "error", message: "Cỡ chữ 12 pt ngoài quy định cho nội dung: 13-14 pt.", reference: "Phụ lục I", location: at(7, "Thực hiện Kế hoạch số 12/KH-UBND…"), fix: { kind: "font", index: 7, sizePt: 14, label: "Cỡ 14 pt" } },
  { ruleId: "font.size", severity: "error", message: "Cỡ chữ 12 pt ngoài quy định cho nội dung: 13-14 pt.", reference: "Phụ lục I", location: at(9, "Đề nghị các phòng, ban…"), fix: { kind: "font", index: 9, sizePt: 14, label: "Cỡ 14 pt" } },
  { ruleId: "paragraph.firstLineIndent", severity: "error", message: "Dòng đầu của đoạn chưa thụt vào; cần 10 mm.", reference: "Phụ lục I", location: at(8, "Ủy ban nhân dân xã báo cáo…"), fix: { kind: "paragraph", index: 8, firstLineIndentMm: 10, label: "Thụt 10 mm" } },
  { ruleId: "paragraph.spacing", severity: "warning", message: "Giãn đoạn trước và sau tổng 0 pt; tối thiểu 6 pt.", reference: "Phụ lục I", location: at(10, "Trân trọng./.") },
  { ruleId: "header.date.italic", severity: "error", message: "Địa danh và ngày tháng phải in nghiêng.", reference: "Phụ lục I", location: at(3, "Cần Thơ, ngày 16 tháng 10 năm 2026"), fix: { kind: "font", index: 3, italic: true, label: "In nghiêng" } },
  { ruleId: "cap.referenceLower", severity: "warning", message: "Khi viện dẫn, \"khoản\", \"điểm\" viết thường: \"Khoản 2\".", reference: "Phụ lục II", location: at(7, "…theo Khoản 2 Điều 5…"), fix: { kind: "edits", index: 7, edits: [{ find: "Khoản 2", replacement: "khoản 2" }], label: "Viết thường: khoản 2" } },
  { ruleId: "footer.hoTen.bold", severity: "error", message: "Họ và tên người ký phải in đậm.", reference: "Phụ lục I", location: at(15, "Nguyễn Văn A"), fix: { kind: "font", index: 15, bold: true, label: "In đậm họ tên" } },
];

// Vài đoạn mẫu để mục "Dọn chữ" và "Mục lục" có nội dung khi xem trước.
const SAMPLE_PARAGRAPHS: ReadonlyArray<Partial<CheckDocument["paragraphs"][number]["resolved"]> & { text: string }> = [
  { text: "I. TÌNH HÌNH CHUNG", bold: true },
  { text: "Trong quý, đơn vị mẫu đã tổ chức kiểm tra hiện trạng các tuyến đê và ghi nhận" },
  { text: "một số vị trí cần được gia cố trước mùa mưa lũ." },
  { text: "" },
  { text: "1. Công tác kiểm tra", bold: true },
  { text: "\u00a7\u00acn v\u00de \u00ae\u00b7 ki\u00d3m tra.", legacyFonts: [".VnTime"], unicodeText: "Đơn vị đã kiểm tra." },
  { text: "II. KẾT QUẢ THỰC HIỆN", bold: true },
];

const SAMPLE_REVIEW: { doc: CheckDocument; issues: Issue[] } = { doc: { pages: [], paragraphs: SAMPLE_PARAGRAPHS.map((resolved, index) => ({ index, inTable: false, resolved: { kind: "paragraph", ...resolved } })) }, issues: SAMPLE_ISSUES };

const SAMPLE_TEMPLATE = "<w:document><w:body><w:p><w:r><w:t>Kính gửi: Ủy ban nhân dân {{Tên</w:t></w:r><w:r><w:t> xã}}</w:t></w:r></w:p><w:p><w:r><w:t>Đề nghị gửi báo cáo trước ngày {{Thời hạn}}.</w:t></w:r></w:p></w:body></w:document>";

const SAMPLE_TASKS = `<w:document><w:body><w:p><w:r><w:t>Số: 12/TB-MAU</w:t></w:r></w:p><w:tbl>${[["TT", "Nhiệm vụ", "Chủ trì", "Phối hợp", "Thời hạn", "Sản phẩm"], ["1", "Rà soát tuyến đê mẫu", "Phòng A", "Phòng B", "05/01/2027", "Báo cáo"], ["2", "Cập nhật số liệu mẫu", "Phòng B", "", "Quý I/2027", "Bảng số liệu"]].map((row) => `<w:tr>${row.map((text) => `<w:tc><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:tc>`).join("")}</w:tr>`).join("")}</w:tbl></w:body></w:document>`;

mountApp({
  readDoc: () => Promise.resolve(buildCheckDocument(extractDocModel({ documentXml: SAMPLE_TASKS }), parseStyleTable(""), [])),
  readParts: () => Promise.resolve([{ name: "word/document.xml", data: new TextEncoder().encode(SAMPLE_TEMPLATE) }]),
  readOpen: () => Promise.resolve(["I. Tình hình chung", "Trong quý, đơn vị kiểm tra 12 tuyến đê.", "II. Kết quả thực hiện", "Đã xử lý 5 điểm sạt lở và bàn giao cho xã quản lý."].map((text, index) => ({ index, text }))),
  check: () => Promise.resolve(SAMPLE_REVIEW),
  review: () => Promise.resolve(SAMPLE_REVIEW),
});
setStatus("Xem trước giao diện (không có Word).");
