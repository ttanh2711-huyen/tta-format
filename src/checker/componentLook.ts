import type { ElementRule, StandardProfile } from "../standards/types";
import { checkCenter, lookProblems } from "./appendixRules";
import { paragraphIssue, replaceFix } from "./common";
import { MULTI_SIGN } from "./componentRules";
import { docTypeOf, locateComponents, plain, type Components } from "./componentMap";
import { isBodyParagraph } from "./paragraphRules";
import type { CheckDocument, CheckParagraph, Fix, Issue } from "./types";

/**
 * Cách trình bày từng thành phần của khối đầu, khối cuối: phông, cỡ chữ, đậm, nghiêng, in hoa, canh giữa; và chữ của số, ký hiệu,
 * "Kính gửi", "Nơi nhận".
 *
 * Căn cứ: Nghị định 30, Phụ lục I, Phần I, Mục II.1 đến II.9 và bảng mẫu chữ Mục V; Hướng dẫn 05, Phần II, Mục I và Phụ lục 2. Điều khoản
 * của từng thành phần nằm trong bảng `elements` của chuẩn. Điểm nào đã có quy tắc riêng (ở `nd30/checks.ts`, `hd05/checks.ts`,
 * `paragraphRules.ts`) thì không báo lại ở đây.
 *
 * Hướng dẫn 05 viết "trình bày cân đối dưới" (số, ngày tháng, tên cơ quan) chứ không viết "canh giữa", nên với chuẩn Đảng lệch giữa
 * chỉ là cảnh báo, trừ tên loại và trích yếu ("chính giữa trang", Mục I.5.2.2).
 */

type Attribute = "font" | "size" | "bold" | "italic";
const ALL: readonly Attribute[] = ["font", "size", "bold", "italic"];
const FONT_ONLY: readonly Attribute[] = ["font", "italic"];

interface Target {
  paragraphs: readonly CheckParagraph[];
  ruleId: string;
  what: string;
  rule: ElementRule;
  check: readonly Attribute[];
}

/** Đoạn đậm, nghiêng một phần thì coi như sai với điều chuẩn yêu cầu, vì cả thành phần phải cùng một kiểu chữ. */
function wholeStyle(p: CheckParagraph, bold: boolean, italic: boolean): CheckParagraph {
  const r = p.resolved;
  const isBold = bold ? r.bold === true && r.boldLead === undefined : r.bold === true || r.boldInside === true;
  const isItalic = r.italicMixed === true ? !italic : r.italic === true;
  return { ...p, resolved: { ...r, bold: isBold, italic: isItalic } };
}

function checkLook(target: Target, profile: StandardProfile): Issue[] {
  const { rule, ruleId, what } = target;
  return target.paragraphs.flatMap((p) => {
    // Cỡ và phông của đoạn ngoài bảng đã do quy tắc đoạn văn xét.
    const check = p.inTable || !isBodyParagraph(p, profile) ? target.check : target.check.filter((name) => name === "bold" || name === "italic");
    const has = (name: Attribute): boolean => check.includes(name);
    const want = { bold: rule.bold, italic: rule.style === "italic" };
    const seen = wholeStyle(p, want.bold, want.italic);
    const { problems, font } = lookProblems(seen, {
      size: has("size") ? rule.sizePt : { min: 0, max: Infinity },
      bold: has("bold") ? want.bold : seen.resolved.bold === true,
      italic: has("italic") ? want.italic : seen.resolved.italic === true,
    });
    const wrongFont = has("font") && p.resolved.fontName !== undefined && p.resolved.fontName.toLowerCase() !== profile.font.name.toLowerCase();
    if (wrongFont) problems.push(`phông ${profile.font.name}`);
    if (problems.length === 0) return [];
    const fix: Fix = { ...(font?.kind === "font" ? font : { kind: "font", index: p.index }), ...(wrongFont ? { name: profile.font.name } : {}), label: `Đặt ${problems.join(", ")}` };
    return [paragraphIssue(p, { ruleId, severity: "error", message: `${what} phải ${problems.join(", ")}.`, reference: wrongFont && problems.length === 1 ? profile.font.source : rule.source, fix })];
  });
}

function center(paragraphs: readonly CheckParagraph[], ruleId: string, what: string, reference: string, strict: boolean): Issue[] {
  return paragraphs.flatMap((p) => checkCenter(p, ruleId, what, reference)).map((issue) => (strict ? issue : { ...issue, severity: "warning" as const }));
}

