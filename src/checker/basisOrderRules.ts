import type { StandardProfile } from "../standards/types";
import { findBasisBlocksWithPlacement } from "./basisRules";
import { paragraphIssue } from "./common";
import type { CheckParagraph, CheckDocument, Issue } from "./types";

/**
 * Thứ tự các căn cứ trong khối căn cứ ban hành (chuẩn Chính quyền). Đã đối chiếu bản gốc Nghị định 30:
 * - Dòng "Theo đề nghị của…" nằm cuối khối, sau mọi dòng "Căn cứ…": đúng bố cục Mẫu 1.2 và Mẫu 1.3, Phụ lục III.
 * - Thứ tự giữa các dòng "Căn cứ…": Nghị định 30 KHÔNG quy định. Mục II.6.a chỉ nêu căn cứ "bao gồm văn bản quy định thẩm
 *   quyền, chức năng, nhiệm vụ của cơ quan, tổ chức ban hành văn bản và các văn bản quy định nội dung, cơ sở để ban hành văn
 *   bản". Xếp văn bản cấp cao trước là thông lệ soạn thảo, nên chỉ nhắc, không tự sửa: hai nhóm trên có thể đảo cấp bậc mà
 *   vẫn hợp lý. Cách dời dòng: đặt con trỏ vào dòng rồi giữ Alt + Shift và bấm mũi tên lên hoặc xuống.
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
            reference: "Phụ lục III, Mẫu 1.2 và Mẫu 1.3",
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
            reference: "Thông lệ soạn thảo (Nghị định 30 không quy định thứ tự căn cứ)",
          }),
        );
      }
      if (!highest || item.rank > highest.rank) highest = item;
    }
  }
  return issues;
}
