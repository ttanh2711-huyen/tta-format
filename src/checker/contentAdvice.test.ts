import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import { BODY_MARKER } from "../ooxml/documentAssembler";
import { readParagraph } from "../rules/docModel";
import { checkBasisOrder } from "./basisOrderRules";
import { checkFirstCitations, checkRepeatedCitations } from "./citationRules";
import { applyFix } from "./fixes";
import { checkSignatureKeepWithBody } from "./layoutRules";
import type { CheckDocument, CheckParagraph } from "./types";

interface P {
  text: string;
  table?: number;
  keepNext?: boolean;
  align?: "center" | "both";
}

function doc(items: P[]): CheckDocument {
  const paragraphs: CheckParagraph[] = items.map((p, index) => ({
    index,
    inTable: p.table !== undefined,
    table: p.table === undefined ? undefined : { index: p.table, row: 0, col: 0 },
    resolved: { kind: "paragraph", text: p.text, align: p.align ?? "both", keepNext: p.keepNext },
  }));
  return { pages: [], paragraphs };
}

const FULL = "ngày 05 tháng 3 năm 2020 của Chính phủ về công tác văn thư";

describe("viện dẫn lại văn bản vẫn ghi đầy đủ (cite.repeat.full)", () => {
  const video = doc([
    { text: `Thực hiện Nghị định số 30/2020/NĐ-CP ${FULL}, Sở Nội vụ báo cáo như sau:` },
    { text: `1. Đăng ký văn bản đi, đến theo Nghị định số 30/2020/NĐ-CP ${FULL}.` },
    { text: `2. Lập hồ sơ công việc đúng Nghị định số 30/2020/NĐ-CP ${FULL}.` },
    { text: `3. Đề nghị các đơn vị tiếp tục thực hiện Nghị định số 30/2020/NĐ-CP ${FULL}.` },
  ]);

  it("lần đầu ghi đầy đủ không bị báo; các lần sau bị báo kèm cách sửa cắt đúng cụm ngày, cơ quan", () => {
    const issues = checkRepeatedCitations(video, ND30);
    expect(issues.map((i) => (i.location.kind === "paragraph" ? i.location.index : -1))).toEqual([1, 2, 3]);
    expect(issues[0]).toMatchObject({ ruleId: "cite.repeat.full", severity: "warning", fix: { kind: "edits", index: 1, edits: [{ find: ` ${FULL}`, replacement: "" }] } });
  });

  it("sửa xong còn đúng số, ký hiệu; kiểm tra lại không còn bị báo", () => {
    let fixed = video;
    for (const issue of checkRepeatedCitations(video, ND30)) fixed = applyFix(fixed, issue.fix!);
    expect(fixed.paragraphs[1].resolved.text).toBe("1. Đăng ký văn bản đi, đến theo Nghị định số 30/2020/NĐ-CP.");
    expect(fixed.paragraphs[0].resolved.text).toContain(FULL);
    expect(checkRepeatedCitations(fixed, ND30)).toEqual([]);
  });

  it("cụm ngày, cơ quan khác lần đầu: chỉ báo, không tự cắt", () => {
    const d = doc([{ text: `Theo Nghị định số 30/2020/NĐ-CP ${FULL};` }, { text: "Theo Nghị định số 30/2020/NĐ-CP ngày 05 tháng 3 năm 2020 của Chính phủ về văn thư lưu trữ." }]);
    const issues = checkRepeatedCitations(d, ND30);
    expect(issues).toHaveLength(1);
    expect(issues[0].fix).toBeUndefined();
  });

  it("lần lặp nằm cùng đoạn với lần đầu: chỉ báo, không tự cắt (không biết cắt chỗ nào)", () => {
    const d = doc([{ text: `Nghị định số 30/2020/NĐ-CP ${FULL}; theo Nghị định số 30/2020/NĐ-CP ${FULL}.` }]);
    const issues = checkRepeatedCitations(d, ND30);
    expect(issues).toHaveLength(1);
    expect(issues[0].fix).toBeUndefined();
  });

  it("lần sau đã ghi gọn, hoặc là văn bản khác, hoặc căn cứ ban hành, hoặc trong bảng: không báo", () => {
    const d = doc([
      { text: "CHỦ TỊCH ỦY BAN NHÂN DÂN XÃ", align: "center" },
      { text: `Căn cứ Nghị định số 30/2020/NĐ-CP ${FULL};` },
      { text: `Căn cứ Nghị định số 30/2020/NĐ-CP ${FULL}.` },
      { text: "QUYẾT ĐỊNH:", align: "center" },
      { text: `Điều 1. Thực hiện Nghị định số 30/2020/NĐ-CP ${FULL}.` },
      { text: "Điều 2. Thực hiện Nghị định số 30/2020/NĐ-CP." },
      { text: "Điều 3. Thực hiện Nghị định số 01/2021/NĐ-CP ngày 04 tháng 01 năm 2021 của Chính phủ về đăng ký doanh nghiệp." },
      { text: `Số ${FULL} Nghị định số 30/2020/NĐ-CP ${FULL}`, table: 0 },
    ]);
    expect(checkRepeatedCitations(d, ND30)).toEqual([]);
  });

  it("dạng ngày 05/3/2020; Luật, Pháp lệnh (không có số, ký hiệu) không xét", () => {
    const d = doc([
      { text: "Theo Thông tư số 01/2011/TT-BNV ngày 19/01/2011 của Bộ Nội vụ hướng dẫn thể thức." },
      { text: "Theo Thông tư số 01/2011/TT-BNV ngày 19/01/2011 của Bộ Nội vụ hướng dẫn thể thức." },
      { text: "Theo Luật Lưu trữ ngày 11 tháng 11 năm 2011." },
      { text: "Theo Luật Lưu trữ ngày 11 tháng 11 năm 2011." },
    ]);
    const issues = checkRepeatedCitations(d, ND30);
    expect(issues).toHaveLength(1);
    expect(issues[0].fix).toMatchObject({ kind: "edits", index: 1 });
  });
});

