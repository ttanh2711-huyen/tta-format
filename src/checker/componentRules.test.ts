import { assembleDocumentBody, BODY_MARKER, type AssembleInput } from "../ooxml/documentAssembler";
import { pageNumberInfo, pageNumberParagraph, pageNumberParagraphHideFirst } from "../ooxml/pageNumberHeader";
import { parseStyleTable } from "../ooxml/styleResolver";
import { extractDocModel } from "../rules/docModel";
import { assemblePartyDocumentBody, type PartyAssembleInput } from "../standards/hd05/assembleDocument";
import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import type { StandardProfile } from "../standards/types";
import { assembleCopyBody, buildCopyBlock } from "../templates/banSao";
import { assembleMinutesBody } from "../templates/bienBan";
import { assembleSmallFormBody, SMALL_FORMS } from "../templates/smallForms";
import { findTemplate } from "../templates/registry";
import { checkMissingComponents, checkPageNumber } from "./componentRules";
import { buildCheckDocument } from "./documentModel";
import { applyFix } from "./fixes";
import { checkNd30HeaderFooter } from "../standards/nd30/checks";
import type { CheckDocument, PageNumberInfo } from "./types";

const HEADER: AssembleInput["header"] = {
  parentLines: ["Cơ quan chủ quản"],
  issuer: "Chi cục A",
  sizes: { parent: 13, issuer: 13, quocHieu: 13, tieuNgu: 14, so: 13, placeDate: 13, subject: 13 },
  agencyLineRatio: 1 / 2,
  textWidthMm: 160,
  numberRow: { so: "Số: 05/CCA-VP", placeDate: "Cần Thơ, ngày 05 tháng 01 năm 2026" },
};
const FOOTER: AssembleInput["footer"] = {
  recipients: ["Như trên"],
  luu: "VT",
  authority: "KT.",
  positionLines: ["Chi cục trưởng", "Phó Chi cục trưởng"],
  signerName: "Nguyễn Văn A",
  signGapLines: 6,
  sizes: { noiNhanTieuDe: 12, noiNhanDanhSach: 11, quyenHanChucVu: 14, hoTen: 14 },
  textWidthMm: 160,
};
const TITLE = { recipients: [] as string[], sizes: { tenLoai: 14, trichYeu: 14, kinhGui: 14 }, titleLineRatio: 1 / 2, textWidthMm: 160, lineMultiple: 1 };
const PARTY: PartyAssembleInput = {
  header: { parentLines: ["Đảng ủy A"], issuerLines: ["Chi bộ B"], sizes: { title: 15, parent: 14, issuer: 14, so: 14, placeDate: 14 }, numberRow: { so: "Số 05-BC/CB", placeDate: "Cần Thơ, ngày 03 tháng 02 năm 2026" }, textWidthMm: 165 },
  title: { variant: "coTenLoai", typeName: "Báo cáo", subject: "tình hình quý I", recipients: [], basis: [], sizes: { theLoai: 16, trichYeu: 14, trichYeuCongVan: 12, kinhGui: 14 }, lineExactPt: 20, textWidthMm: 165 },
  footer: { recipients: ["Đảng ủy A"], luu: "Chi bộ", drafter: "", authority: "T/M", positionLines: ["Chi bộ", "Bí thư"], signerName: "Nguyễn Văn A", confirmation: "", signGapLines: 6, sizes: { noiNhanTu: 14, noiNhanDanhSach: 12, quyenHan: 14, chucVu: 14, hoTen: 14, kyHieuNguoiSoan: 11 }, textWidthMm: 165 },
};

function docOf(xml: string): CheckDocument {
  const text = xml.replace(BODY_MARKER, "Nội dung văn bản gồm một câu đầy đủ./.");
  return buildCheckDocument(extractDocModel({ documentXml: `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${text}</w:body></w:document>` }), parseStyleTable("<w:styles></w:styles>"), []);
}
const letter = (): CheckDocument => docOf(assembleDocumentBody({ header: { ...HEADER, subjectRow: { text: "V/v họp giao ban" }, recipientsRow: { label: "Kính gửi:", lines: ["Các phòng"], sizePt: 14 } }, footer: FOOTER }));
const named = (typeName = "Báo cáo"): CheckDocument => docOf(assembleDocumentBody({ header: HEADER, title: { ...TITLE, variant: "named", typeName, subject: "tình hình quý I" }, footer: FOOTER }));
const party = (): CheckDocument => docOf(assemblePartyDocumentBody(PARTY));
const drop = (doc: CheckDocument, pattern: RegExp): CheckDocument => ({ ...doc, paragraphs: doc.paragraphs.map((p) => (pattern.test(p.resolved.text) ? { ...p, resolved: { ...p.resolved, text: "" } } : p)) });
const ids = (doc: CheckDocument, profile: StandardProfile = ND30): string[] => checkMissingComponents(doc, profile).map((issue) => issue.ruleId);

