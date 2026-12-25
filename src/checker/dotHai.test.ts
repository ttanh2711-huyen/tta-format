import { headerInputFromOptions, buildHeaderBlock } from "../ooxml/headerBlock";
import { lineShapeRun } from "../ooxml/lineShape";
import { parseStyleTable } from "../ooxml/styleResolver";
import { buildTitleBody, titleInputFromOptions } from "../ooxml/titleBlock";
import { extractDocModel, readParagraph } from "../rules/docModel";
import { buildPartyHeaderBlock, partyHeaderFromOptions } from "../standards/hd05/headerBlock";
import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import type { StandardProfile } from "../standards/types";
import { checkMissingComponents } from "./componentRules";
import { buildCheckDocument } from "./documentModel";
import { runChecks } from "./engine";
import { planFixes, simulateFixAll } from "./fixAll";
import { applyFix } from "./fixes";
import { checkHeadings } from "./headingRules";
import { groupTitle } from "./issueGroups";
import { checkHeaderLines } from "./lineRules";
import { needsReview } from "./ruleSets";
import { checkTitleMarks } from "./titleMarks";
import type { CheckDocument, Issue, PageInfo } from "./types";

/** Số và cách trình bày Phần, Chương, Mục, Điều, khoản có tiêu đề; đường kẻ ở khối đầu. Tài liệu dựng từ OOXML, chữ gõ tay, không style. */
const PAGE: PageInfo = { widthMm: 210, heightMm: 297, marginsMm: { top: 20, bottom: 20, left: 30, right: 20 }, headerDistanceMm: 12.5, footerDistanceMm: 10, mirrorMargins: false };
const read = (body: string): CheckDocument => buildCheckDocument(extractDocModel({ documentXml: `<w:document><w:body>${body}</w:body></w:document>` }), parseStyleTable(""), [PAGE]);

interface Look { b?: boolean; i?: boolean; u?: boolean; sz?: number; jc?: string; raw?: string }
const p = (text: string, { b, i, u, sz = 14, jc = "both", raw = "" }: Look = {}): string =>
  `<w:p><w:pPr><w:jc w:val="${jc}"/></w:pPr>${raw}<w:r><w:rPr>${b ? "<w:b/>" : ""}${i ? "<w:i/>" : ""}${u ? '<w:u w:val="single"/>' : ""}<w:sz w:val="${sz * 2}"/></w:rPr><w:t>${text}</w:t></w:r></w:p>`;
const h = (text: string, look: Look = {}): string => p(text, { b: true, jc: "center", ...look });
const dieu = (n: number | string, name = "Phạm vi điều chỉnh"): string => p(`Điều ${n}. ${name}`, { b: true });
const THAN = p("Nội dung mẫu của điều này được viết đủ dài để là một câu văn.");
const ids = (issues: readonly Issue[]): string[] => issues.map((issue) => issue.ruleId);
const headings = (body: string, profile: StandardProfile = ND30): Issue[] => checkHeadings(read(body), profile);
const fixed = (doc: CheckDocument, issues: readonly Issue[]): CheckDocument => issues.reduce((d, issue) => (issue.fix ? applyFix(d, issue.fix) : d), doc);