function upper(paragraphs: readonly CheckParagraph[], ruleId: string, what: string, reference: string): Issue[] {
  return paragraphs.flatMap((p) => {
    const text = p.resolved.text.trim();
    if (text === text.toUpperCase()) return [];
    return [paragraphIssue(p, { ruleId, severity: "error", message: `${what} phải in hoa.`, reference, actual: text, expected: text.toUpperCase(), fix: replaceFix(p, text.toUpperCase(), "In hoa") })];
  });
}

/** Chữ đầu của cơ quan chủ quản và của cơ quan trực thuộc: hai dòng cùng đậm thì dòng trên phải bỏ đậm. */
const PARENT = /^(?:BỘ|SỞ|UBND|[UỦ][ỶY] BAN NHÂN DÂN|CỤC|CHI CỤC|TỔNG CỤC)\s/u;
const CHILD = /^(?:SỞ|CHI CỤC|CỤC|PHÒNG(?!\s+(?:CHỐNG|THỦ|CHÁY)|,)|TRUNG TÂM|VĂN PHÒNG|BAN QUẢN LÝ|THANH TRA|HẠT|TRƯỜNG|BỆNH VIỆN)\s/u;

const PARTY_PARENT = /^(?:ĐẢNG BỘ|ĐẢNG [UỦ][ỶY]|TỈNH [UỦ][ỶY]|THÀNH [UỦ][ỶY])\s/u;
const PARTY_CHILD = /^(?:CHI BỘ|ĐẢNG [UỦ][ỶY]|BAN|VĂN PHÒNG|[UỦ][ỶY] BAN KIỂM TRA)\s/u;

function checkParentBold(found: Components, rule: ElementRule, state: boolean): Issue[] {
  const [parent, child] = state ? [PARENT, CHILD] : [PARTY_PARENT, PARTY_CHILD];
  const [first, second] = found.issuer;
  if (found.parents.length > 0 || !second || first.resolved.bold !== true || !parent.test(`${plain(first).toUpperCase()} `) || !child.test(`${plain(second).toUpperCase()} `)) return [];
  return [
    paragraphIssue(first, {
      ruleId: "header.coQuanChuQuan.bold",
      severity: "warning",
      message: "Tên cơ quan cấp trên không in đậm; chỉ in đậm tên cơ quan ban hành. Nếu hai dòng là tên của cùng một cơ quan thì bỏ qua.",
      reference: rule.source,
      fix: { kind: "font", index: first.index, bold: false, label: "Bỏ in đậm cơ quan cấp trên" },
    }),
  ];
}

/** Chữ viết tắt được có chữ thường ở giữa: "TTr", "CTr", "QyĐ", "TTg". Chỉ phần viết toàn chữ thường mới chắc chắn sai. */
const LOWER_PART = /^\p{Ll}{2,}\d*$/u;

