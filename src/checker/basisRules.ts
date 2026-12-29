import type { StandardProfile } from "../standards/types";
import { paragraphIssue } from "./common";
import type { CheckDocument, CheckParagraph, Fix, Issue } from "./types";

/**
 * Căn cứ ban hành văn bản, cho mọi loại văn bản có phần căn cứ, cả hai chuẩn:
 * - Nghị định 30 (Phụ lục I, II.6): chữ in thường, cỡ 13 đến 14; mỗi căn cứ một dòng, cuối dòng ";", dòng cuối ".";
 *   không có gạch đầu dòng. Kiểu chữ tách theo vị trí của khối căn cứ:
 *     · căn cứ ban hành của nghị quyết, quyết định (nằm trên dòng chốt "QUYẾT ĐỊNH:", "QUYẾT NGHỊ:"…): chữ nghiêng;
 *     · căn cứ ở văn bản có tên loại và trích yếu khác như báo cáo, tờ trình, kế hoạch (nằm ngay dưới tên loại, trích yếu):
 *       chữ đứng như nội dung. Công văn không có phần căn cứ.
 * - Hướng dẫn 05 (6.2.3 và 6.2.2): dưới tên loại và trích yếu; trước mỗi căn cứ một dấu gạch ngang "-", sau mỗi căn cứ
 *   ";", căn cứ cuối "."; chữ đứng như phần nội dung.
 * Khối căn cứ là các dòng "Căn cứ…", "Xét đề nghị…", "Theo đề nghị…" liền nhau, nằm ngay trên dòng chốt ("QUYẾT ĐỊNH:",
 * "QUYẾT NGHỊ:"…) hoặc ngay dưới tên loại, trích yếu (công văn không có phần căn cứ nên không xét).
 */

/** Không dùng `\b`: chữ có dấu không được coi là ký tự chữ trong JavaScript. */
export const BASIS_LINE = /^[-–—]?\s*(Căn cứ|Xét đề nghị|Theo đề nghị|Xét|Theo)(?=\s|$)/u;
const BASIS_FIRST = /^[-–—]?\s*Căn cứ(?=\s|$)/u;
// Quyết định, nghị quyết gõ thiếu ":" vẫn là dòng chốt; nếu không nhận thì căn cứ bị coi là phải để chữ đứng.
const VERDICT = /^(QUYẾT\s+(ĐỊNH|NGHỊ)\s*:?|(KẾT\s+LUẬN|CHỈ\s+THỊ|QUY\s+ĐỊNH)\s*:)\s*$/u;
/** Chỉ nghị quyết, quyết định có căn cứ in nghiêng (người dùng chốt 22/12/2026); dòng chốt khác thì căn cứ chữ đứng. */
const ITALIC_VERDICT = /^QUYẾT\s+(ĐỊNH|NGHỊ)\s*:?\s*$/u;
const KINH = /^(Kính\s+(gửi|trình)|[-–—+•]\s)/u;
const DASH = /^[-–—]\s*/u;
/** Chữ đầu, cuối đoạn dùng để thay mà không phải tìm cả đoạn dài (Word chỉ tìm được tối đa 255 ký tự). */
const EDGE_CHARS = 30;

const text = (p: CheckParagraph): string => p.resolved.text.trim();
const isUpper = (s: string): boolean => {
  const letters = s.replace(/[^\p{L}]/gu, "");
  return letters.length > 0 && letters === letters.toUpperCase();
};

/**
 * Vị trí của khối căn cứ:
 * - "verdict": ngay trên dòng "QUYẾT ĐỊNH:" hoặc "QUYẾT NGHỊ:", tức căn cứ ban hành của nghị quyết, quyết định;
 * - "title": ngay dưới tên loại, trích yếu, hoặc trên dòng chốt khác ("CHỈ THỊ:", "KẾT LUẬN:"…), của văn bản khác (báo cáo, tờ trình, kế hoạch…).
 */
export type BasisPlacement = "verdict" | "title";

export interface BasisBlock {
  placement: BasisPlacement;
  paragraphs: CheckParagraph[];
}

