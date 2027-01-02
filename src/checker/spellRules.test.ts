import { needsReview } from "./ruleSets";
import { checkSpelling } from "./spellRules";
import { report } from "./testDocs";
import type { CheckDocument } from "./types";

const doc = (text: string): CheckDocument => ({ pages: [], paragraphs: [{ index: 0, inTable: false, resolved: { kind: "paragraph", text } }] });
const found = (text: string): string[] => checkSpelling(doc(text)).map((i) => `${i.ruleId}:${i.actual}>${i.expected ?? ""}`);

describe("soát chính tả", () => {
  it("câu đúng không bị báo", () => {
    expect(checkSpelling(report())).toEqual([]);
    const clean = [
      "Kết quả đạt được của cấp trên trên địa bàn; từ từ khắc phục, nghiêm túc, gắn kết, ghi nhận, kỹ lưỡng, cúng kiến, quy định.",
      "Đề nghị (Phụ lục 1) gồm: a) kiểm tra; b) rà soát; 1) báo cáo [kèm theo].",
      "Xem https://example.com/a,b và thư ban@example.com; v.v... lúc 10:30, TP.Cần Thơ.",
      "Nghị quyết số 05/NQ-HĐND của Hội đồng nhân dân tỉnh Sóc Trăng; địa bàn tỉnh Hậu Giang (cũ); phường Sóc Trăng, phường Ninh Kiều, xã Khánh Hoà.",
    ];
    for (const text of clean) expect(found(text)).toEqual([]);
  });

  it("từ lặp, dính dấu câu, ngoặc lẻ", () => {
    expect(found("Báo cáo của của đơn vị.")).toEqual(["spell.duplicate:của của>của"]);
    expect(found("Kiểm tra,rà soát trong ngày.Đề nghị phối hợp.")).toEqual(["spell.punctSpace:tra,rà>tra, rà"]);
    expect(found("Tổng hợp (theo biểu đính kèm và gửi về Chi cục.")).toEqual(["spell.brackets:(>"]);
  });

  it("âm đầu, thanh của âm tiết tắc", () => {
    expect(found("nghành thủy lợi, ngỉ lễ, gê gớm, cỹ thuật, kủa đơn vị")).toEqual(["spell.syllable:nghành>ngành"]);
    expect(found("đươc phê duyệt")).toEqual(["spell.tone:đươc>"]);
    const all = checkSpelling(doc("ngỉ lễ, gê gớm, cịp thời, kủa đơn vị"))[0].fix;
    expect(all?.kind === "edits" ? all.edits.map((e) => e.replacement) : []).toEqual(["nghỉ", "ghê", "kịp", "của"]);
  });

  it("tỉnh đã sáp nhập; tên phường, xã thiếu dấu", () => {
    expect(found("Các địa phương thuộc tỉnh Hậu Giang đã gửi báo cáo.")).toEqual(["spell.province:tỉnh Hậu Giang>"]);
    expect(found("Đoàn làm việc tại phường Ninh Kiêu và xã Phong Điên.")).toEqual(["spell.place:Ninh Kiêu>Ninh Kiều"]);
    expect(needsReview("spell.duplicate")).toBe(true);
  });
});