function checkSymbol(so: CheckParagraph, found: Components, profile: StandardProfile): Issue[] {
  const state = profile.headerKind === "quocHieu";
  const reference = state ? "Phụ lục I, Phần I, Mục II.3.b, II.3.c" : "HD 05, Phần II, Mục I.3.1.2";
  const text = plain(so);
  const m = state ? /^(Số\s*:?\s*[\d.…]*\s*\/(?:\d{4}\/)?)(.*)$/u.exec(text) : /^(Số\s*:?\s*[\d.…]*\s*-\s*)(.*)$/u.exec(text);
  if (!m || !/\p{L}/u.test(m[2])) return [];
  const [, head, symbol] = m;
  const issues: Issue[] = [];
  const parts = symbol.split(/([-/])/u);
  if (parts.some((part) => LOWER_PART.test(part.trim()))) {
    const expected = head + parts.map((part) => (LOWER_PART.test(part.trim()) ? part.toUpperCase() : part)).join("");
    issues.push(paragraphIssue(so, { ruleId: "header.so.upper", severity: "error", message: "Ký hiệu của văn bản phải in hoa.", reference, actual: symbol, expected: expected.slice(head.length), fix: replaceFix(so, expected, "In hoa ký hiệu") }));
    return issues;
  }

  const token = parts[0].trim();
  if (state && found.typeTitle === undefined && found.letterSubject.length > 0) {
    if (token !== "CV") return issues;
    const expected = head + symbol.replace(/^CV\s*-\s*/u, "");
    issues.push(paragraphIssue(so, { ruleId: "header.so.type", severity: "error", message: 'Ký hiệu công văn không có chữ "CV": chỉ gồm chữ viết tắt cơ quan ban hành và đơn vị soạn thảo ("Số: 05/BNV-VP").', reference, actual: symbol, expected: expected.slice(head.length), fix: replaceFix(so, expected, 'Bỏ "CV" trong ký hiệu') }));
    return issues;
  }
  const type = docTypeOf(found.typeTitle, profile);
  if (!type?.abbr || token === type.abbr || token === "") return issues;
  const name = plain(found.typeTitle!).toLowerCase().startsWith(type.name.toLowerCase()) ? type.name.toLowerCase() : type.name.replace(/\s*\(.*\)$/u, "").toLowerCase();
  const other = profile.docTypes.find((t) => t.abbr === token);
  const wrongKind = other !== undefined || token.toUpperCase() === type.abbr.toUpperCase();
  const rest = symbol.slice(parts[0].length);
  // Ký hiệu không có tên loại: chèn thêm. Chuẩn Đảng nối tên loại với cơ quan bằng "/", chính quyền bằng "-".
  const expected = wrongKind ? `${head}${type.abbr}${rest}` : `${head}${type.abbr}${state ? "-" : "/"}${symbol}`;
  issues.push(
    paragraphIssue(so, {
      ruleId: "header.so.type",
      severity: "error",
      message: wrongKind
        ? `Ký hiệu ghi "${token}"${other ? ` (${other.name.replace(/\s*\(.*\)$/u, "").toLowerCase()})` : ""} nhưng tên loại là ${name}; ký hiệu của ${name} là "${type.abbr}".`
        : `Ký hiệu "${symbol}" thiếu chữ viết tắt tên loại; ${name} ghi "${type.abbr}" trước tên cơ quan.`,
      reference,
      actual: symbol,
      expected: expected.slice(head.length),
      // Chuẩn Đảng: phần sau dấu "-" không theo mẫu thì để người dùng tự sửa.
      ...(state || wrongKind ? { fix: replaceFix(so, expected, `Đổi ký hiệu thành ${expected.slice(head.length)}`) } : {}),
    }),
  );
  return issues;
}

function checkKinhGui(found: Components, profile: StandardProfile): Issue[] {
  const label = found.kinhGui;
  if (!label) return [];
  const state = profile.headerKind === "quocHieu";
  const rule = state ? profile.elements.kinhGui : profile.elements.kinhGuiTu;
  const names = state ? rule : profile.elements.kinhGuiDanhSach;
  const alone = /^Kính\s+(?:gửi|trình)\s*:?$/iu.test(plain(label));
  const issues: Issue[] = [
    // "Kính gửi: Bộ Nội vụ" của chuẩn Đảng có hai kiểu chữ trên một dòng nên chỉ xét đậm, cỡ, phông.
    ...checkLook({ paragraphs: [label], ruleId: "header.kinhGui.format", what: 'Dòng "Kính gửi"', rule, check: state ? ALL : ["font", "size", "bold"] }, profile),
    ...checkLook({ paragraphs: found.kinhGuiNames, ruleId: "header.kinhGui.format", what: 'Nơi nhận ở phần "Kính gửi"', rule: names, check: ALL }, profile),
  ];
  const missing = /^(Kính\s+(?:gửi|trình))(?!\s*:)/iu.exec(plain(label));
  if (missing && (alone || plain(label).length <= 120)) {
    const head = label.resolved.text.trim();
    const fixed = head.replace(/^(Kính\s+(?:gửi|trình))\s*/iu, alone ? "$1:" : "$1: ");
    issues.push(paragraphIssue(label, { ruleId: "header.kinhGui.colon", severity: "error", message: `Sau từ "${missing[1]}" có dấu hai chấm (:).`, reference: state ? rule.source : "HD 05, Phần II, Mục I.9.2.5", expected: `${missing[1]}:`, fix: replaceFix(label, fixed, "Thêm dấu hai chấm") }));
  }
  return issues;
}

