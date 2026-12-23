import { buildOutlineXml, buildTableXml, findOutline, taskTable, TASK_HEADERS } from "../templates/khungNoiDung";
import { parseStyleTable } from "../ooxml/styleResolver";
import { extractDocModel } from "../rules/docModel";
import { buildCheckDocument } from "./documentModel";
import { checkPlaceholders } from "./placeholderRules";
import { checkTaskTables, readTaskTables } from "./taskRules";
import type { CheckDocument } from "./types";

const read = (body: string): CheckDocument => buildCheckDocument(extractDocModel({ documentXml: `<w:document><w:body>${body}</w:body></w:document>` }), parseStyleTable(""), []);
const table = (rows: string[][], spans: Record<string, number> = {}): CheckDocument =>
  read(`<w:tbl><w:tblPr></w:tblPr>${rows.map((row) => `<w:tr>${row.map((text) => `<w:tc><w:tcPr>${spans[text] ? `<w:gridSpan w:val="${spans[text]}"/>` : ""}</w:tcPr><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`);
const head = [...TASK_HEADERS];

describe("bảng phân công nhiệm vụ", () => {
  it("đủ ô thì không báo, thiếu ô nào nêu đúng ô đó", () => {
    expect(checkTaskTables(table([head, ["1", "Việc A", "Phòng X", "Không", "30/6", "Báo cáo"]]))).toEqual([]);
    const [issue] = checkTaskTables(table([head, ["1", "Việc A", "Phòng X", "", "", "Báo cáo"]]));
    expect(issue).toMatchObject({ ruleId: "table.tasks.blank", severity: "warning" });
    expect(issue.message).toContain('"Việc A" chưa ghi phối hợp, thời hạn');
  });
  it("thiếu cột", () => expect(checkTaskTables(table([["TT", "Nội dung công việc", "Đơn vị chủ trì", "Thời gian hoàn thành"], ["1", "A", "X", "6/2026"]])).map((i) => i.message)).toEqual(["Bảng phân công nhiệm vụ thiếu cột phối hợp, sản phẩm."]));
  it("dòng tên nhóm nhiệm vụ không phải nhiệm vụ", () => {
    expect(checkTaskTables(table([head, ["I", "Công tác chuẩn bị", "", "", "", ""], ["1", "A", "X", "Y", "6", "Z"]]))).toEqual([]);
    expect(checkTaskTables(table([head, ["1", "Nhóm việc gộp"], ["1", "A", "X", "Y", "6", "Z"]], { "Nhóm việc gộp": 5 }))).toEqual([]);
  });
  it("bảng khác không bị nhận nhầm", () => expect(checkTaskTables(table([["TT", "Nội dung", "Số tiền"], ["1", "A", ""]]))).toEqual([]));

  it("bảng add-in chèn: chỗ chưa điền được báo là chỗ chưa xử lý, không báo trùng", () => {
    const doc = read(buildTableXml(taskTable(2), "ND30_"));
    expect(checkTaskTables(doc)).toEqual([]);
    expect(checkPlaceholders(doc)).toHaveLength(10);
  });
});

describe("khung nội dung", () => {
  it.each(["to-trinh", "bao-cao", "ke-hoach"])("%s: chuẩn Chính quyền kết thúc bằng ./. còn chuẩn Đảng thì không", (id) => {
    const outline = findOutline(id)!;
    expect(buildOutlineXml(outline, { stylePrefix: "ND30_" })).toContain("./.");
    expect(buildOutlineXml(outline, { stylePrefix: "HD05_", exactPt: 18 })).not.toContain("./.");
    expect(buildOutlineXml(outline, { stylePrefix: "HD05_", exactPt: 18 })).toContain('w:line="360" w:lineRule="exact"');
  });
  it("chỉ một chỗ đánh dấu con trỏ, có chỗ điền trong mọi mục", () => {
    const xml = buildOutlineXml(findOutline("ke-hoach")!, { stylePrefix: "ND30_", marker: true });
    expect(xml.split("§NOI-DUNG§")).toHaveLength(2);
  });
  it("số dòng bảng nằm trong khoảng cho phép", () => expect([taskTable(0).rows, taskTable(NaN).rows, taskTable(999).rows]).toEqual([1, 1, 50]));
});

describe("đọc nhiệm vụ từ bảng phân công", () => {
  it("bỏ dòng tên nhóm và hàng chưa điền, thiếu cột thì để trống", () => {
    expect(readTaskTables(table([head, ["I", "Công tác chuẩn bị", "", "", "", ""], ["1", "Việc A", "Phòng X", "[…]", "05/01/2027", "Báo cáo"], ["2", "[…]", "[…]", "[…]", "[…]", "[…]"], ["3", "Việc B", "", "", "", ""]]))).toEqual([
      { noiDung: "Việc A", chuTri: "Phòng X", phoiHop: "", thoiHan: "05/01/2027", sanPham: "Báo cáo" },
      { noiDung: "Việc B", chuTri: "", phoiHop: "", thoiHan: "", sanPham: "" },
    ]);
    expect(readTaskTables(table([["TT", "Nội dung công việc", "Đơn vị chủ trì"], ["1", "A", "X"]]))).toEqual([{ noiDung: "A", chuTri: "X", phoiHop: "", thoiHan: "", sanPham: "" }]);
    expect(readTaskTables(table([["TT", "Nội dung", "Số tiền"], ["1", "A", "5"]]))).toEqual([]);
  });
  it("ô chủ trì gộp dọc lấy chữ của hàng trên", () => {
    const cell = (text: string, props = ""): string => `<w:tc><w:tcPr>${props}</w:tcPr><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:tc>`;
    const row = (...cells: string[]): string => `<w:tr>${cells.join("")}</w:tr>`;
    const xml = `<w:tbl><w:tblPr></w:tblPr>${row(cell("Nhiệm vụ"), cell("Chủ trì"))}${row(cell("Việc A"), cell("Phòng X", '<w:vMerge w:val="restart"/>'))}${row(cell("Việc B"), cell("", "<w:vMerge/>"))}</w:tbl>`;
    expect(readTaskTables(read(xml)).map((t) => t.chuTri)).toEqual(["Phòng X", "Phòng X"]);
  });
});
