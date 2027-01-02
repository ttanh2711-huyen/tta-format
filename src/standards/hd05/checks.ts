import { checkDate, checkTitleParagraph, DATE_PATTERN, matchTitle, pad2, paragraphIssue, replaceFix, toTitleCase } from "../../checker/common";
import { docTypeOf, locateComponents } from "../../checker/componentMap";
import type { CheckDocument, CheckParagraph, Fix, Issue } from "../../checker/types";
import { findAcademicTitle, stripAcademicTitles } from "../../ooxml/footerBlock";
import { TIEU_NGU } from "../../ooxml/headerBlock";
import type { StandardProfile } from "../types";
import { checkPartyExtras } from "./extras";
import { agencyCodeAdvice, authorityAdvice, placeAdvice, positionAdvice, REF_AGENCY_CODE, REF_AUTHORITY, REF_PLACE, REF_POSITION, REF_UPPER_LINE, upperLineAdvice } from "./quyCach";
import { HEADER_MARKS } from "./rules";

/**
 * Quy tắc kiểm tra khối đầu, tiêu đề và khối cuối của chuẩn Đảng (T14B): tiêu đề "ĐẢNG CỘNG SẢN VIỆT NAM", cơ
 * quan ban hành và dấu *, "Số 05-HD/VPTW", ngày tháng, thể loại, trích yếu và 5 dấu gạch nối, "Kính gửi",
 * "Nơi nhận" gạch chân, quyền hạn "T/M", "K/T", chức vụ không đậm, họ tên người ký.
 */

const AUTHORITY_ABBR = /^(T\/M|K\/T|T\/L|Q\.)(?=\s|$)/;
/** Cả cách ghi của Chính quyền (KT., TM.), để không coi dòng quyền hạn là dòng chức vụ. */
const AUTHORITY_ANY = /^(T\/M|K\/T|T\/L|Q\.|(TM|KT|TL|TUQ)\.?)(?=\s|$)/;
/** Quyền hạn theo cách viết của Chính quyền và cách viết tương ứng của Đảng. */
const AUTHORITY_GOV: Record<string, string> = { TM: "T/M", KT: "K/T", TL: "T/L" };
const FIRST_TITLE_PARAGRAPHS = 6;
const CONGRESS_NAME = /^ĐẠI HỘI(?=\s|$)/;

type Range = { min: number; max: number };
type FontPatch = Omit<Extract<Fix, { kind: "font" }>, "kind" | "index" | "label">;

const fontFix = (p: CheckParagraph, patch: FontPatch, label: string): Fix => ({ kind: "font", index: p.index, ...patch, label });
const clamp = (n: number, range: Range) => Math.min(range.max, Math.max(range.min, n));
const inRange = (n: number | undefined, range: Range) => n === undefined || (n >= range.min && n <= range.max);
const sizeFix = (p: CheckParagraph, range: Range): Fix => fontFix(p, { sizePt: clamp(p.resolved.sizePt ?? range.min, range) }, `Đặt cỡ chữ ${clamp(p.resolved.sizePt ?? range.min, range)} pt`);