function checkRecipients(found: Components, profile: StandardProfile): Issue[] {
  const { noiNhan, recipients } = found;
  if (!noiNhan || recipients.length === 0) return [];
  const state = profile.headerKind === "quocHieu";
  const rule = profile.elements.noiNhanDanhSach;
  const issues: Issue[] = checkLook({ paragraphs: recipients, ruleId: "footer.noiNhan.look", what: "Danh sách nơi nhận", rule, check: ["font", "bold", "italic"] }, profile);
  if (state) {
    for (const p of [noiNhan, ...recipients]) {
      if ((p.resolved.firstLineIndentMm ?? 0) < 1) continue;
      issues.push(paragraphIssue(p, { ruleId: "footer.noiNhan.indent", severity: "error", message: "Phần nơi nhận trình bày sát lề trái, không thụt dòng đầu.", reference: rule.source, fix: { kind: "paragraph", index: p.index, firstLineIndentMm: 0, label: "Bỏ thụt dòng đầu" } }));
    }
  }
  const texts = recipients.map(plain);
  if (found.kinhGui && !texts.some((t) => /như (?:trên|kính gửi)/iu.test(t))) {
    issues.push(
      paragraphIssue(recipients[0], {
        ruleId: "footer.noiNhan.nhuTren",
        severity: "error",
        message: 'Văn bản có "Kính gửi" thì dòng đầu của nơi nhận ghi "Như trên".',
        reference: state ? "Phụ lục I, Phần I, Mục II.9.b" : "HD 05, Phần II, Mục I.9.2.3, I.9.2.4",
        expected: "- Như trên;",
        // Đoạn thêm vào lấy định dạng của chữ "Nơi nhận", vốn gạch chân ở chuẩn Đảng, nên chỉ tự thêm với chuẩn Chính quyền.
        ...(state ? { fix: { kind: "insertAfter", index: noiNhan.index, text: "- Như trên;", align: "left", sizePt: rule.sizePt.min, bold: false, italic: false, label: 'Thêm dòng "- Như trên;"' } as Fix } : {}),
      }),
    );
  }
  // Biên bản, hợp đồng thường chỉ "Lưu hồ sơ": không đòi "Lưu: VT".
  const several = found.typeTitle !== undefined && MULTI_SIGN.some((name) => plain(found.typeTitle!).toUpperCase().startsWith(name));
  if (several) return issues;
  const at = recipients.findIndex((p) => /^[-–—]?\s*Lưu(?!\p{L})/iu.test(plain(p)));
  if (at < 0) {
    issues.push(paragraphIssue(recipients[recipients.length - 1], { ruleId: "footer.noiNhan.luu", severity: "error", message: state ? 'Dòng cuối của nơi nhận phải ghi nơi lưu: "- Lưu: VT, (đơn vị soạn thảo)."' : 'Dòng cuối của nơi nhận phải ghi nơi lưu ("- Lưu Văn phòng Tỉnh uỷ.").', reference: state ? rule.source : "HD 05, Phần II, Mục I.9.1.1, I.9.2.5" }));
  } else if (state) {
    const line = recipients[at];
    const text = plain(line);
    const m = /^([-–—]?\s*)Lưu\s*(:?)\s*(.*)$/iu.exec(text)!;
    const rest = m[3];
    if (!/(?<!\p{L})VT(?!\p{L})/u.test(rest) || m[2] === "") {
      const units = /(?<!\p{L})VT(?!\p{L})/u.test(rest) ? rest : /^(?:văn thư|văn phòng)(?=\s*[,.;]|$)/iu.test(rest) ? rest.replace(/^(?:văn thư|văn phòng)/iu, "VT") : `VT${/\p{L}/u.test(rest) ? ", " : ""}${rest}`;
      const expected = `- Lưu: ${units}`;
      issues.push(paragraphIssue(line, { ruleId: "footer.noiNhan.luu", severity: "error", message: 'Nơi lưu ghi "Lưu: VT", sau đó là chữ viết tắt đơn vị soạn thảo và số lượng bản lưu (nếu cần).', reference: rule.source, actual: text, expected, fix: replaceFix(line, expected, `Đổi thành "${expected}"`) }));
    }
  }
  return issues;
}

