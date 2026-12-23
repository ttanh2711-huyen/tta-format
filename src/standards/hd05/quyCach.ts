/**
 * Quy cách ghi của văn bản Đảng mà cả bộ kiểm tra lẫn biểu mẫu Khối đầu, Khối cuối cùng dùng (Hướng dẫn 05-HD/VPTW, Phần II,
 * Mục I): dòng cơ quan cấp trên (2.1.2, 2.1.3), ký hiệu đảng uỷ và chi bộ (3.1.2.b), địa danh (4.1.1), quyền hạn ký (7.1.1,
 * 7.1.2). Hàm thuần tuý: nhận chữ, trả về lời nhắc và cách ghi đúng (nếu suy ra được chắc chắn).
 */

export interface Advice {
  message: string;
  /** Chữ thay cho phần được nhắc; bỏ trống khi add-in không suy ra được. */
  expected?: string;
}

export const REF_UPPER_LINE = "HD 05, Phần II, Mục I.2.1.2 và I.2.1.3";
export const REF_AGENCY_CODE = "HD 05, Phần II, Mục I.3.1.2.b";
export const REF_PLACE = "HD 05, Phần II, Mục I.4.1.1";
export const REF_AUTHORITY = "HD 05, Phần II, Mục I.7.1.1";
export const REF_POSITION = "HD 05, Phần II, Mục I.7.1.2";

const clean = (text: string): string => text.normalize("NFC").replace(/\s+/g, " ").trim();
/** Hai cách đặt dấu: bản gốc viết "UỶ", nhiều máy gõ "ỦY". */
const UY = "(?:UỶ|ỦY)";
const at = (pattern: string): RegExp => new RegExp(`^${pattern}(?=\\s|$)`, "u");

/* ------------------------------------------------------- Dòng cơ quan cấp trên */

const COMMITTEE_ABOVE = at(`(?:ĐẢNG|TỈNH|THÀNH)\\s+${UY}`);
const PARTY_ORG_ABOVE = at("ĐẢNG\\s+BỘ");
/** Cấp uỷ, chi bộ: dòng trên ghi tên ĐẢNG BỘ cấp trên trực tiếp. */
const COMMITTEE = at(`(?:ĐẢNG\\s+${UY}|CHI\\s+BỘ|CHI\\s+${UY})`);
/** Cơ quan do cấp uỷ lập: dòng trên ghi tên CẤP UỶ. "Ban chấp hành", "Ban thường vụ" là cấp uỷ nên không thuộc nhóm này. */
const COMMITTEE_BODY = at(`(?:BAN(?!\\s+(?:CHẤP\\s+HÀNH|THƯỜNG\\s+VỤ))|VĂN\\s+PHÒNG|${UY}\\s+BAN\\s+KIỂM\\s+TRA|CƠ\\s+QUAN\\s+${UY}\\s+BAN\\s+KIỂM\\s+TRA|TIỂU\\s+BAN|HỘI\\s+ĐỒNG|TRƯỜNG\\s+CHÍNH\\s+TRỊ|TRUNG\\s+TÂM\\s+CHÍNH\\s+TRỊ)`);
const PROVINCE_COMMITTEE = at(`(?:TỈNH|THÀNH)\\s+${UY}`);
/** Phải có dòng đảng bộ cấp trên trực tiếp; đảng uỷ khác có thể là đảng uỷ trực thuộc Trung ương (chỉ ghi tên mình). */
const NEEDS_UPPER = at(`(?:CHI\\s+BỘ|ĐẢNG\\s+${UY}\\s+(?:XÃ|PHƯỜNG|ĐẶC\\s+KHU|BỘ\\s+PHẬN|CƠ\\s+SỞ))`);
const COMMITTEE_IN_FULL = at("BAN\\s+(?:CHẤP\\s+HÀNH|THƯỜNG\\s+VỤ)\\s+(?:ĐẢNG|TỈNH|THÀNH|CHI)");

/** "ĐẢNG UỶ SỞ Y TẾ" thành "ĐẢNG BỘ SỞ Y TẾ"; "TỈNH UỶ CÀ MAU" thành "ĐẢNG BỘ TỈNH CÀ MAU". */
export function toPartyOrg(name: string): string {
  return clean(name)
    .replace(new RegExp(`^ĐẢNG\\s+${UY}(?=\\s|$)`, "u"), "ĐẢNG BỘ")
    .replace(new RegExp(`^TỈNH\\s+${UY}(?=\\s|$)`, "u"), "ĐẢNG BỘ TỈNH")
    .replace(new RegExp(`^THÀNH\\s+${UY}(?=\\s|$)`, "u"), "ĐẢNG BỘ THÀNH PHỐ");
}

