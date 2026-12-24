import { assembleDocumentBody, BODY_MARKER, type AssembleInput } from "../ooxml/documentAssembler";
import { parseStyleTable } from "../ooxml/styleResolver";
import { extractDocModel } from "../rules/docModel";
import { assemblePartyDocumentBody } from "../standards/hd05/assembleDocument";
import { buildCheckDocument } from "./documentModel";
import type { CheckDocument, CheckParagraph } from "./types";

/** Văn bản đúng do add-in dựng, dùng chung cho các phép thử làm sai từng chỗ (chỉ dùng khi thử, không vào bản phát hành). */

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
export const p = (text: string, rPr = ""): string => `<w:p><w:pPr><w:ind w:firstLine="567"/><w:jc w:val="both"/><w:spacing w:before="120"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>${rPr}<w:sz w:val="28"/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const cell = (text: string): string => `<w:tc><w:tcPr><w:tcW w:w="4000" w:type="dxa"/></w:tcPr><w:p><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/></w:rPr><w:t>${text}</w:t></w:r></w:p></w:tc>`;
const BORDERS = ["top", "left", "bottom", "right", "insideH", "insideV"].map((side) => `<w:${side} w:val="single" w:sz="4"/>`).join("");
const TABLE = `<w:tbl><w:tblPr><w:tblBorders>${BORDERS}</w:tblBorders></w:tblPr><w:tr>${cell("Đơn vị")}${cell("Kết quả")}</w:tr><w:tr>${cell("Trạm Một")}${cell("Đạt")}</w:tr></w:tbl>`;
export const PROSE = "Trong quý I, đơn vị đã kiểm tra các tuyến đê trên địa bàn và lập biên bản tại hiện trường.";
export const CONTENT = p("I. KẾT QUẢ THỰC HIỆN", "<w:b/>") + p(PROSE) + p("1. Công tác kiểm tra", "<w:b/>") + p("a) Kiểm tra định kỳ các tuyến đê theo kế hoạch đã được phê duyệt.") + p("b) Kiểm tra đột xuất khi có dự báo triều cường từ cơ quan khí tượng.") + TABLE + p("Trên đây là kết quả thực hiện trong quý I của đơn vị./.");

const docOf = (xml: string, content = CONTENT): CheckDocument => {
  const marker = new RegExp(`<w:p>(?:(?!</w:p>).)*${BODY_MARKER}(?:(?!</w:p>).)*</w:p>`, "u");
  return buildCheckDocument(extractDocModel({ documentXml: `<w:document ${W}><w:body>${xml.replace(marker, () => content)}</w:body></w:document>` }), parseStyleTable("<w:styles></w:styles>"), []);
};

const HEADER: AssembleInput["header"] = {
  parentLines: ["Cơ quan chủ quản"],
  issuer: "Chi cục A",
  sizes: { parent: 13, issuer: 13, quocHieu: 13, tieuNgu: 14, so: 13, placeDate: 13, subject: 13 },
  agencyLineRatio: 1 / 2,
  textWidthMm: 160,
  numberRow: { so: "Số: 05/BC-CCA", placeDate: "Cần Thơ, ngày 05 tháng 01 năm 2026" },
};
const FOOTER: AssembleInput["footer"] = {
  recipients: ["Như trên"],
  luu: "VT, QLĐĐ",
  authority: "KT.",
  positionLines: ["Chi cục trưởng", "Phó Chi cục trưởng"],
  signerName: "Nguyễn Văn A",
  signGapLines: 6,
  sizes: { noiNhanTieuDe: 12, noiNhanDanhSach: 11, quyenHanChucVu: 14, hoTen: 14 },
  textWidthMm: 160,
};
const TITLE = { recipients: [] as string[], sizes: { tenLoai: 14, trichYeu: 14, kinhGui: 14 }, titleLineRatio: 1 / 2, textWidthMm: 160, lineMultiple: 1 };

export const letter = (): CheckDocument => docOf(assembleDocumentBody({ header: { ...HEADER, numberRow: { ...HEADER.numberRow!, so: "Số: 05/CCA-VP" }, subjectRow: { text: "V/v họp giao ban" }, recipientsRow: { label: "Kính gửi:", lines: ["Các phòng"], sizePt: 14 } }, footer: FOOTER }));
export const report = (content?: string): CheckDocument => docOf(assembleDocumentBody({ header: HEADER, title: { ...TITLE, variant: "named", typeName: "Báo cáo", subject: "Kết quả công tác quý I" }, footer: { ...FOOTER, recipients: ["Sở A"] } }), content);
/** Chuẩn Đảng giãn dòng cố định 18 đến 22 pt. */
const exact = (content: string): string => content.replace(/<w:spacing w:before="120"\/>/gu, '<w:spacing w:before="120" w:line="360" w:lineRule="exact"/>').replace("./.", ".");
export const partyReport = (content = CONTENT): CheckDocument =>
  docOf(
    assemblePartyDocumentBody({
      header: { parentLines: ["Đảng bộ A"], issuerLines: ["Chi bộ B"], sizes: { title: 15, parent: 14, issuer: 14, so: 14, placeDate: 14 }, numberRow: { so: "Số 05-BC/CB", placeDate: "Cần Thơ, ngày 03 tháng 02 năm 2026" }, textWidthMm: 165 },
      title: { variant: "coTenLoai", typeName: "Báo cáo", subject: "tình hình quý I", recipients: [], basis: [], sizes: { theLoai: 16, trichYeu: 14, trichYeuCongVan: 12, kinhGui: 14 }, lineExactPt: 20, textWidthMm: 165 },
      footer: { recipients: ["Đảng ủy A"], luu: "Chi bộ", drafter: "", authority: "T/M", positionLines: ["Chi bộ", "Bí thư"], signerName: "Nguyễn Văn A", confirmation: "", signGapLines: 6, sizes: { noiNhanTu: 14, noiNhanDanhSach: 12, quyenHan: 14, chucVu: 14, hoTen: 14, kyHieuNguoiSoan: 11 }, textWidthMm: 165 },
    }),
    exact(content),
  );

export type Look = Partial<CheckParagraph["resolved"]>;
export const change = (doc: CheckDocument, find: RegExp, patch: Look | ((text: string) => string)): CheckDocument => {
  let hit = false;
  const paragraphs = doc.paragraphs.map((item) => {
    if (hit || !find.test(item.resolved.text)) return item;
    hit = true;
    return { ...item, resolved: { ...item.resolved, ...(typeof patch === "function" ? { text: patch(item.resolved.text) } : patch) } };
  });
  if (!hit) throw new Error(`Không thấy đoạn khớp ${String(find)}`);
  return { ...doc, paragraphs };
};
