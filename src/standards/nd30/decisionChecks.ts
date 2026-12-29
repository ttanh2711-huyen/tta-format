import { checkBasisBlocks, findBasisBlocksWithPlacement } from "../../checker/basisRules";
import { paragraphIssue } from "../../checker/common";
import type { CheckDocument, CheckParagraph, Issue } from "../../checker/types";
import type { StandardProfile } from "../types";

/**
 * Quy tắc phần căn cứ của chuẩn Chính quyền (T16): dòng chốt "QUYẾT ĐỊNH:", "QUYẾT NGHỊ:" in đậm; các căn cứ (trên dòng
 * chốt hoặc ngay dưới tên loại, trích yếu) theo Phụ lục I, II.6 (xem `checker/basisRules`).
 */

const VERDICT = /^QUYẾT\s+(ĐỊNH|NGHỊ)\s*:?$/;

const REF_LAW = "Phụ lục I, Phần I, Mục II.6.a: riêng Luật, Pháp lệnh không ghi số, ký hiệu, cơ quan ban hành";
const REF_DECISION = "Phụ lục III, Mẫu 1.2, 1.3 (quyết định)";
const REF_FORMS = "Phụ lục III, Mẫu 1.1–1.3 (nghị quyết, quyết định)";
/** Số hiệu của Luật, Pháp lệnh (của Quốc hội, Uỷ ban Thường vụ Quốc hội) đứng sau chữ "Luật", "Pháp lệnh"; số của nghị quyết, nghị định thì giữ. */
const LAW_SYMBOL = /(?<=(?:Luật|Bộ luật|Pháp lệnh)(?:(?!Nghị quyết|Nghị định|nghị quyết|;)[\s\S])*?)\s+(?:số:?\s*)?\d+\/(?:\d{4}\/)?(?:PL-)?(?:UBTVQH|QH)\d{1,2}/gu;
const PROPOSAL = /^Xét đề nghị(?=\s+của)/u;
const AS_ABOVE = /^([-–—]\s*)?Như trên(\s*[;,.])?$/iu;
const DUTY = /chịu trách nhiệm thi hành/iu;
const RULE_LINE = /^[-_─—*\s]+$/u;
const TYPE_TITLE = /^(QUYẾT\s+ĐỊNH|NGHỊ\s+QUYẾT)$/u;

const textOf = (p: CheckParagraph): string => p.resolved.text.trim();
const isUpper = (s: string): boolean => /\p{L}/u.test(s) && s === s.toUpperCase();

/** Số của Điều giao trách nhiệm thi hành (đoạn đó hoặc "Điều N" gần nhất phía trên); không chắc thì không trả về. */
function dutyArticle(body: CheckParagraph[]): number | undefined {
  for (let at = body.length - 1; at >= 0; at -= 1) {
    if (!DUTY.test(textOf(body[at]))) continue;
    for (let i = at; i >= 0; i -= 1) {
      const n = /^Điều\s+(\d+)/u.exec(textOf(body[i]));
      if (n) return Number(n[1]);
    }
    return undefined;
  }
  return undefined;
}

