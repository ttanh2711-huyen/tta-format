import { buildCheckDocument } from "../../checker/documentModel";
import { runChecks } from "../../checker/engine";
import { applyFix } from "../../checker/fixes";
import { headerFooterRules } from "../../checker/ruleSets";
import type { CheckDocument, CheckParagraph, Issue } from "../../checker/types";
import { BODY_MARKER, type AssembleInput } from "../../ooxml/documentAssembler";
import { parseStyleTable } from "../../ooxml/styleResolver";
import { buildStyleSpecs } from "../../ooxml/styleSpecs";
import { toStyleDefinitionsXml } from "../../ooxml/styleXml";
import { extractDocModel } from "../../rules/docModel";
import { assembleDecisionBody, decisionRecipients, type DecisionInput } from "../../templates/quyetDinh";
import { checkNd30Basis } from "./decisionChecks";
import { ND30 } from "./profile";

interface P {
  text: string;
  italic?: boolean;
  bold?: boolean;
  sizePt?: number;
  table?: boolean;
}

function doc(paragraphs: P[]): CheckDocument {
  const list: CheckParagraph[] = paragraphs.map((p, index) => ({
    index,
    inTable: p.table === true,
    resolved: { kind: "paragraph", text: p.text, italic: p.italic, bold: p.bold, sizePt: p.sizePt ?? 14 },
  }));
  return { pages: [], paragraphs: list };
}

const run = (d: CheckDocument): Issue[] => checkNd30Basis(d, ND30);
const ids = (issues: Issue[]) => issues.map((i) => i.ruleId);
const block = (over: Partial<P>[] = []): P[] => [
  { text: "CHỦ TỊCH ỦY BAN NHÂN DÂN", bold: true },
  { text: "Căn cứ Luật A;", italic: true, ...over[0] },
  { text: "Theo đề nghị của Giám đốc Sở B.", italic: true, ...over[1] },
  { text: "QUYẾT ĐỊNH:", bold: true, ...over[2] },
  { text: "Nội dung điều 1." },
];

describe("phần căn cứ của quyết định", () => {
  it("đúng thì không lỗi", () => {
    expect(run(doc(block()))).toEqual([]);
  });

  it("không có dòng chốt thì không kiểm (đoạn bắt đầu bằng 'Căn cứ' trong thân văn bản thường)", () => {
    expect(run(doc([{ text: "Căn cứ vào quy định trên, đơn vị thực hiện như sau." }]))).toEqual([]);
  });

  it("căn cứ trong bảng không bị xét", () => {
    expect(run(doc([{ text: "Căn cứ Luật A", table: true }, { text: "QUYẾT ĐỊNH:", bold: true }]))).toEqual([]);
  });

  it("căn cứ không nghiêng được sửa", () => {
    const d = doc(block([{ italic: false }]));
    expect(ids(run(d))).toEqual(["basis.italic"]);
    expect(run(applyFix(d, run(d)[0].fix!)).length).toBe(0);
  });

  it("căn cứ sai cỡ được kẹp vào 13 đến 14", () => {
    const d = doc(block([{ sizePt: 16 }]));
    expect(ids(run(d))).toEqual(["basis.size"]);
    expect(run(applyFix(d, run(d)[0].fix!))).toEqual([]);
  });

  it("căn cứ giữa kết thúc không bằng chấm phẩy, căn cứ cuối không bằng dấu chấm (Phụ lục I, II.6)", () => {
    for (const [patch, rule] of [
      [[{ text: "Căn cứ Luật A." }], "basis.punctuation"],
      [[{}, { text: "Theo đề nghị của Giám đốc Sở B," }], "basis.punctuation"],
      [[{ text: "- Căn cứ Luật A;" }], "basis.dash"],
      [[{}, { text: "Theo đề nghị của Giám đốc Sở B;" }], "basis.punctuation"],
      [[{}, { text: "Theo đề nghị của Giám đốc Sở B" }], "basis.punctuation"],
    ] as const) {
      const d = doc(block([...patch]));
      expect(ids(run(d))).toEqual([rule]);
      expect(run(applyFix(d, run(d)[0].fix!))).toEqual([]);
    }
  });

  it("dòng chốt không đậm", () => {
    const d = doc(block([{}, {}, { bold: false }]));
    expect(ids(run(d))).toEqual(["basis.verdict.bold"]);
    expect(run(applyFix(d, run(d)[0].fix!))).toEqual([]);
  });

  it("QUYẾT NGHỊ cũng là dòng chốt", () => {
    const d = doc(block([{}, {}, { text: "QUYẾT NGHỊ:", bold: false }]));
    expect(ids(run(d))).toEqual(["basis.verdict.bold"]);
  });
});