/** "ĐẢNG BỘ XÃ A" thành "ĐẢNG UỶ XÃ A"; "ĐẢNG BỘ THÀNH PHỐ HÀ NỘI" thành "THÀNH UỶ HÀ NỘI". */
export function toCommittee(name: string): string {
  return clean(name)
    .replace(/^ĐẢNG\s+BỘ\s+TỈNH(?=\s|$)/u, "TỈNH UỶ")
    .replace(/^ĐẢNG\s+BỘ\s+(?:THÀNH\s+PHỐ|TP\.?)(?=\s|$)/u, "THÀNH UỶ")
    .replace(/^ĐẢNG\s+BỘ(?=\s|$)/u, "ĐẢNG UỶ");
}

export interface UpperLineAdvice extends Advice {
  /** Dòng bị nhắc (chỉ số trong danh sách truyền vào). */
  line: number;
}

/**
 * Các dòng tên cơ quan phía trên dấu * (dòng đầu là cơ quan cấp trên nếu có). Văn bản liên cơ quan (tên nối bằng dấu gạch nối)
 * không có dòng cấp trên nên không xét.
 */
export function upperLineAdvice(rawLines: readonly string[]): UpperLineAdvice | undefined {
  const lines = rawLines.map((line) => clean(line).toUpperCase());
  if (lines.length === 0 || lines.some((line) => /(?:^|\s)[-–](?:\s|$)/u.test(line) && !/^(?:CHI|ĐẢNG)\s+BỘ/u.test(line))) return undefined;
  const last = lines[lines.length - 1];
  if (lines.length === 1) {
    if (COMMITTEE_IN_FULL.test(last)) return { line: 0, message: "Văn bản của ban chấp hành, ban thường vụ ghi tên cấp uỷ (ĐẢNG UỶ, TỈNH UỶ, THÀNH UỶ), không ghi \"Ban Chấp hành\", \"Ban Thường vụ\"." };
    if (NEEDS_UPPER.test(last)) return { line: 0, message: `Trên "${last}" phải có một dòng tên đảng bộ cấp trên trực tiếp (ĐẢNG BỘ …).` };
    return undefined;
  }
  const upper = lines[0];
  // "ĐẢNG BỘ" đứng một mình thì dòng kế là phần còn lại của tên đảng bộ, chưa phải cơ quan ban hành.
  const bare = new RegExp(`^ĐẢNG\\s+(?:BỘ|${UY})$`, "u").test(upper);
  const at1 = lines.findIndex((line, i) => i > (bare ? 1 : 0) && (COMMITTEE.test(line) || COMMITTEE_BODY.test(line) || PROVINCE_COMMITTEE.test(line) || COMMITTEE_IN_FULL.test(line)));
  if (at1 < 0) return undefined;
  const issuer = lines[at1];
  if (COMMITTEE_IN_FULL.test(issuer)) return { line: at1, message: "Văn bản của ban chấp hành, ban thường vụ ghi tên cấp uỷ (ĐẢNG UỶ, TỈNH UỶ, THÀNH UỶ), không ghi \"Ban Chấp hành\", \"Ban Thường vụ\"." };
  if (COMMITTEE.test(issuer) && COMMITTEE_ABOVE.test(upper)) {
    const expected = toPartyOrg(upper);
    return { line: 0, message: `Văn bản của cấp uỷ, chi bộ: dòng trên ghi tên đảng bộ cấp trên trực tiếp, tức "${expected}", không ghi "${upper}".`, expected };
  }
  if (COMMITTEE_BODY.test(issuer) && PARTY_ORG_ABOVE.test(upper)) {
    const expected = toCommittee(upper);
    return { line: 0, message: `Văn bản của cơ quan do cấp uỷ lập (ban, văn phòng, uỷ ban kiểm tra, trung tâm chính trị…): dòng trên ghi tên cấp uỷ, tức "${expected}", không ghi "${upper}".`, ...(bare ? {} : { expected }) };
  }
  if (PROVINCE_COMMITTEE.test(issuer) && at(`(?:ĐẢNG|BAN\\s+CHẤP\\s+HÀNH\\s+TRUNG\\s+ƯƠNG)`).test(upper)) {
    return { line: 0, message: `Văn bản của tỉnh uỷ, thành uỷ chỉ ghi tên tỉnh uỷ, thành uỷ; không có dòng "${upper}" ở trên.` };
  }
  return undefined;
}

/* ------------------------------------------------------- Ký hiệu đảng uỷ, chi bộ */

/** Ba đảng uỷ có ký hiệu riêng; có thể kèm chữ chỉ cấp phía sau ("ĐUCATW"). Mọi đảng uỷ khác là "ĐU", chi bộ là "CB". */
const UNIFIED = /^ĐU(?:QS|CA|BP)/u;

