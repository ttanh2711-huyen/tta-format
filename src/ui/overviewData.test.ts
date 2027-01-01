import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Compliance, RowStatus } from "../checker/compliance";
import type { Issue } from "../checker/types";
import type { Dossier, SubmitStep } from "../settings/hoSoTrinh";
import { categoryBars, curvePath, dossierColumns, gaugeStats, plainText, searchFeatures, weeklyCounts, type Feature } from "./overviewData";

const compliance = (...statuses: RowStatus[]): Compliance => ({ rows: statuses.map((status) => ({ label: status, reference: "", status, note: "" })), outside: 0 });
const issue = (ruleId: string, severity: Issue["severity"] = "error"): Issue => ({ ruleId, severity, message: ruleId, reference: "", location: { kind: "page", section: 1 } });
const step = (cap: string, ketQua: SubmitStep["ketQua"]): SubmitStep => ({ cap, ngayTrinh: "2026-12-01", ngayTra: ketQua === "" ? "" : "2026-12-02", ketQua, lyDo: "" });
const dossier = (xong: boolean, ...buoc: SubmitStep[]): Dossier => ({ id: "x", ten: "Mẫu", soKyHieu: "", han: "", xong, buoc, yKien: [] });

describe("vòng đo thể thức", () => {
  it("chỉ tính mục đã xét được; mục chưa kiểm được và không có nằm ngoài tổng", () => {
    expect(gaugeStats(compliance("dat", "dat", "sai", "thieu", "xem", "chuaKiem", "chuaKiem", "khongCo"))).toEqual({ passed: 2, total: 5, pending: "1 thiếu, 1 sai, 1 cần xem", unchecked: 2 });
  });

  it("không còn mục chưa đạt; văn bản trống thì tổng bằng 0", () => {
    expect(gaugeStats(compliance("dat", "khongCo")).pending).toBe("");
    expect(gaugeStats(compliance("chuaKiem")).total).toBe(0);
  });
});

describe("chỗ cần sửa theo khu vực", () => {
  const issues = [issue("font.size"), issue("font.size"), issue("header.date.italic"), issue("paragraph.spacing", "warning")];

  it("mặc định chỉ đếm lỗi, nhiều nhất trước", () => {
    expect(categoryBars(issues, false)).toEqual([{ label: "Phông và cỡ chữ", count: 2 }, { label: "Khối đầu văn bản", count: 1 }]);
    expect(categoryBars(issues, true).map((bar) => bar.label)).toContain("Đoạn văn và bố cục");
  });

  it("quá số dòng thì gộp phần còn lại, không mất chỗ nào", () => {
    const many = ["font.a", "page.a", "header.a", "basis.a", "footer.a", "cite.a", "text.a"].map((id) => issue(id));
    const bars = categoryBars(many, false, 5);
    expect(bars).toHaveLength(5);
    expect(bars[4]).toEqual({ label: "Khu vực khác", count: 3 });
    expect(bars.reduce((sum, bar) => sum + bar.count, 0)).toBe(many.length);
  });
});

describe("hồ sơ đang trình", () => {
  it("đếm theo cấp đang chờ và số bị trả lại; hồ sơ đã xong không tính", () => {
    const result = dossierColumns([
      dossier(false, step("Lãnh đạo phòng", "")),
      dossier(false, step("Lãnh đạo phòng", "dat"), step("Lãnh đạo Chi cục", "")),
      dossier(false, step("Sở", "tra")),
      dossier(false, step("Lãnh đạo phòng", "dat")),
      dossier(false),
      dossier(true, step("Sở", "")),
    ]);
    expect(result.columns.map((column) => column.count)).toEqual([1, 1, 0, 1]);
    expect(result.others).toBe(2);
    expect(result.open).toBe(5);
  });
});

describe("văn bản đến theo tuần", () => {
  it("tám tuần, thứ Hai đến Chủ nhật, tuần này ở cuối; bỏ ngày ngoài khoảng và ngày sai dạng", () => {
    // 01/01/2027 là thứ Sáu: tuần này bắt đầu từ thứ Hai 28/12/2026.
    const weeks = weeklyCounts(["2026-12-28", "2027-01-01", "2027-01-03", "2026-12-27", "2026-01-01", ""], "2027-01-01");
    expect(weeks).toHaveLength(8);
    expect(weeks[7]).toEqual({ start: "2026-12-28", count: 3 });
    expect(weeks[6]).toEqual({ start: "2026-12-21", count: 1 });
    expect(weeks[0].start).toBe("2026-11-09");
    expect(weeks.reduce((sum, week) => sum + week.count, 0)).toBe(4);
  });

  it("đường biểu đồ đi qua từng điểm", () => {
    expect(curvePath([[0, 10], [10, 0]])).toBe("M0,10 C5,10 5,0 10,0");
  });
});

describe("tìm chức năng", () => {
  const feature = (label: string, hint = ""): Feature => ({ label, where: "", hint, run: () => undefined });
  const features = [feature("Khối đầu"), feature("Sửa khối đầu cũ"), feature("Khối cuối", "Nơi nhận, người ký"), feature("Đánh số trang")];

  it("gõ không dấu, không hoa vẫn thấy; đủ mọi từ mới tính", () => {
    expect(plainText("Đánh số")).toBe("danh so");
    expect(searchFeatures(features, "DAU khoi").map((f) => f.label)).toEqual(["Khối đầu", "Sửa khối đầu cũ"]);
    expect(searchFeatures(features, "khoi trang")).toEqual([]);
    expect(searchFeatures(features, "   ")).toEqual([]);
  });

  it("khớp ở tên xếp trước khớp ở mô tả", () => {
    expect(searchFeatures([feature("Khối cuối", "Nơi nhận"), feature("Nơi lưu")], "noi").map((f) => f.label)).toEqual(["Nơi lưu", "Khối cuối"]);
  });
});

describe("phông đóng kèm", () => {
  const root = join(__dirname, "..", "..");
  const css = readFileSync(join(root, "src", "taskpane", "taskpane.css"), "utf8");
  const fonts = [...css.matchAll(/url\("(assets\/fonts\/[^"]+)"\)/g)].map((match) => match[1]);

  it("mọi tệp phông CSS gọi đều có trong assets, kèm giấy phép", () => {
    expect(fonts).toHaveLength(6);
    for (const font of [...fonts, "assets/fonts/LICENSE"]) expect(existsSync(join(root, font))).toBe(true);
  });
});