describe("viện dẫn lần đầu phải ghi đầy đủ (cite.first.short, Phụ lục I, II.6.b)", () => {
  const ids = (d: CheckDocument) => checkFirstCitations(d, ND30).map((i) => (i.location.kind === "paragraph" ? i.location.index : -1));

  it("lần đầu chỉ ghi số, ký hiệu: báo một lần, ở đoạn đầu tiên nhắc tới; không tự sửa", () => {
    const d = doc([{ text: "Thực hiện Nghị định số 30/2020/NĐ-CP, Sở báo cáo như sau:" }, { text: "Theo Nghị định số 30/2020/NĐ-CP." }]);
    const issues = checkFirstCitations(d, ND30);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ ruleId: "cite.first.short", severity: "warning", reference: "Phụ lục I, Phần I, Mục II.6.b" });
    expect(issues[0].fix).toBeUndefined();
    expect(ids(d)).toEqual([0]);
  });

  it("đã ghi đầy đủ lần đầu, hoặc đã ghi đầy đủ ở khối căn cứ: các lần ghi gọn không bị báo", () => {
    expect(ids(doc([{ text: `Theo Nghị định số 30/2020/NĐ-CP ${FULL}.` }, { text: "Theo Nghị định số 30/2020/NĐ-CP." }]))).toEqual([]);
    expect(ids(doc([{ text: `Căn cứ Nghị định số 30/2020/NĐ-CP ${FULL}.` }, { text: "QUYẾT ĐỊNH:", align: "center" }, { text: "Điều 1. Thực hiện Nghị định số 30/2020/NĐ-CP." }]))).toEqual([]);
  });

  it("ghi cơ quan trước, ngày sau vẫn là đầy đủ", () => {
    expect(ids(doc([{ text: "Phúc đáp Công văn số 12/UBND-VX của Ủy ban nhân dân xã A ngày 01/3/2026 về việc góp ý dự thảo." }]))).toEqual([]);
  });

  it("dòng căn giữa, đoạn trong bảng: không xét; chuẩn Đảng xét như chuẩn Chính quyền (HD 05, I.6.1.4)", () => {
    expect(ids(doc([{ text: "Triển khai Quyết định số 12/QĐ-UBND", align: "center" }, { text: "Quyết định số 12/QĐ-UBND", table: 0 }]))).toEqual([]);
    expect(checkFirstCitations(doc([{ text: "Theo Nghị định số 30/2020/NĐ-CP." }]), HD05)).toHaveLength(1);
  });
});