describe("Phần, Chương, Mục, Điều gõ tay", () => {
  it("trình bày đúng: không báo gì", () => {
    const body = h("Phần I") + h("QUY ĐỊNH CHUNG") + h("Chương I") + h("PHẠM VI") + dieu(1) + THAN + h("Chương II") + h("TỔ CHỨC") + h("Mục 1") + h("CẤP XÃ") + h("Tiểu mục 1") + h("NHÂN LỰC") + dieu(2) + THAN + h("Mục 2") + h("CẤP THÀNH PHỐ") + h("Tiểu mục 1") + h("KINH PHÍ") + dieu(3) + THAN + h("Phần II") + h("THỰC HIỆN") + h("Chương III") + h("HIỆU LỰC") + dieu(4) + THAN;
    expect(headings(body)).toEqual([]);
    expect(headings(body, HD05)).toEqual([]);
  });

  it("kiểu số: Phần, Chương La Mã; Mục, Điều Ả Rập; sửa được nhưng phải do người dùng bấm", () => {
    const doc = read(h("Chương 1") + h("PHẠM VI") + h("Mục I") + h("CẤP XÃ") + p("Điều I. Phạm vi", { b: true }) + THAN + h("CHƯƠNG 2") + h("TỔ CHỨC"));
    const issues = checkHeadings(doc, ND30);
    expect(ids(issues)).toEqual(["structure.heading.number", "structure.heading.number", "structure.heading.number", "structure.heading.number", "structure.heading.case"]);
    expect(issues.map((issue) => issue.expected)).toEqual(["I", "1", "1", "II", "Chương 2"]);
    expect(needsReview("structure.heading.number")).toBe(true);
    const after = fixed(doc, issues.slice(0, 4));
    expect(after.paragraphs.map((x) => x.resolved.text)).toEqual(expect.arrayContaining(["Chương I", "Mục 1", "Điều 1. Phạm vi"]));
    expect(checkHeadings(fixed(after, checkHeadings(after, ND30)), ND30)).toEqual([]);
  });

  it("số ghi bằng chữ: chuẩn Đảng được, chuẩn Chính quyền phải là số La Mã", () => {
    const body = h("Phần thứ nhất") + h("QUY ĐỊNH CHUNG") + h("Phần thứ hai") + h("THỰC HIỆN");
    expect(headings(body, HD05)).toEqual([]);
    const issues = headings(body);
    expect(ids(issues)).toEqual(["structure.heading.number", "structure.heading.number"]);
    expect(fixed(read(body), issues).paragraphs.map((x) => x.resolved.text)).toEqual(["Phần I", "QUY ĐỊNH CHUNG", "Phần II", "THỰC HIỆN"]);
    expect(ids(headings(h("Phần thứ nhất") + h("A B") + h("Phần thứ ba") + h("C D"), HD05))).toEqual(["structure.heading.order"]);
    const upper = read(h("PHẦN THỨ NHẤT") + h("QUY ĐỊNH CHUNG"));
    expect(fixed(upper, checkHeadings(upper, HD05)).paragraphs[0].resolved.text).toBe("Phần thứ nhất");
  });

  it("thứ tự: nhảy số, trùng số, Mục không bắt đầu lại, Điều quay về 1 ở Chương mới", () => {
    const chapter = (n: string): string => h(`Chương ${n}`) + h("TÊN CHƯƠNG");
    expect(headings(chapter("I") + chapter("III")).map((x) => [x.ruleId, x.expected, x.severity])).toEqual([["structure.heading.order", "Chương II", "warning"]]);
    expect(headings(chapter("II") + chapter("II")).map((x) => x.expected)).toEqual(["Chương III"]);
    expect(headings(chapter("I") + h("Mục 1") + h("A B") + chapter("II") + h("Mục 2") + h("C D")).map((x) => x.expected)).toEqual(["Mục 1"]);
    const again = headings(chapter("I") + dieu(1) + THAN + dieu(2) + THAN + chapter("II") + dieu(1) + THAN);
    expect(again.map((x) => [x.ruleId, x.expected])).toEqual([["structure.dieu.sequence", "Điều 3"]]);
    expect(again[0].message).toContain("chạy suốt văn bản");
    expect(ids(headings(dieu(1) + THAN + dieu(3) + THAN + dieu(4) + THAN))).toEqual(["structure.dieu.sequence"]);
    expect(headings(dieu(5) + THAN + dieu("5a") + THAN + dieu(6) + THAN)).toEqual([]);
  });

  it("văn bản ban hành kèm theo và phụ lục có số thứ tự riêng; phần trích nguyên văn không tính", () => {
    const attached = h("QUY CHẾ") + h("Làm việc của cơ quan mẫu") + p("(Kèm theo Quyết định số 01/QĐ-MAU ngày 05 tháng 01 năm 2027)", { i: true, jc: "center" });
    expect(headings(dieu(1) + THAN + dieu(2) + THAN + dieu(3) + THAN + attached + h("Chương I") + h("QUY ĐỊNH CHUNG") + dieu(1) + THAN)).toEqual([]);
    const form = (n: number): string => p(`Mẫu số 0${n}`, { b: true }) + dieu(1) + THAN;
    expect(headings(dieu(1) + THAN + dieu(2) + THAN + form(1) + form(2))).toEqual([]);
    const amend = dieu(1, "Sửa đổi, bổ sung một số điều") + p("1. Sửa đổi Điều 7 như sau:") + p("“Điều 7. Trách nhiệm") + p("Điều 9. Kinh phí") + p("Kinh phí do ngân sách bảo đảm.”.") + dieu(2) + THAN;
    expect(headings(amend)).toEqual([]);
  });

  it("câu văn, viện dẫn, mục lục, chữ trong bảng không phải đề mục", () => {
    const sentences = ["Chương trình công tác năm 2027", "Mục tiêu 1 của kế hoạch", "Điều 5 Nghị định này quy định về nơi nhận.", "Chương II của Quy chế này áp dụng cho cấp xã.", "Phần 1 đã hoàn thành trong quý I.", "Mục 2 Chương I Quy chế này", "Điều 7 Luật mẫu", "Chương I......... 3", "Chương I QUY ĐỊNH CHUNG\t3", "Điều 1. Phạm vi điều chỉnh\t4"];
    expect(headings(sentences.map((s) => p(s)).join("") + p("Điều 9 Luật Đê điều quy định rõ việc này", { b: true }))).toEqual([]);
    expect(headings(`<w:tbl><w:tr><w:tc>${p("Chương 1")}</w:tc></w:tr></w:tbl>`)).toEqual([]);
  });

  it("nhãn và tên sai kiểu: canh giữa, đậm, đứng, in hoa; sửa hết trong hai lượt và không bị quy tắc đoạn văn kéo lại", () => {
    const doc = read(p("CHƯƠNG I", { jc: "left", i: true }) + p("Quy định chung", { b: true, jc: "center", sz: 12 }) + p("Điều 1: Phạm vi", { b: true }) + p("Điều 2. Đối tượng áp dụng") + THAN);
    const issues = checkHeadings(doc, ND30);
    expect(ids(issues)).toEqual(["structure.heading.case", "structure.heading.center", "structure.heading.format", "structure.title.upper", "structure.title.format", "structure.dieu.dot", "structure.dieu.bold"]);
    const all = runChecks(doc, ND30, [checkHeadings]);
    expect(all.filter((x) => x.location.kind === "paragraph" && x.location.index < 2 && !x.ruleId.startsWith("structure") && !x.ruleId.startsWith("font"))).toEqual([]);
    const done = simulateFixAll(doc, (d) => runChecks(d, ND30, [checkHeadings]));
    expect(checkHeadings(done.doc, ND30)).toEqual([]);
    expect(done.doc.paragraphs.slice(0, 4).map((x) => x.resolved.text)).toEqual(["Chương I", "QUY ĐỊNH CHUNG", "Điều 1. Phạm vi", "Điều 2. Đối tượng áp dụng"]);
  });

  it("tên viết liền nhãn; thiếu tên: Nghị định 30 báo, Hướng dẫn 05 ghi \"nếu có\" nên không báo", () => {
    expect(ids(headings(h("Chương I. QUY ĐỊNH CHUNG") + THAN))).toEqual(["structure.heading.line"]);
    expect(ids(headings(h("CHƯƠNG I: QUY ĐỊNH CHUNG") + THAN))).toEqual(["structure.heading.case", "structure.heading.line"]);
    expect(ids(headings(h("Chương I") + dieu(1) + THAN))).toEqual(["structure.heading.title"]);
    expect(headings(h("Chương I") + dieu(1) + THAN, HD05)).toEqual([]);
  });

  it("Điều viết liền nội dung dài chưa đậm: báo nhưng không tự in đậm cả câu", () => {
    const [issue] = headings(p("Điều 2. Quyết định này có hiệu lực kể từ ngày ký."));
    expect(issue.ruleId).toBe("structure.dieu.bold");
    expect(issue.fix).toBeUndefined();
  });
});