/** `code`: chữ viết tắt cơ quan sau dấu "/", nhiều cơ quan nối bằng "-". */
export function agencyCodeAdvice(code: string): Advice | undefined {
  const wrong: string[] = [];
  const parts = clean(code).split("-").map((part) => {
    const value = part.trim();
    if (/^ĐU./u.test(value) && !UNIFIED.test(value)) {
      wrong.push(value);
      return "ĐU";
    }
    if (/^CB./u.test(value)) {
      wrong.push(value);
      return "CB";
    }
    return value;
  });
  if (wrong.length === 0) return undefined;
  return { message: `Ký hiệu ${wrong.map((w) => `"${w}"`).join(", ")} chưa đúng: đảng uỷ xã, phường, cơ quan ghi chung là "ĐU" (riêng quân sự ĐUQS, công an ĐUCA, biên phòng ĐUBP), chi bộ ghi "CB", không thêm chữ viết tắt tên đơn vị.`, expected: parts.join("-") };
}

/* ------------------------------------------------------- Địa danh */

/** Tên 34 tỉnh, thành phố (từ 01/7/2025), viết thường, dấu thanh kiểu "hoá": để biết xã, phường trùng tên tỉnh. */
const PROVINCES = new Set(
  ("An Giang|Bắc Ninh|Cà Mau|Cao Bằng|Cần Thơ|Đà Nẵng|Đắk Lắk|Điện Biên|Đồng Nai|Đồng Tháp|Gia Lai|Hà Nội|Hà Tĩnh|Hải Phòng|Hồ Chí Minh|Huế|Hưng Yên|Khánh Hoà|Khánh Hòa|Lai Châu|" +
    "Lạng Sơn|Lào Cai|Lâm Đồng|Nghệ An|Ninh Bình|Phú Thọ|Quảng Ngãi|Quảng Ninh|Quảng Trị|Sơn La|Tây Ninh|Thái Nguyên|Thanh Hoá|Thanh Hóa|Tuyên Quang|Vĩnh Long")
    .toLowerCase()
    .split("|"),
);
const LEVEL = /^(xã|phường|đặc khu|thành phố|tỉnh|tp\.?|đk\.?)\s+(.+)$/iu;
/** Chữ đầu là họ thường gặp thì nhiều khả năng địa danh mang tên người ("Phường Ngô Quyền"): không nhắc. */
const SURNAMES = new Set("nguyễn|trần|lê|phạm|huỳnh|hoàng|phan|vũ|võ|đặng|bùi|đỗ|hồ|ngô|dương|lý|đinh|trương|lương|mạc|tô|đoàn|phùng|tống|triệu|quang|tôn".split("|"));
const looksLikePerson = (name: string): boolean => SURNAMES.has(name.toLowerCase().split(" ")[0]);

/** `place`: phần trước dấu phẩy của dòng "Địa danh, ngày … tháng … năm …". */
export function placeAdvice(raw: string): Advice | undefined {
  const place = clean(raw).replace(/,$/u, "").trim();
  if (!/\p{L}/u.test(place) || /[.…[\]]{2,}|…/u.test(place)) return undefined;
  const m = LEVEL.exec(place);
  if (m) {
    const [, level, name] = m;
    if (name.split(" ").length < 2 || looksLikePerson(name)) return undefined;
    // Xã, phường trùng tên tỉnh thì phải ghi cấp hành chính; "Tỉnh An Giang", "Thành phố Cần Thơ" thì không.
    if (/^(?:xã|phường|đặc|đk)/iu.test(level) && PROVINCES.has(name.toLowerCase())) return undefined;
    return { message: `Địa danh chỉ ghi tên riêng "${name}", không ghi "${level}" ở trước; chỉ ghi thêm cấp hành chính khi địa danh mang tên người, có một âm tiết hoặc trùng tên tỉnh, thành phố.`, expected: name };
  }
  if (/^hồ chí minh$/iu.test(place)) return { message: "Địa danh mang tên người phải ghi thêm cấp hành chính ở trước.", expected: "Thành phố Hồ Chí Minh" };
  if (/^\p{L}+$/u.test(place)) {
    return { message: `Địa danh một âm tiết "${place}" phải ghi thêm cấp hành chính ở trước, ví dụ "Thành phố Huế".`, ...(place.toLowerCase() === "huế" ? { expected: "Thành phố Huế" } : {}) };
  }
  return undefined;
}

/* ------------------------------------------------------- Quyền hạn, chức vụ người ký */

/** Chức vụ của người ký thay mặt tập thể: cấp uỷ, uỷ ban kiểm tra. */
const SECRETARY = /^(?:PHÓ\s+)?BÍ\s+THƯ(?=\s|$)/u;
const COLLECTIVE_HEAD = /^(?:PHÓ\s+)?(?:BÍ\s+THƯ|CHỦ\s+NHIỆM|CHỦ\s+TỊCH)(?=\s|$)/u;
const COLLECTIVE_EXAMPLE = "T/M ĐẢNG UỶ, T/M BAN THƯỜNG VỤ hoặc T/M CHI BỘ";

