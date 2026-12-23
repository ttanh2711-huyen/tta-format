import type { LegalBasis } from "../settings/canCu";
import { basisLibraryRule } from "./basisLibraryRules";
import type { CheckDocument } from "./types";
import { ND30 } from "../standards/nd30/profile";

const doc = (...texts: string[]): CheckDocument => ({ pages: [], paragraphs: texts.map((text, index) => ({ index, inTable: false, resolved: { kind: "paragraph", text } })) });
const basis = (text: string, over: Partial<LegalBasis> = {}): LegalBasis => ({ id: text, text, checkedOn: "2026-12-01", note: "", ...over });
const run = (bases: LegalBasis[], ...texts: string[]) => basisLibraryRule(bases, "2026-12-23")(doc(...texts), ND30).map((issue) => [issue.ruleId.replace("basis.library.", ""), issue.severity]);
const LINE = "Căn cứ Quyết định số 05/2020/QĐ-ABC ngày 05 tháng 3 năm 2020 của Cơ quan mẫu;";
const SAVED = "Căn cứ Quyết định số 5/2020/QĐ-ABC ngày 05 tháng 3 năm 2020 của Cơ quan mẫu";

describe("đối chiếu căn cứ với kho", () => {
  it("kho trống không báo gì; căn cứ còn hạn kiểm tra thì đạt", () => {
    expect(run([], LINE)).toEqual([]);
    expect(run([basis(SAVED)], LINE)).toEqual([]);
  });
  it("chưa có trong kho, chưa kiểm tra, kiểm tra đã lâu", () => {
    expect(run([basis("Căn cứ Luật số 1/2001/QH0")], LINE)).toEqual([["missing", "warning"]]);
    expect(run([basis(SAVED, { checkedOn: "" })], LINE)).toEqual([["unchecked", "warning"]]);
    expect(run([basis(SAVED, { checkedOn: "2026-01-01" })], LINE)).toEqual([["stale", "warning"]]);
  });
  it("đã đánh dấu không còn dùng: lỗi ở phần căn cứ, nhắc ở nội dung", () => {
    const dead = basis(SAVED, { replacedBy: "bị thay thế bởi văn bản khác" });
    expect(run([dead], LINE)).toEqual([["replaced", "error"]]);
    expect(run([dead], "Thực hiện Quyết định số 05/2020/QĐ-ABC, các đơn vị đã báo cáo.")).toEqual([["replaced", "warning"]]);
  });
  it("căn cứ dưới đề mục Căn cứ pháp lý của tờ trình cũng được đối chiếu; đề mục sau thì không", () => {
    const other = [basis("Căn cứ Luật số 1/2001/QH0")];
    expect(run(other, "II. Căn cứ pháp lý", "Quyết định số 7/2021/QĐ-ABC về mẫu.")).toEqual([["missing", "warning"]]);
    expect(run(other, "II. Căn cứ pháp lý", "III. Nội dung trình", "Theo Quyết định số 7/2021/QĐ-ABC về mẫu.")).toEqual([]);
  });
  it("ngày ban hành khác với kho", () => expect(run([basis(SAVED.replace("05 tháng 3", "06 tháng 3"))], LINE)).toEqual([["date", "warning"]]));
});