/** Ký thay, thừa lệnh, thừa uỷ quyền: dưới quyền hạn phải có chức vụ của chính người ký. */
function checkMissingPosition(found: Components, state: boolean): Issue[] {
  const [first] = found.positions;
  if (!first || !found.signer || found.positions.length !== 1 || first.resolved.softBreak === true) return [];
  const m = (state ? /^(KT|TL|TUQ)\.?(?=\s)/u : /^(K\/T|T\/L)(?=\s)/u).exec(plain(first));
  if (!m) return [];
  return [
    paragraphIssue(first, {
      ruleId: "footer.chucVu.missing",
      severity: "error",
      message: `Dưới "${plain(first)}" còn thiếu chức vụ của người ký (ví dụ "PHÓ …"); dòng quyền hạn chỉ ghi chức vụ của người được ký thay.`,
      reference: state ? "Phụ lục I, Phần I, Mục II.7.c và Mục V.7" : "HD 05, Phần II, Mục I.7.1.2",
    }),
  ];
}

export function checkComponentLook(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const found = locateComponents(doc, profile);
  const state = profile.headerKind === "quocHieu";
  const el = profile.elements;
  const issues: Issue[] = [];
  const look = (paragraphs: ReadonlyArray<CheckParagraph | undefined>, ruleId: string, what: string, rule: ElementRule, check: readonly Attribute[]): void => {
    issues.push(...checkLook({ paragraphs: paragraphs.filter((p): p is CheckParagraph => p !== undefined), ruleId, what, rule, check }, profile));
  };
  const middle = (paragraphs: ReadonlyArray<CheckParagraph | undefined>, ruleId: string, what: string, rule: ElementRule, strict = state): void => {
    issues.push(...center(paragraphs.filter((p): p is CheckParagraph => p !== undefined), ruleId, what, rule.source, strict));
  };

  const titleRule = state ? el.quocHieu : el.tieuDe;
  const titleId = state ? "header.quocHieu" : "header.tieuDe";
  const titleName = state ? "Quốc hiệu" : "Tiêu đề Đảng";
  look([found.title], `${titleId}.format`, titleName, titleRule, FONT_ONLY);
  if (found.title?.inTable) middle([found.title], `${titleId}.center`, titleName, titleRule);
  if (state) {
    look([found.tieuNgu], "header.tieuNgu.format", "Tiêu ngữ", el.tieuNgu, FONT_ONLY);
    if (found.tieuNgu?.inTable) middle([found.tieuNgu], "header.tieuNgu.center", "Tiêu ngữ", el.tieuNgu);
  }

  const parentRule = state ? el.tenCoQuanChuQuan : el.coQuanCapTren;
  const issuerRule = state ? el.tenCoQuanBanHanh : el.coQuanBanHanh;
  const parentName = state ? "Tên cơ quan chủ quản" : "Tên cơ quan cấp trên";
  // Hai cấp cơ quan gõ chung một đoạn (Shift+Enter) có hai kiểu chữ, không xét đậm được.
  const joined = [...found.parents, ...found.issuer].some((p) => p.resolved.softBreak === true);
  const agency = joined ? ALL.filter((name) => name !== "bold") : ALL;
  look(found.parents, "header.coQuanChuQuan.format", parentName, parentRule, agency);
  upper(found.parents, "header.coQuanChuQuan.upper", parentName, parentRule.source).forEach((issue) => issues.push(issue));
  // Chuẩn Đảng: in hoa, đậm, cỡ chữ của tên cơ quan ban hành đã có quy tắc riêng (dòng ngay trên dấu *).
  look(found.issuer, "header.coQuanBanHanh.format", "Tên cơ quan ban hành", issuerRule, state ? agency : FONT_ONLY);
  if (state) issues.push(...upper(found.issuer, "header.coQuanBanHanh.upper", "Tên cơ quan ban hành", issuerRule.source));
  issues.push(...checkParentBold(found, parentRule, state));
  middle([...found.parents, ...found.issuer], "header.coQuan.center", "Tên cơ quan", issuerRule);

  const soRule = state ? el.so : el.soKyHieu;
  look([found.so], "header.so.look", "Số và ký hiệu", soRule, ALL);
  middle([found.so], "header.so.center", "Số và ký hiệu", soRule);
  if (found.so) issues.push(...checkSymbol(found.so, found, profile));

  look([found.date], "header.date.look", "Địa danh và ngày tháng", el.diaDanhNgayThang, state ? ALL : ["font", "size", "bold"]);
  middle([found.date], "header.date.center", "Địa danh và ngày tháng", el.diaDanhNgayThang);

  look(found.letterSubject, "header.vv.format", "Trích yếu công văn", el.trichYeuCongVan, ALL);
  middle(found.letterSubject, "header.vv.center", "Trích yếu công văn", el.trichYeuCongVan);
  const [vv] = found.letterSubject;
  if (state && vv && /^về việc/iu.test(plain(vv))) {
    const fixed = vv.resolved.text.trim().replace(/^về việc/iu, "V/v");
    issues.push(paragraphIssue(vv, { ruleId: "header.vv.prefix", severity: "error", message: 'Trích yếu công văn bắt đầu bằng chữ "V/v".', reference: el.trichYeuCongVan.source, actual: "Về việc", expected: "V/v", fix: replaceFix(vv, fixed, 'Đổi "Về việc" thành "V/v"') }));
  }

  // Tên loại, trích yếu của chuẩn Đảng: đậm và cỡ chữ đã có quy tắc riêng khi tên loại canh giữa.
  const typeRule = state ? el.tenLoai : el.theLoai;
  const partyTitle = !state && found.typeTitle?.resolved.align === "center";
  look([found.typeTitle], "title.tenLoai.format", "Tên loại văn bản", typeRule, partyTitle ? FONT_ONLY : ALL);
  middle([found.typeTitle], "title.tenLoai.center", "Tên loại văn bản", typeRule, true);
  if (found.typeTitle) issues.push(...upper([found.typeTitle], "title.tenLoai.upper", "Tên loại văn bản", typeRule.source));
  look(found.subject.slice(0, 1), "title.trichYeu.format", "Trích yếu nội dung", el.trichYeu, partyTitle ? FONT_ONLY : ALL);
  look(found.subject.slice(1), "title.trichYeu.format", "Trích yếu nội dung", el.trichYeu, ALL);
  middle(found.subject, "title.trichYeu.center", "Trích yếu nội dung", el.trichYeu, true);
  const last = found.subject[found.subject.length - 1];
  const mark = last && /[^.…]([.;:,])$/u.exec(plain(last))?.[1];
  if (last && mark) {
    const text = last.resolved.text.trim();
    issues.push(paragraphIssue(last, { ruleId: "title.trichYeu.mark", severity: "warning", message: `Trích yếu nội dung không có dấu "${mark}" ở cuối.`, reference: `${el.trichYeu.source} (suy từ các ví dụ minh hoạ, không có câu quy định về dấu cuối dòng)`, actual: text.slice(-12), expected: text.slice(0, -1).slice(-12), fix: replaceFix(last, text.slice(0, -1).trimEnd(), "Bỏ dấu ở cuối trích yếu") }));
  }
  // Kết luận của Đảng có dòng in hoa ghi tác giả ngay dưới tên loại (Hướng dẫn 05, Mục I.5.1.1, ví dụ 3) nên chỉ xét chuẩn Chính quyền.
  for (const p of state ? found.subject : []) {
    const text = plain(p);
    if (text === text.toUpperCase()) issues.push(paragraphIssue(p, { ruleId: "title.trichYeu.lower", severity: "error", message: "Trích yếu nội dung trình bày bằng chữ in thường. Gõ lại dòng này; add-in không tự đổi vì không biết chắc chữ nào là tên riêng.", reference: el.trichYeu.source, actual: text }));
  }

  issues.push(...checkKinhGui(found, profile), ...checkRecipients(found, profile));
  if (found.noiNhan) look([found.noiNhan], "footer.noiNhan.font", 'Chữ "Nơi nhận"', state ? el.noiNhanTieuDe : el.noiNhanTu, ["font"]);

  const positionRule = state ? el.quyenHanChucVu : el.chucVu;
  const nameRule = state ? el.hoTenNguoiKy : el.hoTen;
  look(found.positions, "footer.chucVu.look", "Quyền hạn, chức vụ người ký", positionRule, FONT_ONLY);
  look([found.signer], "footer.hoTen.look", "Họ tên người ký", nameRule, ["font", "size", "italic"]);
  middle([...found.positions, found.signer], "footer.kyTen.center", "Chức vụ và họ tên người ký", nameRule);
  issues.push(...checkMissingPosition(found, state));
  return issues;
}
