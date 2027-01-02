import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import { buildCompliance, complianceSummary, complianceTable, rowOf, type RowStatus } from "./compliance";
import { runChecks } from "./engine";
import { buildReportDocx } from "./exportDocx";
import { formatReport } from "./exportReport";
import { allRules } from "./ruleSets";
import { change, letter, partyReport, report } from "./testDocs";
import type { CheckDocument } from "./types";
import type { StandardProfile } from "../standards/types";

const PAGE = { widthMm: 210, heightMm: 297, marginsMm: { top: 20, bottom: 20, left: 30, right: 15 }, headerDistanceMm: 12.5 } as CheckDocument["pages"][number];
const build = (source: CheckDocument, profile: StandardProfile = ND30) => {
  // Khoảng cách số trang tới mép trên của hai chuẩn khác nhau.
  const doc = { ...source, pages: [{ ...PAGE, headerDistanceMm: profile === ND30 ? 12.5 : 10 }] };
  return buildCompliance(doc, runChecks(doc, profile, allRules(profile)), profile);
};
const statusOf = (doc: CheckDocument, label: RegExp, profile: StandardProfile = ND30): RowStatus | undefined => build(doc, profile).rows.find((row) => label.test(row.label))?.status;

/** Mã quy tắc về nội dung, không thuộc thể thức nên không có dòng trong bảng. */
const CONTENT_RULES = /^(?:text\.(?:placeholder|spaces|date|tone|appendix|oldName)|number\.|table\.(?:tasks|width|repeatHeader)|basis\.library\.|spell\.)/u;

/** Mọi mã quy tắc viết trong mã nguồn của bộ kiểm tra. */
function ruleIdsInSource(): string[] {
  const root = join(__dirname, "..");
  const files = ["checker", "standards/nd30", "standards/hd05"].flatMap((dir) => readdirSync(join(root, dir)).filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts")).map((name) => join(root, dir, name)));
  return [...new Set(files.flatMap((file) => [...readFileSync(file, "utf8").matchAll(/"((?:missing|page|font|paragraph|list|structure|header|title|urgency|basis|footer|cite|text|punct|body|number|table|appendix|cap|extras)(?:\.[A-Za-z]+)+)"/gu)].map((m) => m[1])))];
}

describe("bảng đối chiếu thể thức", () => {
  it("mỗi mã quy tắc về thể thức thuộc một dòng, mã về nội dung thì không", () => {
    const ids = ruleIdsInSource();
    expect(ids.length).toBeGreaterThan(100);
    expect(ids.filter((id) => !CONTENT_RULES.test(id) && !rowOf(id))).toEqual([]);
    expect(ids.filter((id) => CONTENT_RULES.test(id) && rowOf(id))).toEqual([]);
  });

  it("văn bản đúng: không dòng nào sai, thiếu; điểm add-in không xét được thì nói rõ, không ghi đạt", () => {
    for (const [doc, profile] of [[letter(), ND30], [report(), ND30], [partyReport(), HD05]] as const) {
      const { rows } = build(doc, profile);
      expect(rows.filter((row) => row.status === "sai" || row.status === "thieu")).toEqual([]);
      expect(rows.filter((row) => row.status === "dat").length).toBeGreaterThanOrEqual(9);
      expect(rows.filter((row) => row.status === "chuaKiem").map((row) => row.label)).toEqual(expect.arrayContaining(["Dấu, chữ ký số của cơ quan", "Dấu chỉ độ mật"]));
      expect(rows.every((row) => row.note !== "" && row.reference.startsWith(profile === ND30 ? "Nghị định 30" : "Hướng dẫn 05"))).toBe(true);
    }
  });

  it("sai, thiếu, không có đúng dòng", () => {
    expect(statusOf(change(letter(), /^Số:/, { bold: true }), /^Số, ký hiệu/)).toBe("sai");
    expect(statusOf(change(letter(), /, ngày 05/, { text: "" }), /^Địa danh/)).toBe("thieu");
    expect(statusOf(report(), /^Kính gửi/)).toBe("khongCo");
    expect(statusOf(report(), /^Phụ lục/)).toBe("khongCo");
    expect(statusOf(change(report(), /^Trong quý I/, { italic: true }), /^Bố cục/)).toBe("xem");
  });

  it("ghi chú không thừa dấu câu ở cuối", () => {
    const { rows } = build(change(letter(), /^Độc lập/, { text: "Độc lập – Tự do – Hạnh phúc" }));
    expect(rows.find((row) => row.label.startsWith("Quốc hiệu"))?.status).toBe("sai");
    expect(rows.filter((row) => /[.;:]{2}|[;:]\./u.test(row.note))).toEqual([]);
  });

  it("khối đầu không đặt trong bảng thì ghi chưa kiểm tra được, không ghi đạt", () => {
    const doc = report();
    const loose = { ...doc, paragraphs: doc.paragraphs.map((p) => (p.table?.index === 0 ? { ...p, inTable: false, table: undefined } : p)) };
    expect(statusOf(loose, /^Tên cơ quan/)).toBe("chuaKiem");
    expect(statusOf(loose, /^Số, ký hiệu/)).toBe("chuaKiem");
  });

  it("hai cấp cơ quan gõ chung một đoạn thì ghi cần xem", () => {
    expect(statusOf(change(report(), /^CHI CỤC A/, { softBreak: true }), /^Tên cơ quan/)).toBe("xem");
  });

  it("mục soát nội dung đếm riêng, bảng tóm tắt và báo cáo có đủ dòng", () => {
    const result = build(change(report(), /^Trong quý I/, { text: "Trong quý I, đơn vị đã kiểm tra […] tuyến đê trên địa bàn và lập biên bản tại hiện trường." }));
    expect(result.outside).toBe(1);
    expect(complianceSummary(result.rows)).toMatch(/^\d+ (?:cần xem|đạt)/u);
    const table = complianceTable(result.rows);
    expect(table).toHaveLength(result.rows.length + 1);
    expect(new Set(table.map((row) => row.length))).toEqual(new Set([5]));
    const header = { standardName: ND30.name, checkedAt: new Date(2026, 0, 5), compliance: result.rows };
    expect(formatReport([], header)).toContain("BẢNG ĐỐI CHIẾU THỂ THỨC");
    const xml = new TextDecoder().decode(buildReportDocx([], header));
    expect(xml.match(/<w:tr>/gu)).toHaveLength(result.rows.length + 1);
    expect(formatReport([], { standardName: ND30.name, checkedAt: new Date(2026, 0, 5) })).not.toContain("BẢNG ĐỐI CHIẾU");
  });
});
