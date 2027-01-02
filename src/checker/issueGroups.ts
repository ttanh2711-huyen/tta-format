import type { Fix, Issue } from "./types";

/**
 * Gom lỗi kiểm tra để hiển thị gọn: lỗi cùng quy tắc (cùng `ruleId`) thành một nhóm, nhóm xếp theo khu vực của văn bản
 * (trang, phông, đoạn văn, khối đầu, căn cứ, khối cuối, viết hoa, thành phần khác). Mỗi nhóm có tên ngắn, số chỗ, mức
 * nặng nhất và các cách sửa để sửa cả nhóm một lần.
 */

export interface IssueGroup {
  ruleId: string;
  title: string;
  severity: Issue["severity"];
  issues: Issue[];
  fixes: Fix[];
}

export interface IssueCategory {
  id: string;
  label: string;
  groups: IssueGroup[];
  /** Tổng số chỗ của mọi nhóm trong khu vực. */
  count: number;
}

const CATEGORIES: ReadonlyArray<{ id: string; label: string; prefixes: readonly string[] }> = [
  { id: "missing", label: "Thiếu thành phần thể thức", prefixes: ["missing"] },
  { id: "page", label: "Trang", prefixes: ["page"] },
  { id: "font", label: "Phông và cỡ chữ", prefixes: ["font"] },
  { id: "paragraph", label: "Đoạn văn và bố cục", prefixes: ["paragraph", "list", "structure"] },
  { id: "header", label: "Khối đầu văn bản", prefixes: ["header", "title", "urgency"] },
  { id: "basis", label: "Căn cứ", prefixes: ["basis"] },
  { id: "footer", label: "Khối cuối văn bản", prefixes: ["footer"] },
  { id: "cite", label: "Viện dẫn văn bản", prefixes: ["cite"] },
  { id: "text", label: "Trình bày chữ", prefixes: ["text", "punct", "body"] },
  { id: "spell", label: "Chính tả, gõ nhầm", prefixes: ["spell"] },
  { id: "number", label: "Số liệu", prefixes: ["number"] },
  { id: "table", label: "Bảng", prefixes: ["table"] },
  { id: "appendix", label: "Phụ lục", prefixes: ["appendix"] },
  { id: "cap", label: "Viết hoa", prefixes: ["cap"] },
  { id: "extras", label: "Thành phần khác", prefixes: ["extras"] },
];
const OTHER = { id: "other", label: "Khác" };

