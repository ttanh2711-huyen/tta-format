import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import { NO_BREAK_HYPHEN } from "../ooxml/noBreak";
import { readParagraph } from "../rules/docModel";
import { applyFix } from "./fixes";
import { planFixes } from "./fixAll";
import { checkNoBreakSoHieu } from "./noBreakRules";
import type { CheckDocument, CheckParagraph } from "./types";

const run = (text: string) => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`;
const para = (index: number, xml: string, inTable = false): CheckParagraph => ({ index, inTable, resolved: readParagraph(`<w:p>${xml}</w:p>`) });
const doc = (...paragraphs: CheckParagraph[]): CheckDocument => ({ pages: [], paragraphs });

describe("docModel: đọc gạch nối không ngắt", () => {
  it("<w:noBreakHyphen/> đọc thành '-' trong text, số hiệu dùng nó không bị ghi là còn gạch nối thường", () => {
    const p = readParagraph(`<w:p><w:r><w:t xml:space="preserve">Số: 05/QĐ</w:t><w:noBreakHyphen/><w:t>UBND</w:t></w:r></w:p>`);
    expect(p.text).toBe("Số: 05/QĐ-UBND");
    expect(p.breakableSoHieu).toBeUndefined();
  });

  it("số hiệu gõ bằng dấu '-' thường được ghi lại; text giữ nguyên '-'", () => {
    const p = readParagraph(`<w:p>${run("Nghị định số 30/2020/NĐ-CP ngày 05/3/2020")}</w:p>`);
    expect(p.text).toBe("Nghị định số 30/2020/NĐ-CP ngày 05/3/2020");
    expect(p.breakableSoHieu).toEqual(["30/2020/NĐ-CP"]);
  });

  it("ký tự U+2011 gõ thẳng cũng được coi là gạch nối không ngắt", () => {
    const p = readParagraph(`<w:p>${run(`Số 12/QĐ${NO_BREAK_HYPHEN}UBND`)}</w:p>`);
    expect(p.text).toBe("Số 12/QĐ-UBND");
    expect(p.breakableSoHieu).toBeUndefined();
  });
});

describe("quy tắc text.sohieu.nobreak", () => {
  it("báo cảnh báo cho số hiệu còn gạch nối thường, kèm sửa nhanh (đoạn ngoài bảng)", () => {
    const issues = checkNoBreakSoHieu(doc(para(0, run("Căn cứ Nghị định số 30/2020/NĐ-CP ngày 05/3/2020 của Chính phủ;"))), ND30);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ ruleId: "text.sohieu.nobreak", severity: "warning", actual: "30/2020/NĐ-CP", fix: { kind: "noBreak", index: 0 } });
    expect(issues[0].message).toContain("30/2020/NĐ-CP");
  });

  it("một đoạn nhiều số hiệu: một lỗi, liệt kê đủ", () => {
    const issues = checkNoBreakSoHieu(doc(para(0, run("Kèm 05/QĐ-UBND và 12/KH-CCTL"))), ND30);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain("05/QĐ-UBND");
    expect(issues[0].message).toContain("12/KH-CCTL");
  });

  it("đoạn trong bảng (khối đầu): báo kèm hướng dẫn gõ Ctrl+Shift+-, không có sửa tự động", () => {
    const issues = checkNoBreakSoHieu(doc(para(0, run("Số: 05/QĐ-UBND"), true)), ND30);
    expect(issues).toHaveLength(1);
    expect(issues[0].fix).toBeUndefined();
    expect(issues[0].message).toContain("Ctrl+Shift+-");
  });

  it("không báo khi số hiệu đã dùng gạch nối không ngắt, hoặc không có số hiệu", () => {
    const nb = `<w:r><w:t xml:space="preserve">Số: 05/QĐ</w:t><w:noBreakHyphen/><w:t>UBND</w:t></w:r>`;
    expect(checkNoBreakSoHieu(doc(para(0, nb), para(1, run("Độc lập - Tự do - Hạnh phúc"))), ND30)).toEqual([]);
  });

  it("chạy cả với chuẩn Đảng (Số 05-HD/VPTW)", () => {
    const issues = checkNoBreakSoHieu(doc(para(0, run("Số 05-HD/VPTW"))), HD05);
    expect(issues.map((i) => i.actual)).toEqual(["05-HD/VPTW"]);
  });

  it("sửa nhanh được gộp vào kế hoạch sửa và mô hình sau sửa không còn bị báo", () => {
    const d = doc(para(0, run("Theo 30/2020/NĐ-CP")));
    const issues = checkNoBreakSoHieu(d, ND30);
    const plan = planFixes(issues);
    expect(plan.changes).toHaveLength(1);
    expect(plan.manual).toEqual([]);
    expect(checkNoBreakSoHieu(applyFix(d, issues[0].fix!), ND30)).toEqual([]);
  });
});