describe("quyết định, nghị quyết theo Mẫu 1.1–1.3 và Mục II.6.a", () => {
  const fixAll = (d: CheckDocument, ruleId: string): CheckDocument => applyFix(d, run(d).find((i) => i.ruleId === ruleId)!.fix!);

  it("căn cứ Luật không ghi số; số của nghị định, nghị quyết giữ nguyên", () => {
    const d = doc(block([{ text: "Căn cứ Luật Lưu trữ số 33/2024/QH15 ngày 21 tháng 6 năm 2024;" }]));
    expect(ids(run(d))).toEqual(["basis.law.symbol"]);
    expect(fixAll(d, "basis.law.symbol").paragraphs[1].resolved.text).toBe("Căn cứ Luật Lưu trữ ngày 21 tháng 6 năm 2024;");
    for (const text of ["Căn cứ Nghị quyết số 76/2022/QH15 ngày 15 tháng 6 năm 2022;", "Căn cứ Nghị định số 66/2021/NĐ-CP quy định chi tiết Luật Đê điều;", "Căn cứ Kế hoạch thi hành pháp luật số 5/2025/QH15;"]) {
      expect(run(doc(block([{ text }])))).toEqual([]);
    }
    const two = doc(block([{ text: "Căn cứ Luật Đê điều số 79/2006/QH11; Luật sửa đổi, bổ sung một số điều số 60/2020/QH14;" }]));
    expect(fixAll(two, "basis.law.symbol").paragraphs[1].resolved.text).toBe("Căn cứ Luật Đê điều; Luật sửa đổi, bổ sung một số điều;");
  });

  it("quyết định ghi Theo đề nghị; nghị quyết không bắt buộc", () => {
    const d = doc(block([{}, { text: "Xét đề nghị của Giám đốc Sở B." }]));
    expect(ids(run(d))).toEqual(["basis.proposal.wording"]);
    expect(run(fixAll(d, "basis.proposal.wording"))).toEqual([]);
    expect(run(doc(block([{}, { text: "Xét đề nghị của Giám đốc Sở B." }, { text: "QUYẾT NGHỊ:" }])))).toEqual([]);
  });

  it("dòng chốt thiếu dấu hai chấm: báo, sửa được, căn cứ vẫn phải nghiêng", () => {
    const d = doc(block([{}, {}, { text: "QUYẾT ĐỊNH" }]));
    expect(ids(run(d))).toEqual(["basis.verdict.colon"]);
    expect(run(fixAll(d, "basis.verdict.colon"))).toEqual([]);
  });

  const titled = (authority: P[]): P[] => [{ text: "QUYẾT ĐỊNH", bold: true }, { text: "Về việc thành lập Tổ", bold: true }, { text: "______" }, ...authority, ...block().slice(1)];

  it("thiếu dòng thẩm quyền ban hành trên căn cứ", () => {
    expect(ids(run(doc(titled([]))))).toEqual(["basis.authority.missing"]);
    expect(run(doc(titled([{ text: "GIÁM ĐỐC TRUNG TÂM", bold: true }])))).toEqual([]);
    const notBold = doc(titled([{ text: "GIÁM ĐỐC TRUNG TÂM" }]));
    expect(ids(run(notBold))).toEqual(["basis.authority.bold"]);
    expect(run(fixAll(notBold, "basis.authority.bold"))).toEqual([]);
  });

  it('nơi nhận ghi "Như Điều N" theo Điều nêu trách nhiệm thi hành; không rõ Điều thì chỉ báo', () => {
    const d = doc([...block(), { text: "Điều 3. Các phòng chịu trách nhiệm thi hành Quyết định này./." }, { text: "- Như trên;", table: true }]);
    expect(ids(run(d))).toEqual(["footer.noiNhan.nhuDieu"]);
    expect(fixAll(d, "footer.noiNhan.nhuDieu").paragraphs.slice(-1)[0].resolved.text).toBe("- Như Điều 3;");
    const [unknown] = run(doc([...block(), { text: "- Như trên;", table: true }]));
    expect(unknown).toMatchObject({ ruleId: "footer.noiNhan.nhuDieu" });
    expect(unknown.fix).toBeUndefined();
  });

  it('tạo quyết định: "Như trên" trong ô nơi nhận thành "Như Điều N", nơi nhận khác giữ nguyên', () => {
    expect(decisionRecipients(["Như trên;", "Ban Giám đốc", "như trên"], 3)).toEqual(["Như Điều 3;", "Ban Giám đốc", "Như Điều 3"]);
  });

  it('công văn có "Như trên" thì không báo', () => {
    expect(run(doc([{ text: "Nội dung công văn." }, { text: "- Như trên;", table: true }]))).toEqual([]);
  });
});