const TITLES: Readonly<Record<string, string>> = {
  "missing.header": "Không thấy khối đầu văn bản",
  "missing.title": "Thiếu quốc hiệu hoặc tiêu đề",
  "missing.tieuNgu": "Thiếu tiêu ngữ",
  "missing.so": "Thiếu số và ký hiệu",
  "missing.date": "Thiếu địa danh, ngày tháng",
  "missing.tenLoai": "Thiếu tên loại hoặc trích yếu V/v",
  "missing.trichYeu": "Thiếu trích yếu nội dung",
  "missing.kinhGui": "Thiếu Kính gửi",
  "missing.noiNhan": "Thiếu Nơi nhận",
  "missing.nguoiKy": "Thiếu chức vụ, họ tên người ký",
  "missing.hoTen": "Thiếu họ tên người ký",
  "page.number.missing": "Chưa có số trang",
  "page.number.position": "Số trang đặt ở lề dưới",
  "page.number.double": "Số trang có ở cả hai lề",
  "page.number.format": "Căn giữa và cỡ chữ của số trang",
  "page.number.first": "Số trang hiện ở trang thứ nhất",
  "font.legacy": "Phông cũ (.VnTime, VNI) chưa chuyển mã",
  "header.kinhGui.toTrinh": "Tờ trình của Đảng ghi Kính trình",
  "spell.duplicate": "Từ bị lặp",
  "spell.punctSpace": "Dính chữ sau dấu câu",
  "spell.brackets": "Dấu ngoặc thiếu một vế",
  "spell.syllable": "Viết trái quy tắc chính tả",
  "spell.tone": "Thiếu hoặc sai dấu sắc, nặng",
  "spell.province": "Tên tỉnh đã sáp nhập",
  "spell.place": "Tên phường, xã cần kiểm tra dấu",
  "text.placeholder": "Chỗ chưa điền, chưa xử lý",
  "text.spaces": "Dấu cách thừa",
  "text.date": "Ngày tháng không có trong lịch",
  "list.number.order": "Số thứ tự không liên tục",
  "text.tone": "Lẫn hai kiểu đặt dấu thanh",
  "text.appendix": "Nhắc phụ lục nhưng không thấy phụ lục",
  "text.abbreviation": "Chữ viết tắt lần đầu chưa giải thích",
  "text.oldName": "Tên cơ quan, địa danh cũ",
  "number.total": "Dòng tổng khác tổng các dòng",
  "number.unit": "Bảng thiếu đơn vị tính",
  "number.cutoff": "Bảng thiếu mốc thời gian chốt số",
  "number.prose": "Lời văn khác số trong bảng",
  "table.tasks.column": "Bảng phân công thiếu cột",
  "table.tasks.blank": "Nhiệm vụ chưa ghi đủ phân công",
  "basis.library.replaced": "Căn cứ bạn đã đánh dấu không còn dùng",
  "basis.library.missing": "Căn cứ chưa có trong kho",
  "basis.library.unchecked": "Căn cứ chưa kiểm tra hiệu lực",
  "basis.library.stale": "Căn cứ kiểm tra hiệu lực đã lâu",
  "basis.library.date": "Ngày ban hành của căn cứ khác với kho",
  "page.paper": "Khổ giấy",
  "page.orientation": "Hướng giấy",
  "page.margin.top": "Lề trên",
  "page.margin.bottom": "Lề dưới",
  "page.margin.left": "Lề trái",
  "page.margin.right": "Lề phải",
  "page.headerDistance": "Khoảng cách số trang tới mép trên",
  "font.name": "Phông chữ",
  "font.size": "Cỡ chữ",
  "font.color": "Chữ không phải màu đen",
  "page.number.appendix": "Số trang riêng cho từng phụ lục",
  "table.repeatHeader": "Bảng dài chưa lặp hàng tiêu đề",
  "appendix.mention": "Nội dung chưa nhắc tới phụ lục",
  "appendix.number": "Số thứ tự phụ lục",
  "appendix.order": "Thứ tự phụ lục",
  "appendix.label.line": "Nhãn phụ lục đứng riêng một dòng",
  "appendix.label.center": "Nhãn phụ lục canh giữa",
  "appendix.label.case": "Từ \"Phụ lục\" in thường",
  "appendix.label.format": "Nhãn phụ lục: đậm, đứng, cỡ chữ",
  "appendix.title": "Phụ lục thiếu tiêu đề",
  "appendix.title.center": "Tên phụ lục canh giữa",
  "appendix.title.upper": "Tên phụ lục in hoa",
  "appendix.title.format": "Tên phụ lục: đậm, đứng, cỡ chữ",
  "appendix.note": "Thiếu dòng chỉ dẫn kèm theo văn bản",
  "appendix.note.center": "Dòng chỉ dẫn phụ lục canh giữa",
  "appendix.note.format": "Dòng chỉ dẫn phụ lục: nghiêng, cỡ chữ",
  "paragraph.align": "Căn đều hai bên",
  "paragraph.firstLineIndent": "Thụt dòng đầu",
  "paragraph.spacing": "Giãn đoạn",
  "paragraph.lineSpacing": "Giãn dòng",
  "paragraph.endsWithPeriod": "Dấu chấm cuối nội dung",
  "list.diem.order": "Thứ tự điểm a), b), c)",
  "structure.dieu.bold": "Điều in đậm",
  "structure.dieu.sequence": "Số thứ tự Điều",
  "structure.dieu.dot": "Dấu chấm sau số Điều",
  "structure.heading.number": "Kiểu số của Phần, Chương, Mục, Điều",
  "structure.heading.order": "Thứ tự Phần, Chương, Mục",
  "structure.heading.case": "Từ \"Phần\", \"Chương\", \"Mục\", \"Điều\" in thường",
  "structure.heading.line": "Phần, Chương, Mục đứng riêng một dòng",
  "structure.heading.center": "Phần, Chương, Mục canh giữa",
  "structure.heading.format": "Phần, Chương, Mục: đậm, đứng, cỡ chữ",
  "structure.heading.title": "Phần, Chương, Mục thiếu tiêu đề",
  "structure.title.center": "Tên Phần, Chương, Mục canh giữa",
  "structure.title.upper": "Tên Phần, Chương, Mục in hoa",
  "structure.title.format": "Tên Phần, Chương, Mục: đậm, đứng, cỡ chữ",
  "structure.khoan.title": "Khoản có tiêu đề in đậm",
  "structure.title.mark": "Tiêu đề có dấu ở cuối dòng",
  "structure.title.line": "Tiêu đề chưa đứng riêng một dòng",
  "header.quocHieu.format": "Quốc hiệu: phông, chữ đứng",
  "header.quocHieu.center": "Quốc hiệu canh giữa",
  "header.tieuNgu.format": "Tiêu ngữ: phông, chữ đứng",
  "header.tieuNgu.center": "Tiêu ngữ canh giữa",
  "header.tieuDe.format": "Tiêu đề Đảng: phông, chữ đứng",
  "header.tieuDe.center": "Tiêu đề Đảng canh giữa",
  "header.coQuanChuQuan.format": "Cơ quan cấp trên: không đậm, đứng, cỡ chữ",
  "header.coQuanChuQuan.upper": "Cơ quan cấp trên in hoa",
  "header.coQuanChuQuan.bold": "Cơ quan cấp trên đang in đậm",
  "header.coQuanBanHanh.format": "Cơ quan ban hành: kiểu chữ, cỡ chữ, phông",
  "header.coQuanBanHanh.upper": "Cơ quan ban hành in hoa",
  "header.coQuan.center": "Tên cơ quan canh giữa",
  "header.so.look": "Số, ký hiệu: kiểu chữ, cỡ chữ, phông",
  "header.so.center": "Số, ký hiệu canh giữa",
  "header.so.upper": "Ký hiệu in hoa",
  "header.so.type": "Ký hiệu không khớp tên loại",
  "header.date.look": "Địa danh, ngày tháng: kiểu chữ, cỡ chữ, phông",
  "header.date.center": "Địa danh, ngày tháng canh giữa",
  "header.vv.format": "Trích yếu công văn: kiểu chữ, cỡ chữ, phông",
  "header.vv.center": "Trích yếu công văn canh giữa",
  "header.vv.prefix": "Chữ đầu trích yếu công văn (V/v, về việc)",
  "header.kinhGui.format": "Kính gửi: kiểu chữ, cỡ chữ, phông",
  "header.kinhGui.colon": "Dấu hai chấm sau Kính gửi",
  "title.tenLoai.format": "Tên loại: kiểu chữ, cỡ chữ, phông",
  "title.tenLoai.center": "Tên loại canh giữa",
  "title.tenLoai.upper": "Tên loại in hoa",
  "title.trichYeu.format": "Trích yếu: kiểu chữ, cỡ chữ, phông",
  "title.trichYeu.center": "Trích yếu canh giữa",
  "title.trichYeu.lower": "Trích yếu đang gõ in hoa",
  "title.trichYeu.mark": "Trích yếu có dấu ở cuối dòng",
  "footer.noiNhan.look": "Danh sách nơi nhận: kiểu chữ, phông",
  "footer.noiNhan.font": "Chữ \"Nơi nhận\": phông",
  "footer.noiNhan.nhuTren": "Nơi nhận thiếu Như trên",
  "footer.noiNhan.luu": "Nơi lưu văn bản",
  "footer.noiNhan.indent": "Nơi nhận sát lề trái",
  "footer.chucVu.look": "Quyền hạn, chức vụ: chữ đứng, phông",
  "footer.chucVu.missing": "Thiếu chức vụ của người ký thay",
  "footer.hoTen.look": "Họ tên: chữ đứng, cỡ chữ, phông",
  "footer.kyTen.center": "Chức vụ, họ tên canh giữa",
  "structure.muc.format": "Mục I, II, III in đậm, chữ đứng",
  "structure.muc.upper": "Mục I, II, III in hoa",
  "list.diem.paren": "Điểm ghi a) thay vì a.",
  "body.italic": "Nội dung in nghiêng cả đoạn",
  "body.bold": "Câu văn in đậm cả đoạn",
  "table.font": "Phông chữ trong bảng",
  "header.line.tieuNgu": "Đường kẻ dưới tiêu ngữ",
  "header.line.coQuan": "Đường kẻ dưới tên cơ quan ban hành",
  "header.line.trichYeu": "Đường kẻ dưới trích yếu",
  "header.line.tieuDe": "Đường kẻ dưới tiêu đề Đảng",
  "cap.sentenceStart": "Viết hoa đầu câu",
  "cap.afterPeriod": "Viết hoa sau dấu chấm",
  "cap.properName": "Viết hoa tên riêng",
  "cap.documentName": "Viết hoa tên văn bản khi viện dẫn",
  "cap.reference": "Viết hoa Phần, Chương, Mục, Điều khi viện dẫn",
  "cap.referenceLower": "Viết thường khoản, điểm khi viện dẫn",
  "text.sohieu.nobreak": "Số hiệu bị ngắt dòng ở dấu gạch nối",
  "footer.keepWithBody": "Chữ ký rơi một mình sang trang sau",
  "header.kinhGui.dash": "Gạch đầu dòng các nơi nhận của Kính gửi",
  "header.kinhGui.punctuation": "Dấu cuối các nơi nhận của Kính gửi",
  "punct.list.person": "Dấu phẩy, chấm phẩy trong danh sách người",
  "body.endMark": "Kết thúc nội dung bằng ./.",
  "table.width": "Bảng rộng hơn vùng chữ",
  "cap.holiday": "Viết hoa tên ngày lễ",
  "cap.holidayDate": "Ghi ngày, tháng của ngày lễ",
  "cite.first.short": "Viện dẫn lần đầu chưa ghi đầy đủ",
  "cite.symbol": "Viện dẫn thiếu ký hiệu văn bản",
  "cite.repeat.full": "Viện dẫn lại văn bản vẫn ghi đầy đủ",
  "basis.order.proposal": "Dòng \"Theo đề nghị\" phải nằm cuối khối căn cứ",
  "basis.order.rank": "Thứ tự căn cứ theo hiệu lực văn bản",
  "basis.dash": "Gạch đầu dòng của căn cứ",
  "basis.upright": "Căn cứ: chữ đứng",
  "basis.punctuation": "Dấu cuối mỗi căn cứ",
  "basis.verdict.bold": "Dòng chốt QUYẾT ĐỊNH, QUYẾT NGHỊ in đậm",
  "basis.verdict.colon": "Dấu hai chấm sau QUYẾT ĐỊNH, QUYẾT NGHỊ",
  "basis.law.symbol": "Căn cứ Luật, Pháp lệnh không ghi số hiệu",
  "basis.proposal.wording": "Dòng \"Theo đề nghị\" của quyết định",
  "basis.authority.missing": "Thiếu dòng thẩm quyền ban hành",
  "basis.authority.bold": "Thẩm quyền ban hành in đậm",
  "footer.noiNhan.nhuDieu": "Nơi nhận ghi Như Điều",
  "header.mixed": "Lẫn khối đầu của hai chuẩn",
  "header.otherStandard": "Khối đầu theo chuẩn khác",
  "header.tieuNguChinhQuyen": "Tiêu ngữ không thuộc chuẩn",
  "header.coQuanBanHanh.missing": "Thiếu tên cơ quan ban hành",
  "header.star": "Dấu sao dưới tên cơ quan",
  "header.coQuanCapTren": "Dòng cơ quan cấp trên",
  "header.so.agency": "Ký hiệu đảng uỷ, chi bộ",
  "header.place": "Địa danh kèm cấp hành chính",
  "urgency.position": "Vị trí dấu mức độ khẩn",
  "extras.draft.position": "Vị trí chỉ dẫn dự thảo",
  "extras.circulation.position": "Vị trí chỉ dẫn phạm vi lưu hành",
  "extras.circulation.format": "Chỉ dẫn phạm vi lưu hành",
  "header.so.format": "Số và ký hiệu",
  "header.date.format": "Cách ghi địa danh, ngày tháng",
  "header.date.invalid": "Ngày tháng không tồn tại",
  "header.date.year": "Năm ghi đủ 4 chữ số",
  "title.dashes.missing": "Thiếu gạch nối dưới trích yếu",
  "title.dashes.count": "Số gạch nối dưới trích yếu",
  "footer.noiNhan.dash": "Gạch đầu dòng nơi nhận",
  "footer.noiNhan.punctuation": "Dấu câu cuối mục nơi nhận",
  "footer.noiNhan.format": "Chữ \"Nơi nhận\"",
  "footer.quyenHan.thayMat": "Thay mặt tập thể, ký thay",
  "footer.chucVu.agency": "Chức vụ kèm tên cấp uỷ, cơ quan",
  "footer.quyenHan.format": "Quyền hạn ký",
  "footer.hoTen.hocHam": "Học hàm, học vị trong họ tên",
  "footer.hoTen.case": "Họ tên in thường",
};