/** "Số 05-HD/VPTW": không dấu hai chấm, số nhỏ hơn 10 thêm số 0, "-" và "/" không có khoảng trắng. */
function checkSo(p: CheckParagraph, source: string): Issue[] {
  const raw = p.resolved.text.trim();
  const head = /^Số(\s*:)?\s*/.exec(raw);
  if (!head) return [];
  const rest = raw.slice(head[0].length);
  const parts = /^(\d*)\s*-\s*([^/]*?)\s*\/\s*(.*)$/.exec(rest);
  if (!parts) {
    if (!/^\d*\s*\//.test(rest)) return [];
    const message = `Số và ký hiệu "${raw}" ghi theo cách của Chính quyền; chuẩn Đảng ghi "Số 05-HD/VPTW" (không dấu hai chấm, dấu "-" trước tên loại; công văn ghi loại "CV", ví dụ "Số 138-CV/BTGDVTU").`;
    return [paragraphIssue(p, { ruleId: "header.so.format", severity: "error", message, reference: source, actual: raw })];
  }
  const agency = parts[3];
  const code = agencyCodeAdvice(agency);
  if (code?.expected !== undefined) {
    const fixed = `${raw.slice(0, raw.length - agency.length)}${code.expected}`;
    // Sửa cả quy cách trong một lần; lỗi quy cách vẫn báo nhưng không kèm cách sửa riêng, tránh thay hai lần cùng một dòng.
    const format = checkSoFormat(p, fixed, source).map((issue) => ({ ...issue, fix: undefined }));
    return [paragraphIssue(p, { ruleId: "header.so.agency", severity: "error", message: code.message, reference: REF_AGENCY_CODE, actual: agency, expected: code.expected, fix: replaceFix(p, format[0]?.expected ?? fixed, `Đổi ký hiệu thành ${code.expected}`) }), ...format];
  }
  return checkSoFormat(p, raw, source);
}

/** Quy cách số, dấu "-" và "/"; `raw` có thể đã thay ký hiệu cơ quan cho đúng. */
function checkSoFormat(p: CheckParagraph, raw: string, source: string): Issue[] {
  const head = /^Số(\s*:)?\s*/.exec(raw);
  const rest = raw.slice(head?.[0].length ?? 0);
  const parts = /^(\d*)\s*-\s*([^/]*?)\s*\/\s*(.*)$/.exec(rest);
  if (!head || !parts) return [];
  const [, number, type, agency] = parts;
  const problems: string[] = [];
  if (head[1]) problems.push("không dùng dấu hai chấm sau \"Số\"");
  if (number.length === 1) problems.push("số nhỏ hơn 10 phải thêm số 0 phía trước");
  const expected = number === "" ? `Số ${rest}` : `Số ${pad2(number)}-${type.replace(/\s+/g, "")}/${agency.replace(/\s*-\s*/g, "-").replace(/\s+/g, "")}`;
  if (number !== "" && problems.length === 0 && expected !== raw) problems.push("không có khoảng trắng quanh dấu \"-\" và \"/\"");
  if (problems.length === 0) return [];
  return [
    paragraphIssue(p, {
      ruleId: "header.so.format",
      severity: "error",
      message: `Số và ký hiệu "${raw}" chưa đúng: ${problems.join("; ")}.`,
      reference: source,
      actual: raw,
      expected,
      fix: replaceFix(p, expected, "Sửa số và ký hiệu"),
    }),
  ];
}

function cellKey(p: CheckParagraph): string {
  return p.table ? `${p.table.index}:${p.table.row}:${p.table.col}` : "";
}

/** Các đoạn không trống trong bảng, gom theo ô. */
function tableCells(doc: CheckDocument): Map<string, CheckParagraph[]> {
  const cells = new Map<string, CheckParagraph[]>();
  for (const p of doc.paragraphs) {
    if (!p.table || p.resolved.text.trim() === "") continue;
    cells.set(cellKey(p), [...(cells.get(cellKey(p)) ?? []), p]);
  }
  return cells;
}

/** Ô khác cùng hàng với ô `key`. */
function siblingCell(cells: Map<string, CheckParagraph[]>, key: string): CheckParagraph[] | undefined {
  const [table, row, col] = key.split(":").map(Number);
  return [...cells.entries()].find(([k]) => {
    const [t, r, c] = k.split(":").map(Number);
    return t === table && r === row && c !== col;
  })?.[1];
}

const REF_SUBJECT = "HD 05, Phần II, Mục I.5.2.3 (ví dụ trích yếu công văn)";
const REF_RECIPIENT_MARK = "HD 05, Phần II, Mục I.9.2.5";

/** Mỗi nơi nhận trong danh sách "Kính gửi", "Kính trình" kết thúc bằng ";", kể cả nơi cuối cùng. */
function checkRecipientMarks(doc: CheckDocument): Issue[] {
  const issues: Issue[] = [];
  doc.paragraphs.forEach((label, at) => {
    if (!/^Kính (gửi|trình)\s*:$/u.test(label.resolved.text.trim())) return;
    const lines: CheckParagraph[] = [];
    for (const p of doc.paragraphs.slice(at + 1)) {
      const t = p.resolved.text.trim();
      if (t === "") continue;
      if (p.inTable !== label.inTable || !/^[-–—]/u.test(t) || /^[-–—]\s*(Căn cứ|Xét|Theo)(?![\p{L}])/u.test(t)) break;
      lines.push(p);
    }
    if (lines.length < 2) return;
    for (const p of lines) {
      const text = p.resolved.text.trim();
      if (/(?<![;.,:]);$/u.test(text)) continue;
      const tail = text.slice(-30);
      issues.push(paragraphIssue(p, { ruleId: "header.kinhGui.punctuation", severity: "error", message: 'Sau mỗi nơi nhận ở "Kính gửi", "Kính trình" có dấu chấm phẩy (;).', reference: REF_RECIPIENT_MARK, actual: text.slice(-1), expected: ";", fix: { kind: "edits", index: p.index, edits: [{ find: tail, replacement: `${tail.replace(/[;.,:]+$/u, "")};` }], label: "Kết thúc nơi nhận bằng dấu chấm phẩy" } }));
    }
  });
  return issues;
}

/** Khối đầu: tiêu đề, cơ quan ban hành và dấu *, số và ký hiệu, ngày tháng, "Kính gửi". */
function checkHeader(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const issues: Issue[] = [];
  const title = profile.elements.tieuDe;
  const issuer = profile.elements.coQuanBanHanh;
  const kinhGui = profile.elements.kinhGuiTu;
  const date = profile.elements.diaDanhNgayThang;

  for (const p of doc.paragraphs) {
    if (!p.inTable || p.resolved.text.trim() === "") continue;
    const text = p.resolved.text.trim();
    issues.push(...checkTitleParagraph(p, profile.identifyingTitle, "header.tieuDe", "Tiêu đề", title.sizePt, title.source));
    if (matchTitle(text, TIEU_NGU) !== "no") {
      issues.push(paragraphIssue(p, { ruleId: "header.tieuNguChinhQuyen", severity: "error", message: "Văn bản của Đảng không dùng tiêu ngữ \"Độc lập - Tự do - Hạnh phúc\" của Chính quyền.", reference: HEADER_MARKS.source, actual: text }));
    }
    issues.push(...checkSo(p, profile.elements.soKyHieu.source));
    const vv = /^V\/v(\s*:)?/iu.exec(text);
    if (vv) {
      issues.push(paragraphIssue(p, { ruleId: "header.vv.prefix", severity: "warning", message: 'Trích yếu công văn của Đảng ghi "về việc …", không dùng "V/v".', reference: REF_SUBJECT, actual: vv[0], expected: "về việc", fix: { kind: "replace", index: p.index, find: vv[0], replacement: "về việc", label: 'Sửa "V/v" thành "về việc"' } }));
    }
    issues.push(...checkDate(p, date.source));
    const place = placeAdvice(DATE_PATTERN.exec(text)?.[1] ?? "");
    if (place) {
      const fix = place.expected === undefined ? undefined : replaceFix(p, `${place.expected}, ${text.slice(text.indexOf(",") + 1).trim()}`, `Ghi địa danh "${place.expected}"`);
      issues.push(paragraphIssue(p, { ruleId: "header.place", severity: "warning", message: place.message, reference: REF_PLACE, actual: text.split(",")[0], expected: place.expected, fix }));
    }
    if (DATE_PATTERN.test(text) && p.resolved.italic !== true) {
      issues.push(paragraphIssue(p, { ruleId: "header.date.italic", severity: "error", message: "Địa danh và ngày tháng phải in nghiêng.", reference: date.source, fix: fontFix(p, { italic: true }, "In nghiêng ngày tháng") }));
    }
    if (/^Kính (gửi|trình)\s*:$/.test(text) && p.resolved.italic !== true) {
      issues.push(paragraphIssue(p, { ruleId: "header.kinhGui.italic", severity: "error", message: `Từ "${text.replace(/:$/, "")}" phải in nghiêng.`, reference: kinhGui.source, fix: fontFix(p, { italic: true }, `In nghiêng "${text}"`) }));
    }
  }

  // Cơ quan ban hành: ô trái cùng hàng với tiêu đề; dòng ngay trước dấu * là tên cơ quan ban hành.
  const cells = tableCells(doc);
  for (const [key, cell] of cells) {
    if (!cell.some((p) => matchTitle(p.resolved.text, profile.identifyingTitle) !== "no")) continue;
    const left = siblingCell(cells, key);
    if (!left) {
      // Ô trái có nhưng trống: thiếu cả tên cơ quan ban hành lẫn dấu *.
      const [table, row, col] = key.split(":").map(Number);
      const empty = doc.paragraphs.find((p) => p.table && p.table.index === table && p.table.row === row && p.table.col !== col);
      if (empty) {
        issues.push(paragraphIssue(empty, { ruleId: "header.coQuanBanHanh.missing", severity: "error", message: `Ô bên trái tiêu đề trống: phải có tên cơ quan ban hành (in hoa, đậm) và dấu ${HEADER_MARKS.agencyStar} ngay dưới.`, reference: issuer.source }));
      }
      continue;
    }
    const star = left.findIndex((p) => p.resolved.text.trim() === HEADER_MARKS.agencyStar);
    if (star < 0) {
      issues.push(paragraphIssue(left[0], { ruleId: "header.star", severity: "warning", message: `Dưới tên cơ quan ban hành phải có dấu ${HEADER_MARKS.agencyStar}.`, reference: HEADER_MARKS.source, fix: { kind: "insertAfter", index: left[left.length - 1].index, text: HEADER_MARKS.agencyStar, align: "center", sizePt: issuer.sizePt.min, label: `Thêm dấu ${HEADER_MARKS.agencyStar} dưới tên cơ quan` } }));
      continue;
    }
    if (star === 0) continue;
    const upper = upperLineAdvice(left.slice(0, star).map((p) => p.resolved.text));
    if (upper) {
      const line = left[upper.line];
      issues.push(paragraphIssue(line, { ruleId: "header.coQuanCapTren", severity: upper.expected === undefined ? "warning" : "error", message: upper.message, reference: REF_UPPER_LINE, actual: line.resolved.text.trim(), expected: upper.expected, ...(upper.expected === undefined ? {} : { fix: replaceFix(line, upper.expected, `Ghi "${upper.expected}"`) }) }));
    }
    const name = left[star - 1];
    const nameText = name.resolved.text.trim();
    if (nameText !== nameText.toUpperCase()) {
      issues.push(paragraphIssue(name, { ruleId: "header.coQuanBanHanh.upper", severity: "error", message: "Tên cơ quan ban hành phải in hoa.", reference: issuer.source, actual: nameText, expected: nameText.toUpperCase(), fix: replaceFix(name, nameText.toUpperCase(), "In hoa tên cơ quan ban hành") }));
    }
    if (name.resolved.bold !== true) {
      issues.push(paragraphIssue(name, { ruleId: "header.coQuanBanHanh.bold", severity: "error", message: "Tên cơ quan ban hành phải in đậm.", reference: issuer.source, fix: fontFix(name, { bold: true }, "In đậm tên cơ quan ban hành") }));
    }
    if (!inRange(name.resolved.sizePt, issuer.sizePt)) {
      issues.push(paragraphIssue(name, { ruleId: "header.coQuanBanHanh.size", severity: "error", message: `Tên cơ quan ban hành cỡ ${name.resolved.sizePt} pt; phải ${issuer.sizePt.min} pt.`, reference: issuer.source, fix: sizeFix(name, issuer.sizePt) }));
    }
  }
  return issues;
}

/** Thể loại, trích yếu và dòng 5 dấu gạch nối dưới trích yếu (văn bản có tên thể loại); công văn không có phần này. */
function checkTitleBlock(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const issues: Issue[] = [];
  const body = doc.paragraphs.filter((p) => !p.inTable && p.resolved.text.trim() !== "");
  const theLoai = profile.elements.theLoai;
  const trichYeu = profile.elements.trichYeu;
  const isCandidate = (p: CheckParagraph): boolean => {
    const text = p.resolved.text.trim();
    return p.resolved.align === "center" && text.length >= 3 && text === text.toUpperCase() && text !== text.toLowerCase() && !/^-+$/.test(text);
  };
  let at = body.slice(0, FIRST_TITLE_PARAGRAPHS).findIndex(isCandidate);
  if (at < 0) return issues;
  // Văn bản đại hội có dòng tên đại hội (in hoa, giữa) ngay trên thể loại: thể loại là dòng kế tiếp.
  while (CONGRESS_NAME.test(body[at].resolved.text.trim()) && body[at + 1] && isCandidate(body[at + 1])) at += 1;
  const type = body[at];
  if (!inRange(type.resolved.sizePt, theLoai.sizePt)) {
    issues.push(paragraphIssue(type, { ruleId: "title.theLoai.size", severity: "error", message: `Thể loại cỡ ${type.resolved.sizePt} pt; phải từ ${theLoai.sizePt.min} đến ${theLoai.sizePt.max} pt.`, reference: theLoai.source, fix: sizeFix(type, theLoai.sizePt) }));
  }
  if (type.resolved.bold !== true) {
    issues.push(paragraphIssue(type, { ruleId: "title.theLoai.bold", severity: "error", message: "Thể loại phải in đậm.", reference: theLoai.source, fix: fontFix(type, { bold: true }, "In đậm thể loại") }));
  }
  const subject = body[at + 1];
  if (!subject) return issues;
  if (subject.resolved.bold !== true) {
    issues.push(paragraphIssue(subject, { ruleId: "title.trichYeu.bold", severity: "error", message: "Trích yếu nội dung phải in đậm.", reference: trichYeu.source, fix: fontFix(subject, { bold: true }, "In đậm trích yếu") }));
  }
  if (!inRange(subject.resolved.sizePt, trichYeu.sizePt)) {
    issues.push(paragraphIssue(subject, { ruleId: "title.trichYeu.size", severity: "error", message: `Trích yếu cỡ ${subject.resolved.sizePt} pt; phải từ ${trichYeu.sizePt.min} đến ${trichYeu.sizePt.max} pt.`, reference: trichYeu.source, fix: sizeFix(subject, trichYeu.sizePt) }));
  }
  const dashes = body[at + 2];
  const wanted = "-".repeat(HEADER_MARKS.trichYeuDashCount);
  if (!dashes || !/^-+$/.test(dashes.resolved.text.trim())) {
    issues.push(paragraphIssue(subject, { ruleId: "title.dashes.missing", severity: "error", message: `Dưới trích yếu phải có dòng ${HEADER_MARKS.trichYeuDashCount} dấu gạch nối (${wanted}).`, reference: HEADER_MARKS.source, fix: { kind: "insertAfter", index: subject.index, text: wanted, align: "center", sizePt: trichYeu.sizePt.min, label: `Thêm dòng ${HEADER_MARKS.trichYeuDashCount} dấu gạch nối` } }));
  } else if (dashes.resolved.text.trim() !== wanted) {
    issues.push(paragraphIssue(dashes, { ruleId: "title.dashes.count", severity: "error", message: `Dòng gạch nối dưới trích yếu phải đúng ${HEADER_MARKS.trichYeuDashCount} dấu.`, reference: HEADER_MARKS.source, actual: dashes.resolved.text.trim(), expected: wanted, fix: replaceFix(dashes, wanted, `Đặt ${HEADER_MARKS.trichYeuDashCount} dấu gạch nối`) }));
  }
  return issues;
}

/** Danh sách "Nơi nhận": gạch đầu dòng, ";" cuối mục, "." cuối mục cuối, cỡ chữ; dòng sau mục cuối (ký hiệu người soạn) bỏ qua. */
function checkRecipients(items: CheckParagraph[], profile: StandardProfile): Issue[] {
  const issues: Issue[] = [];
  const rule = profile.elements.noiNhanDanhSach;
  const lastDash = items.map((item) => item.resolved.text.trim().startsWith("-")).lastIndexOf(true);
  items.forEach((item, i) => {
    if (lastDash >= 0 && i > lastDash) return;
    const text = item.resolved.text.trim();
    const last = i === lastDash;
    const wanted = last ? "." : ";";
    if (!text.endsWith(wanted)) {
      issues.push(
        paragraphIssue(item, {
          ruleId: "footer.noiNhan.punctuation",
          severity: "error",
          message: last ? "Mục cuối của nơi nhận phải kết thúc bằng dấu chấm." : "Mỗi mục của nơi nhận phải kết thúc bằng dấu chấm phẩy.",
          reference: rule.source,
          actual: text.slice(-1),
          expected: wanted,
          fix: replaceFix(item, `${text.replace(/[;.,]+$/, "")}${wanted}`, last ? "Thêm dấu chấm cuối mục" : "Thêm dấu chấm phẩy cuối mục"),
        }),
      );
    }
    if (!text.startsWith("-")) {
      issues.push(paragraphIssue(item, { ruleId: "footer.noiNhan.dash", severity: "warning", message: "Mỗi mục của nơi nhận bắt đầu bằng dấu gạch ngang.", reference: rule.source, fix: replaceFix(item, `- ${text}`, "Thêm gạch đầu dòng") }));
    }
    if (!inRange(item.resolved.sizePt, rule.sizePt)) {
      issues.push(paragraphIssue(item, { ruleId: "footer.noiNhan.size", severity: "error", message: `Danh sách nơi nhận cỡ ${item.resolved.sizePt} pt; phải ${rule.sizePt.min} pt.`, reference: rule.source, fix: sizeFix(item, rule.sizePt) }));
    }
  });
  return issues;
}

/** Tên cơ quan ban hành: các dòng trên dấu * ở ô trái khối đầu, bỏ dòng cơ quan cấp trên. */
function issuerName(cells: Map<string, CheckParagraph[]>): string {
  for (const cell of cells.values()) {
    const texts = cell.map((p) => p.resolved.text.trim());
    const star = texts.indexOf(HEADER_MARKS.agencyStar);
    if (star > 0) return texts.slice(star > 1 ? 1 : 0, star).join(" ");
  }
  return "";
}

/** Quyền hạn ký đúng với cơ quan ban hành (thay mặt, ký thay) và chức vụ không ghi kèm tên cơ quan. */
function checkAuthority(lines: CheckParagraph[], issuer: string): Issue[] {
  const first = lines[0];
  const text = first.resolved.text.trim();
  const authority = authorityAdvice(text, issuer);
  if (authority) {
    // Chi bộ có phó bí thư ký: dòng đầu chắc chắn là "T/M CHI BỘ" (I.7.1.1.a), nên sửa được.
    const chiBo = /^CHI\s+BỘ/iu.test(issuer.trim()) && /^(K\/T|KT\.?)\s+/u.test(text) && /^PHÓ\s+BÍ\s+THƯ$/u.test(lines[1]?.resolved.text.trim() ?? "");
    const fix = chiBo ? replaceFix(first, "T/M CHI BỘ", 'Sửa thành "T/M CHI BỘ"') : undefined;
    return [paragraphIssue(first, { ruleId: "footer.quyenHan.thayMat", severity: "error", message: authority.message, reference: REF_AUTHORITY, actual: text, ...(fix ? { expected: "T/M CHI BỘ", fix } : {}) })];
  }
  // Có quyền hạn ở dòng đầu thì dòng thứ hai cũng là chức vụ; các dòng sau có thể là chức danh thứ hai.
  return lines.slice(0, Math.min(lines.length - 1, AUTHORITY_ABBR.test(text) ? 2 : 1)).flatMap((line) => {
    const advice = positionAdvice(line.resolved.text, issuer);
    if (!advice?.expected) return [];
    return [paragraphIssue(line, { ruleId: "footer.chucVu.agency", severity: "warning", message: advice.message, reference: REF_POSITION, actual: line.resolved.text.trim(), expected: advice.expected, fix: replaceFix(line, advice.expected, `Chỉ ghi "${advice.expected}"`) })];
  });
}

/** Ô chữ ký: quyền hạn, chức vụ (in hoa, không đậm), họ tên người ký. */
function checkSignature(lines: CheckParagraph[], profile: StandardProfile, issuer: string): Issue[] {
  const issues: Issue[] = checkAuthority(lines, issuer);
  const wrongCollective = issues.some((issue) => issue.ruleId === "footer.quyenHan.thayMat");
  const chucVu = profile.elements.chucVu;
  const quyenHan = profile.elements.quyenHan;
  const hoTen = profile.elements.hoTen;
  const name = lines[lines.length - 1];

  lines.slice(0, -1).forEach((line, i) => {
    const text = line.resolved.text.trim();
    if (text !== text.toUpperCase()) {
      issues.push(paragraphIssue(line, { ruleId: "footer.chucVu.upper", severity: "error", message: "Chức vụ của người ký phải in hoa.", reference: chucVu.source, actual: text, expected: text.toUpperCase(), fix: replaceFix(line, text.toUpperCase(), "In hoa chức vụ") }));
    }
    // Dòng đầu có quyền hạn thì quyền hạn đậm, chức vụ không đậm: không so đậm theo cả đoạn.
    const hasAuthority = i === 0 && AUTHORITY_ANY.test(text);
    const rule = hasAuthority ? quyenHan : chucVu;
    if (!hasAuthority && line.resolved.bold === true) {
      issues.push(paragraphIssue(line, { ruleId: "footer.chucVu.bold", severity: "error", message: "Chức vụ của người ký không in đậm.", reference: chucVu.source, fix: fontFix(line, { bold: false }, "Bỏ in đậm chức vụ") }));
    }
    if (!inRange(line.resolved.sizePt, rule.sizePt)) {
      issues.push(paragraphIssue(line, { ruleId: "footer.chucVu.size", severity: "error", message: `Chức vụ cỡ ${line.resolved.sizePt} pt; phải ${rule.sizePt.min} pt.`, reference: rule.source, fix: sizeFix(line, rule.sizePt) }));
    }
    if (i !== 0) return;
    const gov = /^(TM|KT|TL)\.?(?=\s)/.exec(text);
    // Sai cả quyền hạn (phó bí thư "KT.") thì đổi sang "K/T" vẫn sai: chỉ báo lỗi thay mặt tập thể.
    if (gov && wrongCollective) return;
    if (gov) {
      const wanted = AUTHORITY_GOV[gov[1]];
      issues.push(paragraphIssue(line, { ruleId: "footer.quyenHan.format", severity: "error", message: `Quyền hạn "${gov[0]}" phải viết "${wanted}" theo cách của Đảng.`, reference: quyenHan.source, actual: gov[0], expected: wanted, fix: replaceFix(line, `${wanted}${text.slice(gov[0].length)}`, "Sửa cách viết quyền hạn") }));
    } else if (/^TUQ\.?(?=\s)/.test(text)) {
      issues.push(paragraphIssue(line, { ruleId: "footer.quyenHan.format", severity: "error", message: "Chuẩn Đảng không có quyền hạn \"TUQ.\"; dùng T/M, K/T, T/L hoặc Q.", reference: quyenHan.source, actual: text.split(/\s/)[0] }));
    }
  });

  const nameText = name.resolved.text.trim();
  const academic = findAcademicTitle(nameText);
  if (academic) {
    issues.push(paragraphIssue(name, { ruleId: "footer.hoTen.hocHam", severity: "error", message: `Họ tên người ký có "${academic}"; chỉ ghi họ và tên, không ghi học hàm, học vị.`, reference: hoTen.source, actual: academic, ...(stripAcademicTitles(nameText) === "" ? {} : { fix: replaceFix(name, stripAcademicTitles(nameText), "Bỏ học hàm, học vị") }) }));
  }
  if (nameText.length >= 3 && nameText === nameText.toUpperCase() && nameText !== nameText.toLowerCase()) {
    issues.push(paragraphIssue(name, { ruleId: "footer.hoTen.case", severity: "error", message: "Họ và tên người ký phải in thường (viết hoa chữ cái đầu).", reference: hoTen.source, actual: nameText, fix: replaceFix(name, toTitleCase(nameText), "Viết hoa chữ cái đầu họ tên") }));
  }
  if (name.resolved.bold !== true) {
    issues.push(paragraphIssue(name, { ruleId: "footer.hoTen.bold", severity: "error", message: "Họ và tên người ký phải in đậm.", reference: hoTen.source, fix: fontFix(name, { bold: true }, "In đậm họ tên") }));
  }
  return issues;
}

/** Khối cuối: "Nơi nhận" gạch chân và danh sách, quyền hạn, chức vụ, họ tên người ký. */
function checkFooter(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const issues: Issue[] = [];
  const cells = tableCells(doc);
  const issuer = issuerName(cells);
  const noiNhanTu = profile.elements.noiNhanTu;

  for (const [key, cell] of cells) {
    const headingAt = cell.findIndex((p) => /^nơi nhận\s*:$/i.test(p.resolved.text.trim()));
    if (headingAt < 0) continue;
    const heading = cell[headingAt];
    const r = heading.resolved;
    if (r.underline !== true || r.bold === true || r.italic === true || !inRange(r.sizePt, noiNhanTu.sizePt)) {
      issues.push(
        paragraphIssue(heading, {
          ruleId: "footer.noiNhan.format",
          severity: "error",
          message: `Từ "Nơi nhận" phải gạch chân, không đậm, không nghiêng, cỡ ${noiNhanTu.sizePt.min} pt.`,
          reference: noiNhanTu.source,
          fix: fontFix(heading, { underline: true, bold: false, italic: false, sizePt: noiNhanTu.sizePt.min }, "Đặt định dạng cho \"Nơi nhận\""),
        }),
      );
    }
    issues.push(...checkRecipients(cell.slice(headingAt + 1), profile));

    const signCell = siblingCell(cells, key);
    if (!signCell) continue;
    const confirm = /^Xác nhận chữ ký/.test(signCell[signCell.length - 1].resolved.text.trim());
    const lines = confirm ? signCell.slice(0, -1) : signCell;
    if (lines.length >= 2) issues.push(...checkSignature(lines, profile, issuer));
  }
  return issues;
}

/** Tờ trình ghi "Kính trình", không ghi "Kính gửi" (HD 05, Phần II, Mục I, tiểu mục 9.2.4). */
function checkSubmissionHeading(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const found = locateComponents(doc, profile);
  const label = found.kinhGui;
  if (!label || docTypeOf(found.typeTitle, profile)?.id !== "to-trinh") return [];
  const wrong = /^\s*(Kính\s+gửi)/u.exec(label.resolved.text)?.[1];
  if (wrong === undefined) return [];
  const expected = wrong === wrong.toUpperCase() ? "KÍNH TRÌNH" : "Kính trình";
  return [paragraphIssue(label, { ruleId: "header.kinhGui.toTrinh", severity: "error", message: 'Tờ trình của Đảng ghi "Kính trình", không ghi "Kính gửi".', reference: "HD 05, Phần II, Mục I, tiểu mục 9.2.4", actual: wrong, expected, fix: { kind: "edits", index: label.index, edits: [{ find: wrong, replacement: expected }], label: `Đổi thành "${expected}"` } })];
}

/** Quy tắc khối đầu, tiêu đề và khối cuối của chuẩn Đảng, dùng làm `extraRules` của engine. */
export function checkPartyHeaderFooter(doc: CheckDocument, profile: StandardProfile): Issue[] {
  return [...checkHeader(doc, profile), ...checkSubmissionHeading(doc, profile), ...checkRecipientMarks(doc), ...checkTitleBlock(doc, profile), ...checkFooter(doc, profile), ...checkPartyExtras(doc, profile)];
}