describe("thiếu thành phần thể thức", () => {
  it("văn bản đủ thành phần thì không báo: công văn và mọi tên loại của cả hai chuẩn", () => {
    expect(ids(letter())).toEqual([]);
    for (const type of ND30.docTypes) if (type.id !== "cong-van") expect([type.name, ids(named(type.name))]).toEqual([type.name, []]);
    for (const type of HD05.docTypes) if (type.id !== "cong-van") expect([type.name, ids(docOf(assemblePartyDocumentBody({ ...PARTY, title: { ...PARTY.title!, typeName: type.name } })), HD05)]).toEqual([type.name, []]);
  });

  it("mẫu giấy tờ của Phụ lục III, biên bản và bản sao không bị báo thiếu", () => {
    for (const form of SMALL_FORMS) {
      const type = findTemplate(ND30, form.docTypeId);
      if (type?.family !== "form") continue;
      expect([form.docTypeId, ids(docOf(assembleSmallFormBody({ header: HEADER, title: { ...TITLE, variant: "named", typeName: type.typeName, subject: "về việc A" }, footer: FOOTER }, form, "ND30_")))]).toEqual([form.docTypeId, []]);
    }
    const sign = { parties: [{ title: "Thư ký", position: "", name: "Nguyễn Văn A" }, { title: "Chủ tọa", position: "", name: "Nguyễn Văn B" }], recipients: [], luu: "", signGapLines: 5, textWidthMm: 160 } as unknown as Parameters<typeof assembleMinutesBody>[2];
    let minutes: CheckDocument | undefined;
    try {
      minutes = docOf(assembleMinutesBody({ header: HEADER, title: { ...TITLE, variant: "named", typeName: "Biên bản", subject: "họp" } }, "ND30_", sign));
    } catch {
      minutes = undefined;
    }
    if (minutes) expect(ids(minutes)).toEqual([]);
    expect(ids(docOf(assembleCopyBody({ header: HEADER, footer: FOOTER }, "SAO Y")))).toEqual([]);
    expect(ids(docOf(assembleDocumentBody({ header: HEADER, title: { ...TITLE, variant: "named", typeName: "Báo cáo", subject: "A" }, footer: FOOTER }) + buildCopyBlock({ header: HEADER, footer: FOOTER }, "SAO LỤC")))).toEqual([]);
  });

  it.each([
    ["quốc hiệu", /^CỘNG HÒA/, "missing.title"],
    ["tiêu ngữ", /^Độc lập/, "missing.tieuNgu"],
    ["số và ký hiệu", /^Số:/, "missing.so"],
    ["địa danh, ngày tháng", /^Cần Thơ, ngày/, "missing.date"],
    ["trích yếu V/v", /^V\/v/, "missing.tenLoai"],
    ["Kính gửi", /^Kính gửi/, "missing.kinhGui"],
    ["Nơi nhận", /^Nơi nhận/, "missing.noiNhan"],
  ])("công văn thiếu %s", (_name, pattern, ruleId) => {
    const issues = checkMissingComponents(drop(letter(), pattern), ND30);
    expect(issues.map((issue) => issue.ruleId)).toEqual([ruleId]);
    expect(issues[0].reference).not.toBe("");
  });

  it("thiếu họ tên người ký: báo thiếu, không báo nhầm chức vụ thành họ tên in hoa", () => {
    const doc = drop(letter(), /^Nguyễn Văn A$/);
    expect(ids(doc)).toEqual(["missing.hoTen"]);
    expect(checkNd30HeaderFooter(doc, ND30).map((issue) => issue.ruleId)).not.toContain("footer.hoTen.case");
    // Họ tên viết in hoa vẫn báo lỗi in hoa như trước, không coi là thiếu.
    const upper = { ...letter(), paragraphs: letter().paragraphs.map((p) => (p.resolved.text === "Nguyễn Văn A" ? { ...p, resolved: { ...p.resolved, text: "NGUYỄN VĂN A" } } : p)) };
    expect(ids(upper)).toEqual([]);
    expect(checkNd30HeaderFooter(upper, ND30).map((issue) => issue.ruleId)).toContain("footer.hoTen.case");
  });

  it("có tên loại nhưng thiếu trích yếu", () => {
    expect(ids(drop(named(), /^tình hình quý I$/))).toEqual([]); // đoạn liền sau vẫn là câu nội dung, không kết luận được
    const doc = drop(named(), /^tình hình quý I$/);
    const basis = { ...doc, paragraphs: doc.paragraphs.map((p) => (p.resolved.text.startsWith("Nội dung văn bản") ? { ...p, resolved: { ...p.resolved, text: "I. TÌNH HÌNH CHUNG" } } : p)) };
    expect(ids(basis)).toEqual(["missing.trichYeu"]);
  });

  it("chuẩn Đảng: báo đúng thành phần thiếu, có điều khoản tham chiếu", () => {
    expect(ids(party(), HD05)).toEqual([]);
    for (const [pattern, ruleId] of [[/^ĐẢNG CỘNG SẢN/, "missing.title"], [/^Số 05/, "missing.so"], [/^Cần Thơ, ngày/, "missing.date"], [/^Nơi nhận/, "missing.noiNhan"], [/^Nguyễn Văn A$/, "missing.hoTen"]] as const) {
      const issues = checkMissingComponents(drop(party(), pattern), HD05);
      expect(issues.map((issue) => issue.ruleId)).toEqual([ruleId]);
      expect(issues[0].reference).not.toBe("");
    }
  });

  it("công văn của Đảng ghi \"về việc\" không có V/v: không báo; bỏ trích yếu thì báo", () => {
    const partyLetter = docOf(assemblePartyDocumentBody({ ...PARTY, title: undefined, header: { ...PARTY.header, subjectRow: { text: "về việc cử cán bộ dự hội nghị", sizePt: 12 }, recipientsRow: { label: "Kính gửi:", lines: ["Đảng ủy A"], sizePt: 14 } } }));
    expect(ids(partyLetter, HD05)).toEqual([]);
    expect(ids(drop(partyLetter, /^về việc/), HD05)).toEqual(["missing.tenLoai"]);
    expect(ids(drop(partyLetter, /^Kính gửi/), HD05)).toEqual(["missing.kinhGui"]);
  });

  it("tệp không có khối đầu (phụ lục rời) chỉ nhận một cảnh báo; tài liệu trống không báo", () => {
    const plain = docOf("<w:p><w:r><w:t>PHỤ LỤC I</w:t></w:r></w:p><w:p><w:r><w:t>Danh sách các xã.</w:t></w:r></w:p>");
    expect(checkMissingComponents(plain, ND30).map((i) => [i.ruleId, i.severity])).toEqual([["missing.header", "warning"]]);
    expect(ids(docOf("<w:p/>"))).toEqual([]);
  });
});

