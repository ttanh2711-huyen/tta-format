import { BODY_MARKER } from "../ooxml/documentAssembler";
import { PLACEHOLDERS } from "../templates/assumptions";
import { paragraphIssue } from "./common";
import type { CheckDocument, CheckParagraph, Issue } from "./types";

/** Chỗ chưa điền, chưa xử lý còn sót trong văn bản. Đây là lỗi: văn bản chưa hoàn chỉnh thì chưa trình được. */

/** "[…]", "[...]", "[tên cơ quan…]", "[TẠO]", "[LÁCH]"; "[1]" (chú thích, tài liệu tham khảo) không tính. */
const BRACKETS = /\[[^[\]]*(?:…|\.{3})[^[\]]*\]|\[\s*(?:TẠO|LÁCH)[^[\]]*\]/giu;
/** Chữ add-in điền tạm khi tạo văn bản; hai mục đầu trùng tên cột hay gặp nên chỉ xét trong bảng không viền. */
const LAYOUT_ONLY = new Set([PLACEHOLDERS.signer, PLACEHOLDERS.position].map((text) => text.toLowerCase()));
const ASSUMED = new Set([PLACEHOLDERS.issuer, PLACEHOLDERS.subject, PLACEHOLDERS.recipient, PLACEHOLDERS.typeName, PLACEHOLDERS.authority, PLACEHOLDERS.basis].map((text) => text.toLowerCase()));
const PLACE_PLACEHOLDER = new RegExp(`^${PLACEHOLDERS.place},\\s*ngày\\b`, "u");

const LABELS: Record<string, string> = {
  TẠO: "số liệu hoặc thông tin tạo tạm, phải thay bằng số thật",
  LÁCH: "nội dung đã đánh dấu vướng thẩm quyền, phải xử lý",
};

export function checkPlaceholders(doc: CheckDocument): Issue[] {
  const layoutTables = new Set((doc.tables ?? []).filter((table) => table.bordersNone).map((table) => table.index));
  const issues: Issue[] = [];
  const add = (p: CheckParagraph, message: string, actual: string): void => {
    issues.push(paragraphIssue(p, { ruleId: "text.placeholder", severity: "error", message, reference: "Văn bản chưa hoàn chỉnh", actual }));
  };
  for (const p of doc.paragraphs) {
    const text = p.resolved.text;
    if (text.includes(BODY_MARKER)) add(p, "Còn chữ đánh dấu chỗ nội dung của add-in; hãy thay bằng nội dung văn bản.", BODY_MARKER);
    for (const m of text.matchAll(BRACKETS)) {
      const tag = Object.keys(LABELS).find((key) => m[0].toUpperCase().includes(key));
      add(p, `Còn chỗ chưa xử lý "${m[0]}"${tag ? `: ${LABELS[tag]}` : "; hãy điền hoặc xoá"}.`, m[0]);
    }
    const plain = text.replace(/^V\/v\s+/iu, "").replace(/^[-–]\s*/u, "").replace(/[;.,]+$/u, "").replace(/\s+/g, " ").trim();
    const key = plain.toLowerCase();
    if (ASSUMED.has(key) || (LAYOUT_ONLY.has(key) && p.table && layoutTables.has(p.table.index))) add(p, `Còn chữ add-in điền tạm "${plain}"; hãy thay bằng thông tin thật.`, plain);
    else if (PLACE_PLACEHOLDER.test(text.trim())) add(p, `Còn chữ add-in điền tạm "${PLACEHOLDERS.place}"; hãy ghi địa danh thật.`, PLACEHOLDERS.place);
  }
  return issues;
}