/** Tên thành phần (đoạn giữa của mã quy tắc) và thuộc tính (đoạn cuối) để dựng tên nhóm cho mã chưa có trong bảng. */
const SUBJECTS: Readonly<Record<string, string>> = {
  coQuanBanHanh: "Tên cơ quan ban hành",
  date: "Địa danh, ngày tháng",
  kinhGui: "Kính gửi",
  theLoai: "Thể loại",
  trichYeu: "Trích yếu",
  chucVu: "Chức vụ người ký",
  hoTen: "Họ tên người ký",
  noiNhan: "Danh sách nơi nhận",
  draft: "Chữ \"Dự thảo\"",
  noPublic: "Phạm vi lưu hành",
  verdict: "Chữ quyết nghị",
  urgency: "Dấu mức độ khẩn",
  basis: "Căn cứ",
};
const ATTRIBUTES: Readonly<Record<string, string>> = {
  size: "cỡ chữ",
  bold: "in đậm",
  italic: "in nghiêng",
  upper: "in hoa",
  text: "viết đúng",
  punctuation: "dấu câu",
};

const SEVERITY_RANK: Record<Issue["severity"], number> = { error: 0, warning: 1 };

export function groupTitle(ruleId: string, issues: readonly Issue[]): string {
  const known = TITLES[ruleId];
  if (known) return known;
  const parts = ruleId.split(".");
  const attribute = ATTRIBUTES[parts[parts.length - 1]];
  const subject = SUBJECTS[parts.length > 2 ? parts[parts.length - 2] : parts[0]];
  if (subject && attribute) return `${subject}: ${attribute}`;
  return issues[0]?.message ?? ruleId;
}

