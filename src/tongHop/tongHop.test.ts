import { parsePasted } from "./bangDan";
import { mergeRound, parseUnits, splitHeader, statusRows, type Round, type Submission } from "./tongHop";

const nop = (donVi: string, text: string, over: Partial<Submission> = {}): Submission => ({ donVi, ky: "tháng 11", donViTinh: "ha", ...splitHeader(parsePasted(text), 1), ...over });
const round = (over: Partial<Round>): Round => ({ id: "r", ten: "T", ky: "Tháng 11", donViTinh: "ha", donVi: ["Xã A", "Xã B", "Xã C"], nop: [], ...over });

describe("đọc bảng dán từ Excel", () => {
  it("ô có xuống dòng, dấu nháy, ô trống cuối dòng, dòng trống", () => {
    expect(parsePasted('Tên\t"Số\nhộ"\r\n"Xã ""A"""\t1.200\r\n\t\r\nXã B\r\n')).toEqual([["Tên", "Số hộ"], ['Xã "A"', "1.200"], ["Xã B", ""]]);
    // Dấu nháy thường trong chữ không nuốt mất các ô sau.
    expect(parsePasted('"Đê bao" số 1\t5\nB\t6')).toEqual([['"Đê bao" số 1', "5"], ["B", "6"]]);
    expect(parsePasted("")).toEqual([]);
  });

  it("tiêu đề hai dòng có ô gộp ngang được ghép; dòng số thứ tự cột bị bỏ", () => {
    expect(splitHeader(parsePasted("TT\tThiệt hại\t\n\tLúa\tCây ăn trái\n(1)\t(2)\t(3)\n1\t5\t6"), 2)).toEqual({ cot: ["TT", "Thiệt hại - Lúa", "Thiệt hại - Cây ăn trái"], dong: [["1", "5", "6"]] });
  });

  it("danh sách đơn vị bỏ dòng trống, dòng trùng", () => {
    expect(parseUnits("Xã A\n\n xã  a \nXã B")).toEqual(["Xã A", "Xã B"]);
  });
});

