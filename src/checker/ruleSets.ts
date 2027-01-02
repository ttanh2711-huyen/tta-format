import { checkPartyHeaderFooter } from "../standards/hd05/checks";
import { checkPartyStructure } from "../standards/hd05/structureChecks";
import { checkNd30HeaderFooter } from "../standards/nd30/checks";
import { checkNd30Basis } from "../standards/nd30/decisionChecks";
import { checkNd30Structure } from "../standards/nd30/structureChecks";
import type { StandardProfile } from "../standards/types";
import type { Rule } from "./engine";
import { checkBasisBlocks } from "./basisRules";
import { checkCapitalization } from "./capitalization";
import { checkMixedStandards } from "./mixedStandards";
import { checkNoBreakSoHieu } from "./noBreakRules";
import { checkEndMark, checkKinhGuiList, checkPersonLists } from "./punctuationRules";
import { checkAppendices } from "./appendixRules";
import { checkHeadings } from "./headingRules";
import { checkHeaderLines } from "./lineRules";
import { checkTitleMarks } from "./titleMarks";
import { checkTextColor } from "./colorRules";
import { checkRepeatedHeader } from "./tableLayout";
import { checkTableWidth } from "./tableRules";
import { checkBasisOrder } from "./basisOrderRules";
import { checkAbbreviations } from "./abbreviationRules";
import { checkCitationSymbols, checkFirstCitations, checkRepeatedCitations } from "./citationRules";
import { checkSignatureKeepWithBody } from "./layoutRules";
import { checkPointLabels } from "./pointLabels";
import { checkUrgencyMarks } from "./urgencyRules";
import { checkMissingComponents, checkPageNumber } from "./componentRules";
import { checkComponentLook } from "./componentLook";
import { checkBodyLook } from "./bodyLook";
import { checkImpossibleDates, checkMissingAppendix, checkNumberSequence, checkSpaces, checkToneStyle, oldNamesRule, type OldName } from "./contentRules";
import { checkPlaceholders } from "./placeholderRules";
import { basisLibraryRule } from "./basisLibraryRules";
import { checkCutoff, checkProseTotals, checkTotals, checkUnits } from "./numberRules";
import { checkTaskTables } from "./taskRules";
import { checkSpelling } from "./spellRules";
import type { LegalBasis } from "../settings/canCu";
import { isoDay } from "../settings/ngay";

/** Các bộ quy tắc khối đầu và khối cuối theo kiểu khối của chuẩn (`headerKind`), kèm phát hiện tiêu đề của chuẩn khác. */
export function headerFooterRules(profile: StandardProfile): Rule[] {
  return profile.headerKind === "quocHieu" ? [checkNd30HeaderFooter, checkComponentLook, checkBodyLook, checkKinhGuiList, checkNd30Basis, checkNd30Structure, checkHeadings, checkTitleMarks, checkHeaderLines, checkUrgencyMarks, checkMixedStandards, checkCapitalization, checkPointLabels] : [checkPartyHeaderFooter, checkComponentLook, checkBodyLook, checkBasisBlocks, checkPartyStructure, checkHeadings, checkTitleMarks, checkHeaderLines, checkUrgencyMarks, checkMixedStandards, checkCapitalization, checkPointLabels];
}

/**
 * Quy tắc gợi ý về nội dung và cách trình bày, chạy cùng bộ quy tắc thể thức khi "Kiểm tra văn bản" và "Sửa nhanh": số hiệu
 * bị Word ngắt dòng, viện dẫn lại văn bản vẫn ghi đầy đủ, chữ ký rơi một mình sang trang sau, thứ tự căn cứ (chuẩn Chính
 * quyền). Tất cả là cảnh báo, không phải lỗi thể thức của chuẩn nên tách khỏi `headerFooterRules`.
 */
export function advisoryRules(profile: StandardProfile): Rule[] {
  const common = [checkNoBreakSoHieu, checkSignatureKeepWithBody, checkPersonLists, checkTableWidth, checkRepeatedHeader, checkFirstCitations, checkRepeatedCitations];
  return profile.headerKind === "quocHieu" ? [...common, checkBasisOrder, checkEndMark] : [...common, checkCitationSymbols, checkAbbreviations];
}

/** Tuỳ chọn riêng của người dùng cho bộ kiểm tra. */
export interface RuleOptions {
  /** Tên cơ quan, địa danh cũ cần nhắc. */
  oldNames?: readonly OldName[];
  /** Kho căn cứ để đối chiếu căn cứ trong văn bản. */
  bases?: readonly LegalBasis[];
  /** Kiểu đặt dấu thanh đã chọn; bỏ trống thì theo kiểu dùng nhiều hơn trong văn bản. */
  toneStyle?: "old" | "new";
}

/** Thành phần còn thiếu và soát nội dung trước khi trình, dùng cho cả hai chuẩn. */
export function reviewRules(options: RuleOptions = {}): Rule[] {
  return [checkMissingComponents, checkPageNumber, checkTextColor, checkAppendices, checkPlaceholders, checkSpaces, checkImpossibleDates, checkNumberSequence, (doc, profile) => checkToneStyle(doc, profile, options.toneStyle), checkMissingAppendix, oldNamesRule(options.oldNames ?? []), checkTotals, checkUnits, checkCutoff, checkProseTotals, checkTaskTables, checkSpelling, basisLibraryRule(options.bases ?? [], isoDay(new Date()))];
}

/**
 * Cách sửa theo suy đoán, hoặc đổi số mà nội dung có thể đang nhắc tới: chỉ chạy khi người dùng bấm "Sửa" hoặc đã xem trước ở "Sửa tất cả"; "Sửa nhanh"
 * và "Chỉnh toàn bộ" bỏ qua.
 */
export const needsReview = (ruleId: string): boolean => ["font.legacy", "text.oldName", "text.tone", "header.place", "appendix.number", "page.number.appendix", "structure.heading.number", "structure.khoan.title", "structure.title.mark", "structure.title.line", "header.coQuanChuQuan.bold", "header.so.type", "footer.noiNhan.nhuTren", "footer.noiNhan.luu", "title.trichYeu.mark", "body.italic", "body.bold"].includes(ruleId) || ruleId.startsWith("spell.");

/** Mọi quy tắc của chuẩn: thể thức khối đầu, khối cuối, các quy tắc gợi ý, thành phần còn thiếu và soát nội dung. */
export function allRules(profile: StandardProfile, options: RuleOptions = {}): Rule[] {
  return [...headerFooterRules(profile), ...advisoryRules(profile), ...reviewRules(options)];
}
