import { BODY_MARKER } from "../ooxml/documentAssembler";
import type { StandardProfile } from "../standards/types";
import { paragraphIssue, replaceFix } from "./common";
import type { CheckDocument, CheckParagraph, Fix, Issue } from "./types";

/**
 * Dấu câu ở các danh sách và câu kết:
 *
 * 1. "Kính gửi" từ hai nơi trở lên (chuẩn Chính quyền, Phụ lục I, Mục II.9, điểm d): mỗi nơi một dòng, đầu dòng có gạch đầu
 *    dòng (-), cuối dòng có dấu chấm phẩy (;), dòng cuối cùng có dấu chấm (.).
 * 2. Danh sách người kèm chức vụ ("ông An, Giám đốc; bà Bình, Trưởng phòng"): dấu phẩy ở trong mỗi người, dấu chấm phẩy giữa
 *    hai người. Quy tắc dấu câu thông thường (theo video), không phải điều khoản của Nghị định 30; chỉ cảnh báo.
 * 3. Công văn kết thúc phần nội dung bằng "./." (Mẫu 1.5, Phụ lục III; theo video, chưa đối chiếu bản gốc); chỉ cảnh báo.
 */

const KINH_GUI = /^Kính\s+gửi\s*:\s*$/u;
const NOI_NHAN = /^nơi nhận\s*:$/i;

/** Các dòng của danh sách "Kính gửi": ở ô bên cạnh nhãn (công văn, khối đầu) hoặc các đoạn gạch đầu dòng liền sau nhãn. */
function recipientLines(doc: CheckDocument, label: CheckParagraph): CheckParagraph[] {
  const filled = (p: CheckParagraph): boolean => p.resolved.text.trim() !== "";
  if (label.inTable && label.table) {
    const { index, row, col } = label.table;
    return doc.paragraphs.filter((p) => p.table?.index === index && p.table.row === row && p.table.col > col && filled(p));
  }
  const lines: CheckParagraph[] = [];
  for (const p of doc.paragraphs) {
    if (p.index <= label.index || p.inTable) continue;
    if (!filled(p)) continue;
    if (!/^[-–—]/u.test(p.resolved.text.trim())) break;
    lines.push(p);
  }
  return lines;
}

export function checkKinhGuiList(doc: CheckDocument, profile: StandardProfile): Issue[] {
  if (profile.headerKind !== "quocHieu") return [];
  const reference = profile.elements.kinhGui.source;
  const issues: Issue[] = [];
  for (const label of doc.paragraphs.filter((p) => KINH_GUI.test(p.resolved.text.trim()))) {
    const lines = recipientLines(doc, label);
    // Một nơi nhận thì ghi cùng dòng, không có danh sách.
    if (lines.length < 2 || !lines.every((p) => /^[-–—]/u.test(p.resolved.text.trim()))) continue;
    lines.forEach((p, i) => {
      const text = p.resolved.text.trim();
      const last = i === lines.length - 1;
      const wanted = last ? "." : ";";
      if (text.endsWith(wanted) && !/[;.,:]{2,}$/u.test(text)) return;
      const expected = `${text.replace(/[;.,:]+$/u, "")}${wanted}`;
      issues.push(
        paragraphIssue(p, {
          ruleId: "header.kinhGui.punctuation",
          severity: "error",
          message: last ? 'Nơi nhận cuối cùng của "Kính gửi" kết thúc bằng dấu chấm (.).' : 'Mỗi nơi nhận của "Kính gửi" (từ hai nơi trở lên) kết thúc bằng dấu chấm phẩy (;).',
          reference,
          actual: text.slice(-1),
          expected: wanted,
          fix: replaceFix(p, expected, last ? "Kết thúc nơi nhận cuối bằng dấu chấm" : "Kết thúc nơi nhận bằng dấu chấm phẩy"),
        }),
      );
    });
  }
  return issues;
}

/** "ông An, Giám đốc, bà Bình": hai dấu phẩy liên tiếp quanh chức vụ rồi tới người kế tiếp; dấu phẩy sau chức vụ phải là chấm phẩy. */
const PERSON_LIST = /(?<![\p{L}])(?:ông|bà|Ông|Bà)\s+\p{Lu}[^,;.:]*,\s+(?!ông|bà|Ông|Bà)([^,;.:]+),\s+(?=((?:ông|bà|Ông|Bà))\s+\p{Lu})/gu;

export function checkPersonLists(doc: CheckDocument): Issue[] {
  const issues: Issue[] = [];
  for (const p of doc.paragraphs) {
    const text = p.resolved.text;
    const edits = [...text.matchAll(PERSON_LIST)].map((m) => ({ find: `${m[1]}, ${m[2]}`, replacement: `${m[1]}; ${m[2]}` }));
    if (edits.length === 0) continue;
    const fix: Fix = { kind: "edits", index: p.index, edits, label: "Dùng dấu chấm phẩy giữa hai người trong danh sách" };
    issues.push(
      paragraphIssue(p, {
        ruleId: "punct.list.person",
        severity: "warning",
        message: `Danh sách người kèm chức vụ: dấu phẩy (,) ở trong mỗi người, dấu chấm phẩy (;) giữa hai người. Đổi dấu sau chức vụ: ${edits.map((e) => `"${e.replacement}"`).join(", ")}.`,
        reference: "Quy tắc dấu câu thông thường (theo video; không phải điều khoản của Nghị định 30)",
        actual: edits[0].find,
        expected: edits[0].replacement,
        fix,
      }),
    );
  }
  return issues;
}

/** Công văn (có dòng "V/v" ở khối đầu) kết thúc phần nội dung bằng "./." (Mẫu 1.5, Phụ lục III). */
export function checkCongVanEnding(doc: CheckDocument): Issue[] {
  const isCongVan = doc.paragraphs.some((p) => p.inTable && /^V\/v\b/i.test(p.resolved.text.trim()));
  if (!isCongVan) return [];
  const footer = doc.paragraphs.find((p) => p.inTable && NOI_NHAN.test(p.resolved.text.trim()));
  if (!footer?.table) return [];
  const first = Math.min(...doc.paragraphs.filter((p) => p.table?.index === footer.table?.index).map((p) => p.index));
  const last = [...doc.paragraphs].reverse().find((p) => p.index < first && !p.inTable && p.resolved.text.trim() !== "");
  if (!last) return [];
  const text = last.resolved.text.trim();
  if (text.includes(BODY_MARKER) || text.endsWith("./.")) return [];
  const tail = text.slice(-30);
  const fix: Fix | undefined = /[^.]\.$/u.test(text) ? { kind: "edits", index: last.index, edits: [{ find: tail, replacement: `${tail}/.` }], label: 'Kết thúc công văn bằng "./."' } : undefined;
  return [
    paragraphIssue(last, {
      ruleId: "body.congVan.endMark",
      severity: "warning",
      message: `Công văn kết thúc phần nội dung bằng "./." để báo hết nội dung${fix ? "" : '; đoạn cuối không kết thúc bằng dấu chấm nên hãy tự thêm "./." vào cuối'}.`,
      reference: "Phụ lục III, Mẫu 1.5 (công văn), Nghị định 30/2020/NĐ-CP (theo video); cần đối chiếu bản gốc",
      actual: text.slice(-10),
      expected: `${text.replace(/\.$/u, "").slice(-10)}./.`,
      fix,
    }),
  ];
}