describe("quyết định dựng từ trình tạo cho 0 lỗi", () => {
  const decision: DecisionInput = {
    kind: "quyetDinhTrucTiep",
    authority: "Chủ tịch Ủy ban nhân dân thành phố",
    basis: ["Căn cứ Luật Tổ chức chính quyền địa phương", "Theo đề nghị của Giám đốc Sở Nội vụ"],
    articleCount: 3,
    stylePrefix: "ND30_",
    sizes: { authority: 14, basis: 14, verdict: 14 },
    firstLineIndentMm: 12.7,
  };
  const input: AssembleInput = {
    header: {
      parentLines: ["Ủy ban nhân dân thành phố"],
      issuer: "Văn phòng",
      sizes: { parent: 13, issuer: 13, quocHieu: 13, tieuNgu: 14, so: 13, placeDate: 13 },
      agencyLineRatio: 1 / 2,
      textWidthMm: 160,
      numberRow: { so: "Số: 05/QĐ-VP", placeDate: "Cần Thơ, ngày 05 tháng 01 năm 2026" },
    },
    title: { variant: "named", typeName: "Quyết định", subject: "Về việc ban hành Quy chế", recipients: [], sizes: { tenLoai: 14, trichYeu: 14, kinhGui: 14 }, titleLineRatio: 1 / 2, textWidthMm: 160, lineMultiple: 1.17 },
    footer: {
      recipients: ["Như Điều 3"],
      luu: "VT",
      authority: "",
      positionLines: ["Chủ tịch"],
      signerName: "Nguyễn Văn A",
      signGapLines: 6,
      sizes: { noiNhanTieuDe: 12, noiNhanDanhSach: 11, quyenHanChucVu: 14, hoTen: 14 },
      textWidthMm: 160,
    },
  };

  it.each(["nghiQuyet", "quyetDinhTrucTiep", "quyetDinhGianTiep"] as const)("%s", (kind) => {
    const xml = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${assembleDecisionBody(input, { ...decision, kind }).replace(BODY_MARKER, "")}</w:body></w:document>`;
    const document = buildCheckDocument(extractDocModel({ documentXml: xml }), parseStyleTable(`<w:styles>${toStyleDefinitionsXml(buildStyleSpecs(ND30))}</w:styles>`), []);
    expect(runChecks(document, ND30, headerFooterRules(ND30))).toEqual([]);
  });
});
