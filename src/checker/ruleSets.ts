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
import { checkTableWidth } from "./tableRules";
import { checkBasisOrder } from "./basisOrderRules";
import { checkFirstCitations, checkRepeatedCitations } from "./citationRules";
import { checkSignatureKeepWithBody } from "./layoutRules";
import { checkPointLabels } from "./pointLabels";
import { checkUrgencyMarks } from "./urgencyRules";

/** Các bộ quy tắc khối đầu và khối cuối theo kiểu khối của chuẩn (`headerKind`), kèm phát hiện tiêu đề của chuẩn khác. */
export function headerFooterRules(profile: StandardProfile): Rule[] {
  return profile.headerKind === "quocHieu" ? [checkNd30HeaderFooter, checkKinhGuiList, checkNd30Basis, checkNd30Structure, checkUrgencyMarks, checkMixedStandards, checkCapitalization, checkPointLabels] : [checkPartyHeaderFooter, checkBasisBlocks, checkPartyStructure, checkUrgencyMarks, checkMixedStandards, checkCapitalization, checkPointLabels];
}

/**
 * Quy tắc gợi ý về nội dung và cách trình bày, chạy cùng bộ quy tắc thể thức khi "Kiểm tra văn bản" và "Sửa nhanh": số hiệu
 * bị Word ngắt dòng, viện dẫn lại văn bản vẫn ghi đầy đủ, chữ ký rơi một mình sang trang sau, thứ tự căn cứ (chuẩn Chính
 * quyền). Tất cả là cảnh báo, không phải lỗi thể thức của chuẩn nên tách khỏi `headerFooterRules`.
 */
export function advisoryRules(profile: StandardProfile): Rule[] {
  const common = [checkNoBreakSoHieu, checkSignatureKeepWithBody, checkPersonLists, checkTableWidth];
  return profile.headerKind === "quocHieu" ? [...common, checkFirstCitations, checkRepeatedCitations, checkBasisOrder, checkEndMark] : common;
}

/** Mọi quy tắc của chuẩn: thể thức khối đầu, khối cuối cùng các quy tắc gợi ý. */
export function allRules(profile: StandardProfile): Rule[] {
  return [...headerFooterRules(profile), ...advisoryRules(profile)];
}