describe("tiêu đề không có dấu cuối, đứng riêng một dòng", () => {
  const marks = (body: string, profile: StandardProfile = ND30): Issue[] => checkTitleMarks(read(body), profile);
  const texts = (doc: CheckDocument): string[] => doc.paragraphs.map((x) => x.resolved.text);
  const LONG = "Trong tháng, cơ quan đã ban hành các văn bản chỉ đạo theo kế hoạch.";
  /** Đoạn có phần đầu đậm, phần sau chữ thường. */
  const runIn = (lead: string, rest: string, before = ""): string =>
    `<w:p><w:pPr><w:jc w:val="both"/></w:pPr>${before === "" ? "" : `<w:r><w:t xml:space="preserve">${before}</w:t></w:r>`}<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${lead}</w:t></w:r><w:r><w:t xml:space="preserve">${rest}</w:t></w:r></w:p>`;

  it("bỏ dấu cuối của đề mục I., 1., 1.1., Điều và tên Chương ở cả hai chuẩn", () => {
    const body = p("I. KẾT QUẢ THỰC HIỆN:", { b: true }) + p("1. Công tác chỉ đạo:", { b: true }) + p("1.1. Ban hành văn bản.", { b: true }) + THAN + p("2. Về tuyên truyền:") + THAN + p("II- Nhiệm vụ:") + THAN + h("Chương I") + h("QUY ĐỊNH CHUNG.") + p("Điều 1. Phạm vi điều chỉnh:", { b: true }) + THAN;
    for (const profile of [ND30, HD05]) {
      const issues = marks(body, profile);
      expect(issues.map((x) => [x.ruleId, x.severity])).toEqual(Array(7).fill(["structure.title.mark", "warning"]));
      const after = fixed(read(body), issues);
      expect(texts(after)).toEqual(["I. KẾT QUẢ THỰC HIỆN", "1. Công tác chỉ đạo", "1.1. Ban hành văn bản", texts(after)[3], "2. Về tuyên truyền", texts(after)[3], "II- Nhiệm vụ", texts(after)[3], "Chương I", "QUY ĐỊNH CHUNG", "Điều 1. Phạm vi điều chỉnh", texts(after)[3]]);
      expect(checkTitleMarks(after, profile)).toEqual([]);
      // Bỏ dấu xong không bị nhắc thêm dấu chấm trở lại.
      expect(ids(runChecks(after, profile, [])).filter((id) => id === "paragraph.endsWithPeriod")).toEqual([]);
    }
  });

  it("giữ dấu của câu dẫn, câu văn, biểu mẫu chưa điền và danh sách", () => {
    const keep = [
      p("1. Các đơn vị thực hiện nhiệm vụ sau:", { b: true }) + p("a) Phòng chuyên môn") + THAN,
      p("Điều 2.", { b: true }) + THAN,
      p("1. Hồ sơ gồm:") + p("- Tờ trình;") + THAN,
      p("1. Phòng Quản lý đê điều:") + p("- Theo dõi, đôn đốc.") + THAN,
      p("1. Quyết định này có hiệu lực kể từ ngày ký.") + THAN,
      p("1. Họ và tên:", { b: true }) + p("2. Chức vụ:", { b: true }),
      p("Điều 2. Quyết định này có hiệu lực kể từ ngày ký.", { b: true }) + p("Điều 3. Tổ chức thực hiện", { b: true }) + THAN,
      p("1. Quyết định này có hiệu lực kể từ ngày ký./.", { b: true }) + THAN,
    ];
    for (const body of keep) expect(marks(body)).toEqual([]);
  });

  it("nội dung viết liền sau tiêu đề đậm: tách xuống dòng dưới, bỏ dấu, phần nội dung vẫn chữ thường", () => {
    for (const body of [runIn("1. Công tác chỉ đạo:", ` ${LONG}`), runIn("Công tác chỉ đạo: ", LONG, "1. "), runIn("1. Công tác chỉ đạo", `: ${LONG}`), runIn("1. Công tác chỉ đạo.", ` ${LONG}`)]) {
      const doc = read(body + THAN);
      const issues = checkTitleMarks(doc, ND30);
      expect(ids(issues)).toEqual(["structure.title.line"]);
      const after = fixed(doc, issues);
      expect(texts(after).slice(0, 2)).toEqual(["1. Công tác chỉ đạo", LONG]);
      expect(after.paragraphs.map((x) => x.index)).toEqual([0, 1, 2]);
      expect(after.paragraphs[1].resolved.bold).toBe(false);
      expect(checkTitleMarks(after, ND30)).toEqual([]);
    }
    expect(marks(runIn("1. Công tác chỉ đạo:", ` ${LONG}`), HD05)[0].reference).toContain("không buộc");
  });

  it("nhãn điền thông tin, chữ đậm giữa câu, dòng ngắn không bị tách", () => {
    for (const body of [runIn("1. Thời gian:", ` ${LONG}`), runIn("2. Kinh phí:", " 10 triệu đồng.") + THAN, runIn("1. Giao phòng chuyên môn", ` ${LONG}`), runIn("Lưu ý:", ` ${LONG}`), p(`1. Công tác chỉ đạo: ${LONG}`)]) expect(marks(body)).toEqual([]);
  });

  it("nhiều chỗ tách trong một lượt: sửa từ dưới lên; Sửa nhanh bỏ qua vì cần xem trước", () => {
    const body = runIn("1. Công tác chỉ đạo:", ` ${LONG}`) + runIn("2. Công tác tuyên truyền:", ` ${LONG}`) + p("3. Về kinh phí:") + THAN;
    const check = (doc: CheckDocument): Issue[] => checkTitleMarks(doc, ND30);
    const plan = planFixes(check(read(body)));
    expect(plan.fixes.map((fix) => [fix.kind, "index" in fix && fix.index])).toEqual([["edits", 2], ["split", 1], ["split", 0]]);
    expect(planFixes(check(read(body)), { skipRule: needsReview }).fixes).toEqual([]);
    expect(planFixes(check(read(body)), { includeText: false }).fixes).toEqual([]);
    const done = simulateFixAll(read(body), check);
    expect(texts(done.doc).slice(0, 5)).toEqual(["1. Công tác chỉ đạo", LONG, "2. Công tác tuyên truyền", LONG, "3. Về kinh phí"]);
    expect(done.remaining).toEqual([]);
  });
});