/** Các khối căn cứ của văn bản (mỗi khối là các đoạn liền nhau), không trùng nhau, kèm vị trí của khối. */
export function findBasisBlocksWithPlacement(doc: CheckDocument): BasisBlock[] {
  const body = doc.paragraphs.filter((p) => !p.inTable && text(p) !== "");
  const blocks: BasisBlock[] = [];
  const taken = new Set<number>();
  const push = (block: CheckParagraph[], placement: BasisPlacement): void => {
    // Dòng dẫn kết thúc bằng ":" ("Căn cứ tình hình thực tế, ... như sau:") là câu văn thân bài, không phải căn cứ.
    const trimmed = text(block[block.length - 1]).endsWith(":") ? block.slice(0, -1) : block;
    if (trimmed.length === 0 || trimmed.some((p) => taken.has(p.index))) return;
    trimmed.forEach((p) => taken.add(p.index));
    blocks.push({ placement, paragraphs: trimmed });
  };

  // 1. Ngay trên dòng chốt của nghị quyết, quyết định.
  body.forEach((p, at) => {
    if (!VERDICT.test(text(p))) return;
    const block: CheckParagraph[] = [];
    for (let i = at - 1; i >= 0 && BASIS_LINE.test(text(body[i])); i -= 1) block.unshift(body[i]);
    if (block.length > 0) push(block, ITALIC_VERDICT.test(text(p)) ? "verdict" : "title");
  });

  // 2. Ngay dưới tên loại, trích yếu (và Kính gửi, Kính trình nếu có): trước khối chỉ có đoạn căn giữa và dòng Kính gửi.
  let sawTitle = false;
  for (let i = 0; i < body.length; i += 1) {
    const p = body[i];
    const t = text(p);
    if (BASIS_FIRST.test(t)) {
      if (!sawTitle) break;
      const block: CheckParagraph[] = [];
      for (let j = i; j < body.length && BASIS_LINE.test(text(body[j])); j += 1) block.push(body[j]);
      push(block, "title");
      break;
    }
    const centered = p.resolved.align === "center";
    if (centered && isUpper(t)) sawTitle = true;
    if (!centered && !KINH.test(t)) break;
  }
  return blocks;
}

/** Các khối căn cứ của văn bản (mỗi khối là các đoạn liền nhau), không trùng nhau. */
export function findBasisBlocks(doc: CheckDocument): CheckParagraph[][] {
  return findBasisBlocksWithPlacement(doc).map((block) => block.paragraphs);
}

export interface BasisRule {
  /** Có gạch đầu dòng "-" trước mỗi căn cứ (Đảng) hay không (Chính quyền). */
  dash: boolean;
  italic: boolean;
  sizePt: { min: number; max: number };
  source: string;
}

/**
 * Quy tắc căn cứ theo chuẩn và vị trí khối căn cứ. Chuẩn Chính quyền: chỉ căn cứ ban hành của nghị quyết, quyết định
 * (khối "verdict") in nghiêng; căn cứ dưới tên loại, trích yếu của báo cáo, tờ trình… ("title") chữ đứng. Vế sau là quy ước theo
 * yêu cầu người dùng: Mục II.6.a ghi căn cứ ban hành in nghiêng, không phân biệt loại văn bản, nên chỉ là cảnh báo.
 */
export function basisRuleOf(profile: StandardProfile, placement: BasisPlacement = "verdict"): BasisRule {
  if (profile.headerKind === "dang") {
    return { dash: true, italic: false, sizePt: profile.elements.noiDung.sizePt, source: "Hướng dẫn 05-HD/VPTW, mục 6.2.3 (căn cứ ban hành) và 6.2.2 (nội dung)" };
  }
  const canCu = profile.elements.canCu;
  if (placement === "title") {
    return { dash: false, italic: false, sizePt: canCu.sizePt, source: `Quy ước của add-in theo yêu cầu người dùng; ${canCu.source} ghi căn cứ ban hành in nghiêng, không phân biệt loại văn bản` };
  }
  return { dash: false, italic: true, sizePt: canCu.sizePt, source: canCu.source };
}

