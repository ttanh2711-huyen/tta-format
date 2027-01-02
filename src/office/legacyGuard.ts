import { buildCheckDocument } from "../checker/documentModel";
import { isLegacy } from "../checker/legacyRules";
import { parseStyleTable } from "../ooxml/styleResolver";
import { extractDocModel } from "../rules/docModel";

export const LEGACY_BLOCKED = "Văn bản còn chữ dùng phông cũ (.VnTime, VNI…): định dạng lại lúc này sẽ hỏng chữ. Hãy chuyển mã trước (tab Kiểm tra, mục Dọn văn bản) rồi chạy lại.";

/** Số đoạn dùng phông cũ trong một gói OOXML. */
export function countLegacy(ooxml: string): number {
  const styles = /<w:styles\b[\s\S]*<\/w:styles>/.exec(ooxml)?.[0] ?? "";
  return buildCheckDocument(extractDocModel({ documentXml: ooxml }), parseStyleTable(styles), []).paragraphs.filter(isLegacy).length;
}

/** Chặn bước đổi phông khi phạm vi (cả thân văn bản hoặc phần tô đen) còn chữ phông cũ chưa chuyển mã. */
export async function assertNoLegacy(context: Word.RequestContext, scope: Word.Body | Word.Range): Promise<void> {
  const ooxml = scope.getOoxml();
  await context.sync();
  if (countLegacy(ooxml.value) > 0) throw new Error(LEGACY_BLOCKED);
}