describe("khoản có tiêu đề", () => {
  it("chuẩn Chính quyền: tiêu đề khoản một dòng riêng phải đậm; chuẩn Đảng không quy định", () => {
    const body = p("1. Công tác chỉ đạo") + THAN + p("2. Kết quả thực hiện", { b: true }) + p("a) Về đê điều") + THAN;
    const issues = headings(body);
    expect(issues.map((x) => [x.ruleId, x.severity, x.location.kind === "paragraph" && x.location.index])).toEqual([["structure.khoan.title", "warning", 0]]);
    expect(checkHeadings(fixed(read(body), issues), ND30)).toEqual([]);
    expect(headings(body, HD05)).toEqual([]);
    // Không kèm gợi ý thêm dấu chấm vào tiêu đề.
    expect(ids(runChecks(read(body), ND30, [checkHeadings])).filter((id) => id === "paragraph.endsWithPeriod")).toEqual([]);
    expect(planFixes(issues, { skipRule: needsReview }).fixes).toEqual([]);
  });

  it("câu văn, danh sách người, khoản cuối trước đề mục khác không bị báo", () => {
    expect(headings(p("1. Giao phòng chuyên môn theo dõi, báo cáo.") + THAN)).toEqual([]);
    expect(headings(p("Thành phần dự họp:") + p("1. Ông Mẫu A") + p("2. Ông Mẫu B") + p("3. Ông Mẫu C") + THAN)).toEqual([]);
    expect(headings(p("1. Tổ chức thực hiện") + p("II. KIẾN NGHỊ", { b: true }))).toEqual([]);
    expect(headings(p("1. Các nhiệm vụ gồm:") + p("a) Tuần tra đê;"))).toEqual([]);
  });
});