/** Căn cứ Luật, Pháp lệnh không ghi số hiệu; cách ghi và bố cục của nghị quyết, quyết định theo mẫu. */
function checkDecisionForm(doc: CheckDocument): Issue[] {
  const issues: Issue[] = [];
  const body = doc.paragraphs.filter((p) => !p.inTable && textOf(p) !== "");
  const blocks = findBasisBlocksWithPlacement(doc);

  for (const p of blocks.flatMap((block) => block.paragraphs)) {
    const symbols = textOf(p).match(LAW_SYMBOL);
    if (!symbols) continue;
    issues.push(
      paragraphIssue(p, {
        ruleId: "basis.law.symbol",
        severity: "error",
        message: "Căn cứ là Luật, Pháp lệnh thì không ghi số, ký hiệu.",
        reference: REF_LAW,
        actual: symbols.join(",").trim(),
        fix: { kind: "edits", index: p.index, edits: symbols.map((find) => ({ find, replacement: "" })), label: "Bỏ số, ký hiệu của Luật, Pháp lệnh" },
      }),
    );
  }

  // Dòng chốt: "QUYẾT ĐỊNH:" đứng sau căn cứ hoặc trước "Điều 1" (dòng tên loại "QUYẾT ĐỊNH" ở trên trích yếu thì không).
  const verdicts = body.flatMap((p, at) => {
    const found = /^QUYẾT\s+(ĐỊNH|NGHỊ)\s*(:?)$/u.exec(textOf(p));
    if (!found) return [];
    const real = found[2] === ":" || /^(Căn cứ|Xét|Theo đề nghị)/u.test(body[at - 1] ? textOf(body[at - 1]) : "") || /^Điều\s+1(?!\d)/u.test(body[at + 1] ? textOf(body[at + 1]) : "");
    return real ? [{ p, at, decision: found[1] === "ĐỊNH", colon: found[2] === ":" }] : [];
  });
  if (verdicts.length === 0) return issues;
  const [verdict] = verdicts;

  if (!verdict.colon) {
    const t = textOf(verdict.p);
    issues.push(paragraphIssue(verdict.p, { ruleId: "basis.verdict.colon", severity: "warning", message: `Sau "${t}" trên các Điều có dấu hai chấm (:).`, reference: REF_FORMS, actual: t, expected: `${t}:`, fix: { kind: "replace", index: verdict.p.index, find: t, replacement: `${t}:`, label: `Thêm dấu ":" sau "${t}"` } }));
  }

  const block = blocks.find((b) => b.placement === "verdict");
  const titled = body.slice(0, verdict.at).some((p) => TYPE_TITLE.test(textOf(p)));
  if (block && titled) {
    let at = body.indexOf(block.paragraphs[0]) - 1;
    while (at >= 0 && RULE_LINE.test(textOf(body[at]))) at -= 1;
    const above = body[at];
    if (!above || !isUpper(textOf(above)) || TYPE_TITLE.test(textOf(above))) {
      issues.push(paragraphIssue(block.paragraphs[0], { ruleId: "basis.authority.missing", severity: "warning", message: "Trên các căn cứ chưa thấy dòng thẩm quyền ban hành (in hoa, đậm, canh giữa), ví dụ chức vụ người đứng đầu cơ quan.", reference: REF_FORMS }));
    } else if (above.resolved.bold !== true) {
      issues.push(paragraphIssue(above, { ruleId: "basis.authority.bold", severity: "warning", message: "Dòng thẩm quyền ban hành in đậm.", reference: REF_FORMS, fix: { kind: "font", index: above.index, bold: true, label: "In đậm thẩm quyền ban hành" } }));
    }
  }

  if (verdict.decision && block) {
    for (const p of block.paragraphs) {
      if (!PROPOSAL.test(textOf(p))) continue;
      issues.push(paragraphIssue(p, { ruleId: "basis.proposal.wording", severity: "warning", message: 'Mẫu quyết định ghi dòng đề nghị là "Theo đề nghị của…".', reference: REF_DECISION, actual: "Xét đề nghị", expected: "Theo đề nghị", fix: { kind: "replace", index: p.index, find: "Xét đề nghị", replacement: "Theo đề nghị", label: 'Sửa thành "Theo đề nghị"' } }));
    }
  }

  const article = dutyArticle(body);
  for (const p of doc.paragraphs) {
    const found = AS_ABOVE.exec(textOf(p));
    if (!found) continue;
    const expected = article === undefined ? undefined : `${found[1] ?? ""}Như Điều ${article}${found[2] ?? ""}`;
    issues.push(
      paragraphIssue(p, {
        ruleId: "footer.noiNhan.nhuDieu",
        severity: "warning",
        message: 'Nơi nhận của nghị quyết, quyết định ghi "Như Điều …" (Điều nêu trách nhiệm thi hành), không ghi "Như trên".',
        reference: REF_FORMS,
        actual: textOf(p),
        ...(expected ? { expected, fix: { kind: "replace" as const, index: p.index, find: textOf(p), replacement: expected, label: `Sửa thành "Như Điều ${article}"` } } : {}),
      }),
    );
  }
  return issues;
}

export function checkNd30Basis(doc: CheckDocument, profile: StandardProfile): Issue[] {
  const issues: Issue[] = [];
  for (const verdict of doc.paragraphs) {
    const t = verdict.resolved.text.trim();
    if (verdict.inTable || !VERDICT.test(t) || verdict.resolved.bold === true) continue;
    issues.push(paragraphIssue(verdict, { ruleId: "basis.verdict.bold", severity: "error", message: `Dòng "${t}" phải in đậm.`, reference: profile.elements.canCu.source, fix: { kind: "font", index: verdict.index, bold: true, label: "In đậm dòng chốt" } }));
  }
  return [...issues, ...checkDecisionForm(doc), ...checkBasisBlocks(doc, profile)];
}
