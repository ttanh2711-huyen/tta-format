import { BODY_MARKER } from "../ooxml/documentAssembler";
import type { StandardProfile } from "../standards/types";
import { paragraphIssue } from "./common";
import type { CheckDocument, CheckParagraph, Fix, Issue } from "./types";

/**
 * Dấu câu ở các danh sách và câu kết (đã đối chiếu bản gốc Nghị định 30):
 *
 * 1. "Kính gửi" từ hai nơi trở lên (Phụ lục I, Phần I, Mục II.9.d): "xuống dòng, tên mỗi cơ quan… được trình bày trên một dòng
 *    riêng, đầu dòng có gạch đầu dòng (-), cuối dòng có dấu chấm phẩy (;), cuối dòng cuối cùng có dấu chấm (.)".
 * 2. Danh sách người kèm chức vụ: phẩy ở trong mỗi người, chấm phẩy giữa hai người. Nghị định 30 không quy định; đây là dấu câu
 *    thông thường nên chỉ cảnh báo.
 * 3. Nội dung kết thúc bằng "./.": phần lời của Nghị định không nêu, nhưng mọi mẫu văn bản hành chính ở Phụ lục III (Mẫu 1.1 đến
 *    1.10) đều kết thúc nội dung bằng dấu này, không riêng công văn. Chỉ cảnh báo.
 */

const KINH_GUI = /^Kính\s+gửi\s*:\s*$/u;
const DASH = /^[-–—]/u;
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
    if (!DASH.test(p.resolved.text.trim())) break;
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
    // Không dòng nào có gạch đầu dòng: có thể là một tên dài gõ thành hai đoạn, nên không xét.
    if (lines.length < 2 || !lines.some((p) => DASH.test(p.resolved.text.trim()))) continue;
    lines.forEach((p, i) => {
      const text = p.resolved.text.trim();
      if (!DASH.test(text)) {
        issues.push(paragraphIssue(p, { ruleId: "header.kinhGui.dash", severity: "error", message: 'Mỗi nơi nhận của "Kính gửi" (từ hai nơi trở lên) có gạch đầu dòng (-).', reference, fix: { kind: "edits", index: p.index, edits: [{ find: text.slice(0, 30), replacement: `- ${text.slice(0, 30)}` }], label: "Thêm gạch đầu dòng trước nơi nhận" } }));
      }
      const last = i === lines.length - 1;
      const wanted = last ? "." : ";";
      if (text.endsWith(wanted) && !/[;.,:]{2,}$/u.test(text)) return;
      issues.push(
        paragraphIssue(p, {
          ruleId: "header.kinhGui.punctuation",
          severity: "error",
          message: last ? 'Nơi nhận cuối cùng của "Kính gửi" kết thúc bằng dấu chấm (.).' : 'Mỗi nơi nhận của "Kính gửi" (từ hai nơi trở lên) kết thúc bằng dấu chấm phẩy (;).',
          reference,
          actual: text.slice(-1),
          expected: wanted,
          fix: { kind: "edits", index: p.index, edits: [{ find: text.slice(-30), replacement: `${text.slice(-30).replace(/[;.,:]+$/u, "")}${wanted}` }], label: last ? "Kết thúc nơi nhận cuối bằng dấu chấm" : "Kết thúc nơi nhận bằng dấu chấm phẩy" },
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
        reference: "Dấu câu thông thường (Nghị định 30 không quy định)",
        actual: edits[0].find,
        expected: edits[0].replacement,
        fix,
      }),
    );
  }
  return issues;
}

/**
 * Đoạn cuối của nội dung, liền trên bảng khối cuối (bảng có "Nơi nhận:"); undefined nếu không có khối cuối, hoặc liền trên khối
 * cuối là một bảng khác (bảng số liệu) nên không có đoạn văn nào khép lại nội dung.
 */
export function lastBodyParagraph(doc: CheckDocument): CheckParagraph | undefined {
  const footer = doc.paragraphs.find((p) => p.table !== undefined && NOI_NHAN.test(p.resolved.text.trim()));
  if (!footer?.table) return undefined;
  const first = Math.min(...doc.paragraphs.filter((p) => p.table?.index === footer.table?.index).map((p) => p.index));
  const last = [...doc.paragraphs].reverse().find((p) => p.index < first && (p.inTable || p.resolved.text.trim() !== ""));
  // Chữ đánh dấu chỗ nội dung: văn bản vừa tạo, chưa gõ nội dung.
  return !last || last.inTable || last.resolved.text.includes(BODY_MARKER) ? undefined : last;
}

/** Nội dung văn bản kết thúc bằng "./." như mọi mẫu ở Phụ lục III. */
export function checkEndMark(doc: CheckDocument, profile: StandardProfile): Issue[] {
  if (profile.headerKind !== "quocHieu") return [];
  const last = lastBodyParagraph(doc);
  if (!last) return [];
  const text = last.resolved.text.trim();
  if (text.endsWith("/.")) return [];
  const tail = text.slice(-30);
  const fix: Fix | undefined = /[^.]\.$/u.test(text) ? { kind: "edits", index: last.index, edits: [{ find: tail, replacement: `${tail}/.` }], label: 'Kết thúc nội dung bằng "./."' } : undefined;
  return [
    paragraphIssue(last, {
      ruleId: "body.endMark",
      severity: "warning",
      message: `Các mẫu văn bản ở Phụ lục III kết thúc nội dung bằng "./."${fix ? "" : '; đoạn cuối không kết thúc bằng một dấu chấm nên hãy tự thêm'}.`,
      reference: "Phụ lục III, Mẫu 1.1 đến Mẫu 1.10",
      actual: text.slice(-10),
      expected: `${text.replace(/\.$/u, "").slice(-10)}./.`,
      fix,
    }),
  ];
}