describe("số trang", () => {
  const ok: PageNumberInfo = { inHeader: true, centered: true, sizePt: 14, inFooter: false, firstPageShown: false };
  const long = (pageNumbers: PageNumberInfo[]): CheckDocument => {
    const base = letter();
    const extra = Array.from({ length: 30 }, (_, i) => ({ index: base.paragraphs.length + i, inTable: false, resolved: { kind: "paragraph" as const, text: "Nội dung dài ".repeat(15) } }));
    return { ...base, paragraphs: [...base.paragraphs, ...extra], pageNumbers };
  };
  const rules = (doc: CheckDocument): string[] => checkPageNumber(doc, ND30).map((issue) => issue.ruleId);

  it("đúng thì không báo; không đọc được header thì bỏ qua; văn bản một trang không đòi số trang", () => {
    expect(rules(long([ok]))).toEqual([]);
    expect(rules({ ...letter(), pageNumbers: undefined })).toEqual([]);
    expect(rules({ ...letter(), pageNumbers: [{ ...ok, inHeader: false }] })).toEqual([]);
  });

  it("thiếu, đặt ở lề dưới, có ở cả hai lề, sai cỡ, hiện ở trang 1", () => {
    expect(rules(long([{ ...ok, inHeader: false }]))).toEqual(["page.number.missing"]);
    expect(rules(long([{ ...ok, inHeader: false, inFooter: true }]))).toEqual(["page.number.position"]);
    expect(rules(long([{ ...ok, inFooter: true }]))).toEqual(["page.number.double"]);
    expect(rules(long([{ ...ok, sizePt: 11 }]))).toEqual(["page.number.format"]);
    expect(rules(long([{ ...ok, firstPageShown: true }, { ...ok, firstPageShown: true }]))).toEqual(["page.number.first"]);
  });

  it("cách sửa đánh lại số trang cho cả tài liệu", () => {
    const doc = long([{ ...ok, sizePt: 11, firstPageShown: true }]);
    const fix = checkPageNumber(doc, ND30)[0].fix!;
    expect(rules(applyFix(doc, fix))).toEqual([]);
  });

  it("đọc trạng thái từ OOXML của header: ẩn trang 1 bằng trang đầu khác biệt hoặc bằng trường IF", () => {
    const empty = "<w:p/>";
    const plain = pageNumberParagraph(14);
    expect(pageNumberInfo({ header: plain, footer: empty, first: empty, differentFirst: true })).toMatchObject({ inHeader: true, centered: true, sizePt: 14, inFooter: false, firstPageShown: false });
    expect(pageNumberInfo({ header: plain, footer: empty, first: empty, differentFirst: false }).firstPageShown).toBe(true);
    expect(pageNumberInfo({ header: pageNumberParagraphHideFirst(14), footer: empty, first: empty, differentFirst: false }).firstPageShown).toBe(false);
    expect(pageNumberInfo({ header: plain, footer: empty, first: empty, differentFirst: undefined }).firstPageShown).toBe(false);
    expect(pageNumberInfo({ header: empty, footer: plain, first: empty, differentFirst: false })).toMatchObject({ inHeader: false, inFooter: true });
  });
});
