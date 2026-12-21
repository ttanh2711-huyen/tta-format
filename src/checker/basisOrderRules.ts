import type { StandardProfile } from "../standards/types";
import { findBasisBlocksWithPlacement } from "./basisRules";
import { paragraphIssue } from "./common";
import type { CheckParagraph, CheckDocument, Issue } from "./types";

/**
 * Thứ tự các căn cứ trong khối căn cứ ban hành (chuẩn Chính quyền):
 * - dòng "Theo đề nghị…", "Xét đề nghị…" nằm cuối khối, sau mọi dòng "Căn cứ…";
 * - văn bản cấp cao đứng trước văn bản cấp thấp trong thứ bậc hiệu lực (Hiến pháp, Bộ luật và Luật, Pháp lệnh, Nghị định,
 *   Quyết định của Thủ tướng, Thông tư, Quyết định cấp dưới).
 *
 * Căn cứ ban hành gồm hai nhóm: văn bản quy định thẩm quyền, chức năng, nhiệm vụ của cơ quan ban hành, rồi văn bản quy
 * định nội dung, cơ sở ban hành (Phụ lục I, II.6.a). Thứ tự giữa hai nhóm có thể đảo cấp bậc (ví dụ Luật Tổ chức chính
 * quyền địa phương ở nhóm thẩm quyền đứng trên Nghị định ở nhóm nội dung, nhưng Quyết định giao nhiệm vụ cho Sở ở nhóm
 * thẩm quyền có thể đứng trên Luật chuyên ngành). Add-in không phân biệt được nhóm nên chỉ cảnh báo để người soạn xem lại,
 * không tự sửa. Cách dời dòng: đặt con trỏ vào dòng rồi giữ Alt + Shift và bấm mũi tên lên hoặc xuống.
 */

const BASIS_FIRST = /^[-–—]?\s*Căn cứ(?=\s|$)/u;
const PROPOSAL = /^[-–—]?\s*(Theo đề nghị|Xét đề nghị)(?=\s|$)/u;

interface Ranked {
  paragraph: CheckParagraph;
  rank: number;
  name: string;
}

/** Hạng của văn bản được viện dẫn ở một dòng căn cứ (nhỏ là cấp cao); undefined nếu không nhận ra. */
function rankOf(text: string): { rank: number; name: string } | undefined {
  const t = text.replace(/^[-–—]?\s*Căn cứ\s+/u, "");
  if (/^Hiến pháp/u.test(t)) return { rank: 0, name: "Hiến pháp" };
  if (/^(Bộ luật|Luật)(?=\s|$)/u.test(t)) return { rank: 1, name: "Luật" };
  if (/^Pháp lệnh(?=\s|$)/u.test(t)) return { rank: 2, name: "Pháp lệnh" };
  if (/^Nghị định(?=\s|$)/u.test(t)) return { rank: 3, name: "Nghị định" };
  if (/^Quyết định(?=\s)/u.test(t)) return /QĐ-TTg/u.test(t) ? { rank: 4, name: "Quyết định của Thủ tướng" } : { rank: 6, name: "Quyết định" };
  if (/^Thông tư(?=\s|$)/u.test(t)) return { rank: 5, name: "Thông tư" };
  return undefined;
}

export function checkBasisOrder(doc: CheckDocument, profile: StandardProfile): Issue[] {
  if (profile.headerKind === "dang") return [];
  const issues: Issue[] = [];
  for (const { paragraphs } of findBasisBlocksWithPlacement(doc)) {
    const lines = paragraphs.map((p) => ({ p, text: p.resolved.text.trim() }));
    const firstProposal = lines.findIndex(({ text }) => PROPOSAL.test(text));
    if (firstProposal >= 0) {
      for (const { p, text } of lines.slice(firstProposal + 1)) {
        if (!BASIS_FIRST.test(text)) continue;
        issues.push(
          paragraphIssue(p, {
            ruleId: "basis.order.proposal",
            severity: "warning",
            message: 'Dòng "Theo đề nghị…" hoặc "Xét đề nghị…" nằm cuối khối căn cứ, sau mọi dòng "Căn cứ…". Dời dòng này lên trước (Alt + Shift + mũi tên lên).',
            reference: "Thực hành soạn căn cứ ban hành; Phụ lục I, II.6.a (nội dung căn cứ ban hành)",
          }),
        );
      }
    }
    const ranked: Ranked[] = lines.flatMap(({ p, text }) => {
      const r = BASIS_FIRST.test(text) ? rankOf(text) : undefined;
      return r ? [{ paragraph: p, ...r }] : [];
    });
    let highest: Ranked | undefined;
    for (const item of ranked) {
      if (highest && item.rank < highest.rank) {
        issues.push(
          paragraphIssue(item.paragraph, {
            ruleId: "basis.order.rank",
            severity: "warning",
            message: `${item.name} đứng sau ${highest.name} trong khối căn cứ, trong khi văn bản cấp cao thường đứng trước. Nếu hai căn cứ thuộc hai nhóm khác nhau (thẩm quyền trước, nội dung sau) thì giữ nguyên; nếu cùng nhóm thì dời lên trước (Alt + Shift + mũi tên lên).`,
            reference: "Phụ lục I, II.6.a (nhóm căn cứ thẩm quyền rồi nhóm căn cứ nội dung); thứ bậc hiệu lực theo Luật Ban hành văn bản quy phạm pháp luật (cần đối chiếu)",
          }),
        );
      }
      if (!highest || item.rank > highest.rank) highest = item;
    }
  }
  return issues;
}