describe("tổng hợp báo cáo", () => {
  it("đơn vị chưa gửi, khác kỳ, khác đơn vị tính, khác cột để trống và được báo; dòng cộng ghi rõ số đơn vị", () => {
    const result = mergeRound(round({ donVi: ["Xã A", "Xã B", "Xã C", "Xã D", "Xã E"], nop: [nop("Xã A", "Lúa\tVườn\n1.200,5\t3"), nop("Xã B", "Lúa\tVườn\n2\t", { ky: "THÁNG 11" }), nop("Xã C", "Lúa\tVườn\n9\t9", { ky: "tháng 10", donViTinh: "" }), nop("Xã D", "Lúa\tAo\n9\t9", { donViTinh: "m2" })] }));
    expect(result.table).toEqual([["Đơn vị", "Lúa", "Vườn"], ["Xã A", "1.200,5", "3"], ["Xã B", "2", ""], ["Xã C", "", ""], ["Xã D", "", ""], ["Xã E", "", ""], ["Tổng cộng (2/5 đơn vị)", "1.202,5", "3"]]);
    expect(statusRows(result.units).slice(1).map((r) => r.slice(1))).toEqual([
      ["Xã A", "Đã ghép", ""],
      ["Xã B", "Đã ghép", ""],
      ["Xã C", "Chưa ghép được", "khác kỳ: tháng 10; chưa ghi đơn vị tính"],
      ["Xã D", "Chưa ghép được", 'khác đơn vị tính: m2; cột 2 là "Ao", mẫu chung là "Vườn"'],
      ["Xã E", "Chưa gửi", ""],
    ]);
    expect(result.notes).toContain("1 ô để trống không được tính là 0.");
  });

  it("dòng cộng của đơn vị không bị cộng lần nữa, sai thì báo; bảng có sẵn cột tên đơn vị thì không thêm cột", () => {
    const head = "TT\tĐơn vị báo cáo\tẤp\tSố hộ";
    const result = mergeRound(round({ donVi: ["Xã A", "Xã B"], nop: [nop("Xã A", `${head}\n1\tXã A\tẤp 1\t5\n2\tXã A\tẤp 2\t6\n\tTổng cộng\t\t12`), nop("Xã B", `${head}\n1\tXã B\tẤp 3\t4`)] }));
    expect(result.table).toEqual([["TT", "Đơn vị báo cáo", "Ấp", "Số hộ"], ["1", "Xã A", "Ấp 1", "5"], ["2", "Xã A", "Ấp 2", "6"], ["1", "Xã B", "Ấp 3", "4"], ["", "Tổng cộng", "", "15"]]);
    expect(result.units[0].notes).toEqual(["dòng cộng của đơn vị khác tổng các dòng ở cột 4"]);
  });

  it("số ghi không rõ (1,234 hay 1.5) thì không cộng cột đó và nêu ra", () => {
    const result = mergeRound(round({ donVi: ["Xã A", "Xã B"], nop: [nop("Xã A", "Lúa\tVườn\tAo\n1,234\t1\t1.5"), nop("Xã B", "Lúa\tVườn\tAo\n2\t2\t2")] }));
    expect(result.table[result.table.length - 1]).toEqual(["Tổng cộng", "", "3", ""]);
    expect(result.notes[0]).toBe('Không cộng cột "Lúa", "Ao" vì có ô không đọc chắc được là số.');
    expect(result.units[0].notes).toEqual(['số "1,234" ở cột "Lúa" chưa rõ cách ghi', 'số "1.5" ở cột "Ao" chưa rõ cách ghi']);
  });

  it("cùng danh sách chỉ tiêu thì cộng theo chỉ tiêu; chỉ tiêu khác đơn vị tính không cộng", () => {
    const head = "TT\tChỉ tiêu\tĐVT\tKết quả";
    const result = mergeRound(round({ donViTinh: "", donVi: ["Xã A", "Xã B"], nop: [nop("Xã A", `${head}\n1\tSố hộ\thộ\t5\n2\tDiện tích\tha\t1,5`, { donViTinh: "" }), nop("Xã B", `${head}\n1\tSố hộ\thộ\t7\n2\tDiện tích\tm2\t900`, { donViTinh: "" })] }));
    expect(result.byItem).toEqual([["TT", "Chỉ tiêu", "ĐVT", "Kết quả"], ["1", "Số hộ", "hộ", "12"], ["2", "Diện tích", "", ""]]);
    expect(result.table).toHaveLength(5);
    expect(result.notes[0]).toContain('"Diện tích"');
  });

  it("số thứ tự nhiều cấp, tỷ lệ phần trăm thì không cộng; mỗi đơn vị một dòng thì đánh lại số thứ tự", () => {
    const levels = mergeRound(round({ donVi: ["Xã A", "Xã B"], nop: [nop("Xã A", "TT\tNội dung\tSố\nI\tLúa\t5\n1\tLúa mùa\t5"), nop("Xã B", "TT\tNội dung\tSố\nI\tVườn\t5\n1\tXoài\t5")] }));
    expect(levels.table).toHaveLength(5);
    expect(levels.notes[0]).toContain("nhiều cấp");
    const rate = mergeRound(round({ donVi: ["Xã A", "Xã B"], nop: [nop("Xã A", "TT\tSố hộ\tTỷ lệ (%)\n1\t5\t50"), nop("Xã B", "TT\tSố hộ\tTỷ lệ (%)\n1\t6\t60")] }));
    expect(rate.table.slice(1)).toEqual([["Xã A", "1", "5", "50"], ["Xã B", "2", "6", "60"], ["Tổng cộng", "", "11", ""]]);
  });

  it("chưa đơn vị nào gửi thì chưa có bảng", () => {
    expect(mergeRound(round({}))).toMatchObject({ table: [], byItem: [], units: [{ status: "chuaGui" }, { status: "chuaGui" }, { status: "chuaGui" }] });
  });
});