function endingFix(p: CheckParagraph, ending: string, label: string): Fix {
  const tail = text(p).slice(-EDGE_CHARS);
  return { kind: "replace", index: p.index, find: tail, replacement: `${tail.replace(/[;.,:]+$/u, "")}${ending}`, label };
}

function dashFix(p: CheckParagraph, dash: boolean): Fix {
  const head = text(p).slice(0, EDGE_CHARS);
  const bare = head.replace(DASH, "");
  return { kind: "replace", index: p.index, find: head, replacement: dash ? `- ${bare}` : bare, label: dash ? "Thêm gạch đầu dòng trước căn cứ" : "Bỏ gạch đầu dòng trước căn cứ" };
}

/** Kiểm tra từng khối căn cứ: gạch đầu dòng, kiểu chữ, cỡ chữ, dấu cuối mỗi căn cứ. */
export function checkBasisBlocks(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const issues: Issue[] = [];
  for (const { placement, paragraphs: block } of findBasisBlocksWithPlacement(doc)) {
    const rule = basisRuleOf(profile, placement);
    block.forEach((p, i) => {
      const t = text(p);
      const last = i === block.length - 1;
      if (DASH.test(t) !== rule.dash) {
        issues.push(paragraphIssue(p, { ruleId: "basis.dash", severity: "error", message: rule.dash ? "Trước mỗi căn cứ có một dấu gạch ngang (-)." : "Căn cứ ban hành không có gạch đầu dòng.", reference: rule.source, fix: dashFix(p, rule.dash) }));
      }
      if (rule.italic && p.resolved.italic !== true) {
        issues.push(paragraphIssue(p, { ruleId: "basis.italic", severity: "error", message: "Căn cứ ban hành của nghị quyết, quyết định phải in nghiêng.", reference: rule.source, fix: { kind: "font", index: p.index, italic: true, label: "In nghiêng căn cứ" } }));
      }
      if (!rule.italic && p.resolved.italic === true) {
        issues.push(paragraphIssue(p, { ruleId: "basis.upright", severity: profile.headerKind === "dang" ? "error" : "warning", message: profile.headerKind === "dang" ? "Căn cứ ban hành trình bày chữ đứng như nội dung văn bản, không in nghiêng." : "Căn cứ dưới tên loại và trích yếu (báo cáo, tờ trình, kế hoạch…) trình bày chữ đứng như nội dung, không in nghiêng; chỉ căn cứ ban hành của nghị quyết, quyết định in nghiêng.", reference: rule.source, fix: { kind: "font", index: p.index, italic: false, label: "Bỏ in nghiêng căn cứ" } }));
      }
      const size = p.resolved.sizePt;
      if (size !== undefined && (size < rule.sizePt.min || size > rule.sizePt.max)) {
        const fixed = Math.min(rule.sizePt.max, Math.max(rule.sizePt.min, size));
        issues.push(paragraphIssue(p, { ruleId: "basis.size", severity: "error", message: `Căn cứ cỡ ${size} pt; phải từ ${rule.sizePt.min} đến ${rule.sizePt.max} pt.`, reference: rule.source, fix: { kind: "font", index: p.index, sizePt: fixed, label: `Đặt cỡ chữ ${fixed} pt` } }));
      }
      const wanted = last ? "." : ";";
      if (!t.endsWith(wanted) || /[;.,:]{2,}$/u.test(t)) {
        issues.push(
          paragraphIssue(p, {
            ruleId: "basis.punctuation",
            severity: "error",
            message: last ? "Căn cứ cuối cùng kết thúc bằng dấu chấm (.)." : "Mỗi căn cứ kết thúc bằng dấu chấm phẩy (;).",
            reference: rule.source,
            actual: t.slice(-1),
            expected: wanted,
            fix: endingFix(p, wanted, last ? "Kết thúc căn cứ cuối bằng dấu chấm" : "Kết thúc căn cứ bằng dấu chấm phẩy"),
          }),
        );
      }
    });
  }
  return issues;
}