describe("chữ ký rơi một mình sang trang sau (footer.keepWithBody)", () => {
  const footer: P[] = [{ text: "Nơi nhận:", table: 0 }, { text: "- Như trên;", table: 0 }, { text: "GIÁM ĐỐC", table: 0 }];
  const header: P[] = [{ text: "SỞ NÔNG NGHIỆP", table: 1 }, { text: "Nội dung thứ nhất." }];

  it("đoạn cuối trước khối chữ ký chưa Keep with next: cảnh báo kèm sửa; sau sửa hết báo", () => {
    const d = doc([...header, { text: "Đề nghị Văn phòng bố trí kinh phí mua 03 máy mới." }, ...footer]);
    const issues = checkSignatureKeepWithBody(d);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ ruleId: "footer.keepWithBody", severity: "warning", fix: { kind: "keepNext", index: 2 } });
    expect(checkSignatureKeepWithBody(applyFix(d, issues[0].fix!))).toEqual([]);
  });

  it("đã Keep with next, hoặc chưa gõ nội dung (chữ đánh dấu chỗ nội dung), hoặc không có khối chữ ký: không báo", () => {
    expect(checkSignatureKeepWithBody(doc([...header, { text: "Đoạn cuối.", keepNext: true }, ...footer]))).toEqual([]);
    expect(checkSignatureKeepWithBody(doc([...header, { text: BODY_MARKER }, ...footer]))).toEqual([]);
    expect(checkSignatureKeepWithBody(doc([...header, { text: "Đoạn cuối." }]))).toEqual([]);
  });

  it("đoạn trống giữa nội dung và chữ ký không làm lỡ đoạn cuối", () => {
    const d = doc([...header, { text: "Đoạn cuối." }, { text: "   " }, ...footer]);
    expect(checkSignatureKeepWithBody(d)[0].fix).toMatchObject({ index: 2 });
  });

  it("liền trên khối chữ ký là bảng số liệu: không có đoạn cuối để giữ, không báo", () => {
    expect(checkSignatureKeepWithBody(doc([...header, { text: "Số liệu như sau:" }, { text: "STT", table: 5 }, ...footer]))).toEqual([]);
  });

  it("docModel đọc w:keepNext của đoạn", () => {
    expect(readParagraph("<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:t>A</w:t></w:r></w:p>").keepNext).toBe(true);
    expect(readParagraph('<w:p><w:pPr><w:keepNext w:val="0"/></w:pPr><w:r><w:t>A</w:t></w:r></w:p>').keepNext).toBe(false);
    expect(readParagraph("<w:p><w:pPr><w:keepLines/></w:pPr><w:r><w:t>A</w:t></w:r></w:p>").keepNext).toBeUndefined();
  });
});

describe("thứ tự căn cứ (basis.order.*)", () => {
  const quyetDinh = (lines: string[]): CheckDocument =>
    doc([
      { text: "QUYẾT ĐỊNH", align: "center" },
      { text: "Về việc A", align: "center" },
      { text: "CHỦ TỊCH ỦY BAN NHÂN DÂN", align: "center" },
      ...lines.map((text) => ({ text })),
      { text: "QUYẾT ĐỊNH:", align: "center" },
    ]);
  const ids = (d: CheckDocument, profile = ND30) => checkBasisOrder(d, profile).map((i) => i.ruleId);

  it("Luật rồi Nghị định rồi Quyết định rồi Theo đề nghị: đúng, không báo", () => {
    expect(ids(quyetDinh(["Căn cứ Luật Tổ chức chính quyền địa phương ngày 19 tháng 6 năm 2015;", "Căn cứ Nghị định số 30/2020/NĐ-CP ngày 05 tháng 3 năm 2020;", "Căn cứ Quyết định số 12/QĐ-UBND ngày 01 tháng 2 năm 2024;", "Theo đề nghị của Chánh Văn phòng."]))).toEqual([]);
  });

  it("Nghị định đứng trên Luật: cảnh báo ở dòng Luật, kèm lưu ý hai nhóm căn cứ", () => {
    const issues = checkBasisOrder(quyetDinh(["Căn cứ Nghị định số 30/2020/NĐ-CP ngày 05 tháng 3 năm 2020;", "Căn cứ Luật Lưu trữ ngày 11 tháng 11 năm 2011.;"]), ND30);
    expect(issues.map((i) => i.ruleId)).toEqual(["basis.order.rank"]);
    expect(issues[0].message).toContain("Luật");
    expect(issues[0].message).toContain("nhóm");
    expect(issues[0].fix).toBeUndefined();
  });

  it("dòng 'Theo đề nghị' ở giữa khối: cảnh báo dòng Căn cứ đứng sau nó", () => {
    expect(ids(quyetDinh(["Căn cứ Luật Lưu trữ ngày 11 tháng 11 năm 2011;", "Theo đề nghị của Chánh Văn phòng;", "Căn cứ Nghị định số 30/2020/NĐ-CP ngày 05 tháng 3 năm 2020."]))).toEqual(["basis.order.proposal"]);
  });

  it("Quyết định của Thủ tướng (QĐ-TTg) xếp trên Thông tư; văn bản không nhận ra thứ bậc thì bỏ qua", () => {
    expect(ids(quyetDinh(["Căn cứ Quyết định số 05/2022/QĐ-TTg ngày 01 tháng 2 năm 2022;", "Căn cứ Thông tư số 01/2011/TT-BNV ngày 19 tháng 01 năm 2011;", "Căn cứ Kế hoạch số 12/KH-UBND ngày 01 tháng 1 năm 2025."]))).toEqual([]);
  });

  it("không áp cho chuẩn Đảng", () => {
    expect(ids(quyetDinh(["Căn cứ Nghị định số 30/2020/NĐ-CP;", "Căn cứ Luật Lưu trữ."]), HD05)).toEqual([]);
  });
});