function categoryOf(ruleId: string): { id: string; label: string } {
  const head = ruleId.split(".")[0];
  return CATEGORIES.find((category) => category.prefixes.includes(head)) ?? OTHER;
}

/** Gom và xếp lỗi theo khu vực, rồi theo mức nặng (lỗi trước cảnh báo), rồi theo thứ tự xuất hiện. */
export function groupIssues(issues: readonly Issue[]): IssueCategory[] {
  const groups = new Map<string, IssueGroup>();
  for (const issue of issues) {
    let group = groups.get(issue.ruleId);
    if (!group) {
      group = { ruleId: issue.ruleId, title: "", severity: issue.severity, issues: [], fixes: [] };
      groups.set(issue.ruleId, group);
    }
    group.issues.push(issue);
    if (issue.fix) group.fixes.push(issue.fix);
    if (SEVERITY_RANK[issue.severity] < SEVERITY_RANK[group.severity]) group.severity = issue.severity;
  }
  const order = [...CATEGORIES.map((category) => category.id), OTHER.id];
  const categories = new Map<string, IssueCategory>();
  for (const group of groups.values()) {
    group.title = groupTitle(group.ruleId, group.issues);
    const { id, label } = categoryOf(group.ruleId);
    const category = categories.get(id) ?? { id, label, groups: [], count: 0 };
    category.groups.push(group);
    category.count += group.issues.length;
    categories.set(id, category);
  }
  for (const category of categories.values()) category.groups.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  return [...categories.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}