/**
 * `first`: dòng đầu khối ký, gồm cả quyền hạn ("K/T BÍ THƯ"). Cấp uỷ, uỷ ban kiểm tra, hội đồng làm việc theo chế độ tập thể nên
 * luôn ký thay mặt (T/M), kể cả khi phó bí thư ký; K/T chỉ dùng cho cấp phó của cơ quan theo chế độ thủ trưởng.
 */
export function authorityAdvice(first: string, issuer = ""): Advice | undefined {
  const text = clean(first).toUpperCase();
  const m = /^(T\/M|K\/T|T\/L|Q\.|KT\.?|TM\.?)\s+(.*)$/u.exec(text);
  const authority = (m?.[1] ?? "").replace(/^KT\.?$/u, "K/T").replace(/^TM\.?$/u, "T/M");
  const rest = m?.[2] ?? text;
  const unit = clean(issuer).toUpperCase();
  const who = /^CHI\s+BỘ/u.test(unit) ? "T/M CHI BỘ" : COLLECTIVE_EXAMPLE;
  if (authority === "K/T" && SECRETARY.test(rest)) return { message: `Phó bí thư ký văn bản của cấp uỷ, chi bộ là ký thay mặt tập thể: dòng đầu ghi ${who}, dòng dưới ghi PHÓ BÍ THƯ; không ghi "K/T BÍ THƯ".` };
  if (authority === "K/T" && /^CHỦ\s+NHIỆM(?=\s|$)/u.test(rest) && !/^CƠ\s+QUAN/u.test(unit)) {
    return { message: "Phó chủ nhiệm ký văn bản của uỷ ban kiểm tra là ký thay mặt tập thể: dòng đầu ghi T/M UỶ BAN KIỂM TRA, dòng dưới ghi PHÓ CHỦ NHIỆM; không ghi \"K/T CHỦ NHIỆM\"." };
  }
  if (authority === "T/M" && COLLECTIVE_HEAD.test(rest)) return { message: `Sau "T/M" ghi tên tập thể (${who}), chức vụ người ký ghi ở dòng dưới.` };
  if (authority === "" && SECRETARY.test(rest)) return { message: `Bí thư, phó bí thư ký văn bản của cấp uỷ, chi bộ phải có dòng thay mặt tập thể ở trên: ${who}.` };
  return undefined;
}

const AGENCY_AFTER = `(?:ĐẢNG\\s+${UY}(?!\\s+VIÊN)|ĐẢNG\\s+BỘ|TỈNH\\s+${UY}(?!\\s+VIÊN)|THÀNH\\s+${UY}(?!\\s+VIÊN)|CHI\\s+BỘ|CHI\\s+${UY}(?!\\s+VIÊN))`;
const POSITION_WITH_AGENCY = [
  new RegExp(`^((?:PHÓ\\s+)?BÍ\\s+THƯ)\\s+${AGENCY_AFTER}`, "u"),
  new RegExp(`^((?:PHÓ\\s+)?CHỦ\\s+NHIỆM)\\s+${UY}\\s+BAN\\s+KIỂM\\s+TRA`, "u"),
  /^((?:PHÓ\s+)?TRƯỞNG\s+BAN)\s+(?:TỔ\s+CHỨC|TUYÊN\s+GIÁO|DÂN\s+VẬN|NỘI\s+CHÍNH|XÂY\s+DỰNG\s+ĐẢNG)/u,
];

/**
 * Chức vụ không ghi kèm tên cấp uỷ, cơ quan ("PHÓ BÍ THƯ ĐẢNG UỶ XÃ"), trừ ban chỉ đạo, tiểu ban, hội đồng không có con dấu riêng
 * và văn bản liên cơ quan. `line`: dòng chức vụ, có thể kèm quyền hạn ở đầu.
 */
export function positionAdvice(line: string, issuer = ""): Advice | undefined {
  if (/BAN\s+CHỈ\s+ĐẠO|TIỂU\s+BAN|HỘI\s+ĐỒNG|\s[-–]\s/u.test(clean(issuer).toUpperCase())) return undefined;
  const text = clean(line).toUpperCase();
  const authority = /^(?:T\/M|K\/T|T\/L|Q\.)\s+/u.exec(text)?.[0] ?? "";
  for (const pattern of POSITION_WITH_AGENCY) {
    const m = pattern.exec(text.slice(authority.length));
    if (m) return { message: `Chức vụ người ký chỉ ghi "${m[1]}", không ghi kèm tên cấp uỷ, cơ quan.`, expected: `${authority}${m[1]}` };
  }
  return undefined;
}