describe("đường kẻ khối đầu", () => {
  const cell = (body: string): string => `<w:tc>${body}</w:tc>`;
  const line = (lengthMm: number): string => lineShapeRun({ lengthMm, columnTwips: 4000, textSizePt: 13, id: 7 });
  const TIEU_NGU = "Độc lập - Tự do - Hạnh phúc";
  const head = (left: Look, right: Look, after = ""): string =>
    `<w:tbl><w:tr>${cell(p("SỞ MẪU", { sz: 13, jc: "center" }) + h("CHI CỤC MẪU", { sz: 13, ...left }))}${cell(h("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", { sz: 13 }) + h(TIEU_NGU, right))}</w:tr><w:tr>${cell(p("Số: 01/BC-MAU"))}${cell(p("Cần Thơ, ngày 05 tháng 01 năm 2027"))}</w:tr></w:tbl>${after}`;
  const lines = (body: string, profile: StandardProfile = ND30): Issue[] => checkHeaderLines(read(body), profile);
  const report = (after = ""): string => h("BÁO CÁO") + h("Kết quả công tác mẫu") + after + THAN;
  const BORDER = '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6"/></w:pBdr></w:pPr></w:p>';

  it("khối đầu do add-in dựng: không báo gì ở cả hai chuẩn, mọi mức tỉ lệ cho phép", () => {
    for (const ratio of [1 / 3, 0.4, 0.5]) {
      for (const issuer of ["Chi cục Thủy lợi", "Ủy ban nhân dân xã Mẫu", "Ban Chỉ huy Phòng thủ dân sự và Phòng, chống thiên tai cấp thành phố"]) {
        const values = { agencyLineRatio: ratio, titleLineRatio: ratio };
        const subject = "Kết quả thực hiện công tác phòng, chống thiên tai sáu tháng đầu năm và nhiệm vụ trọng tâm sáu tháng cuối năm";
        const body = buildHeaderBlock(headerInputFromOptions(ND30, values, { parentLines: ["Sở Mẫu"], issuer, numberRow: { so: "Số: 01/BC-MAU", placeDate: "Cần Thơ, ngày 05 tháng 01 năm 2027" } })) + buildTitleBody(titleInputFromOptions(ND30, values, { variant: "named", typeName: "Báo cáo", subject, recipients: [] }));
        expect(lines(body)).toEqual([]);
      }
    }
    const party = buildPartyHeaderBlock(partyHeaderFromOptions(HD05, {}, { parentLines: ["Đảng bộ Mẫu"], issuerLines: ["Chi bộ Mẫu"] }));
    expect(lines(party, HD05)).toEqual([]);
    expect(ids(lines(party.replace(/<mc:AlternateContent>[\s\S]*?<\/mc:AlternateContent>/g, ""), HD05))).toEqual(["header.line.tieuDe"]);
  });

  it("thiếu đường kẻ: báo từng chỗ, chỉ sang mục Sửa khối đầu; dưới trích yếu thì vẽ được ngay", () => {
    const issues = lines(head({}, {}, report()));
    expect(ids(issues)).toEqual(["header.line.tieuNgu", "header.line.coQuan", "header.line.trichYeu"]);
    expect(issues.every((x) => x.severity === "error" && x.message.includes("Sửa khối đầu"))).toBe(true);
    expect(issues.map((x) => x.fix?.kind)).toEqual([undefined, undefined, "titleLine"]);
    const doc = read(head({}, {}, report()));
    const fixed = checkHeaderLines(applyFix(doc, issues[2].fix!), ND30);
    expect(ids(fixed)).toEqual(["header.line.tieuNgu", "header.line.coQuan"]);
    expect(ids(lines(head({}, { raw: line(62) }, report(BORDER))))).toEqual(["header.line.coQuan"]);
    // Công văn không có tên loại: không đòi đường kẻ dưới trích yếu.
    expect(lines(head({ raw: line(15) }, { raw: line(62) }, p("Kính gửi: Sở Mẫu", { jc: "center" })))).toEqual([]);
  });

  it("quốc hiệu và tiêu ngữ gõ chung một đoạn vẫn xét được", () => {
    const joined = (raw = ""): string => `<w:tbl><w:tr>${cell(h("CHI CỤC MẪU", { sz: 13, raw: line(15) }))}${cell(h("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAMĐộc lập - Tự do - Hạnh phúc", { sz: 13, raw }))}</w:tr></w:tbl>`;
    expect(ids(lines(joined()))).toEqual(["header.line.tieuNgu"]);
    expect(lines(joined(line(59.3)))).toEqual([]);
    expect(lines(joined().replace("Hạnh phúc", "Hạnh phúc-------"))[0].message).toContain("đang gõ dấu gạch");
    expect(ids(checkMissingComponents(read(joined() + THAN), ND30)).filter((id) => /title|tieuNgu|header/.test(id))).toEqual([]);
  });

  it("đường kẻ neo ở đoạn khác, hình lạ, gạch chân: không báo thiếu nhầm", () => {
    const right = { raw: line(62) + line(15) };
    expect(lines(head({}, right))).toEqual([]);
    expect(lines(head({}, {}, p("", { raw: line(62) + line(15) }) + report(BORDER)))).toEqual([]);
    expect(lines(head({}, { raw: '<w:r><w:pict><v:group><v:line from="0,0" to="1,1"/></v:group></w:pict></w:r>' }))).toEqual([]);
    expect(ids(lines(head({ u: true }, { u: true })))).toEqual([]);
  });

  it("gõ dấu gạch nối thay đường kẻ thì báo, gạch dưới liền nét thì thôi", () => {
    const [issue] = lines(head({ raw: line(15) }, { raw: line(62) }, report(p("-------", { jc: "center" }))));
    expect(issue.ruleId).toBe("header.line.trichYeu");
    expect(issue.message).toContain("đang gõ dấu gạch");
    expect(issue.fix).toBeUndefined();
    expect(lines(head({ raw: line(15) }, { raw: line(62) }, report(p("_______", { jc: "center" }))))).toEqual([]);
  });

  it("sai độ dài: cảnh báo kèm khoảng đúng", () => {
    const issues = lines(head({ raw: line(33) }, { raw: line(30) }, report(p("", { raw: line(60) }))));
    expect(issues.map((x) => [x.ruleId, x.severity, x.actual])).toEqual([["header.line.tieuNgu", "warning", "30 mm"], ["header.line.coQuan", "warning", "33 mm"], ["header.line.trichYeu", "warning", "60 mm"]]);
    expect(issues[0].expected).toMatch(/^khoảng 6\d mm$/);
    // Vẽ lại ngay trong đoạn trống đang chứa đường kẻ cũ.
    const doc = read(head({ raw: line(33) }, { raw: line(30) }, report(p("", { raw: line(60) }))));
    expect(ids(checkHeaderLines(applyFix(doc, issues[2].fix!), ND30))).toEqual(["header.line.tieuNgu", "header.line.coQuan"]);
  });

  it("đọc đường thẳng kiểu cũ của file .doc và mũi tên thẳng không đầu", () => {
    expect(readParagraph('<w:p><w:r><w:pict><v:line id="a" from="36pt,2pt" to="144pt,2pt"/></w:pict></w:r></w:p>').floatingLinesMm).toEqual([38.1]);
    expect(readParagraph(p("", { raw: line(20).replace('prst="line"', 'prst="straightConnector1"') })).floatingLinesMm).toEqual([20]);
    const picture = readParagraph('<w:p><w:r><w:drawing><wp:inline><wp:extent cx="1" cy="1"/></wp:inline></w:drawing></w:r></w:p>');
    expect(picture.floatingLinesMm).toBeUndefined();
    expect(picture.otherDrawing).toBe(true);
  });
});

it("mọi quy tắc mới có tên nhóm riêng", () => {
  for (const id of ["structure.heading.number", "structure.heading.order", "structure.heading.case", "structure.heading.line", "structure.heading.center", "structure.heading.format", "structure.heading.title", "structure.title.mark", "structure.title.line", "structure.title.center", "structure.title.upper", "structure.title.format", "structure.dieu.dot", "structure.khoan.title", "header.line.tieuNgu", "header.line.coQuan", "header.line.trichYeu", "header.line.tieuDe"]) expect(groupTitle(id, [])).toMatch(/^(?:Đường kẻ|Từ|Tên|Tiêu đề|Phần|Khoản|Kiểu số|Thứ tự|Dấu chấm)/);
});
