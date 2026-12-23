import { zipStore, type ZipEntry } from "../ooxml/zipStore";
import { parsePasted } from "../tongHop/bangDan";

/**
 * Tạo hàng loạt: từ văn bản mẫu có trường `{{Tên cột}}` và danh sách dán từ Excel (dòng đầu là tên cột), tạo mỗi dòng một tệp
 * .docx. Ô trống trong danh sách thành "[… tên cột]" để bộ kiểm tra còn báo, không tự điền.
 */
export const MAX_COPIES = 300;

export interface MergeList {
  fields: string[];
  rows: string[][];
}

const norm = (text: string): string => text.replace(/[\s\u00a0]+/g, " ").trim().toLowerCase();

/** Đọc danh sách dán vào; lỗi thì trả về lý do. */
export function parseList(text: string): MergeList | { error: string } {
  const [fields = [], ...rows] = parsePasted(text);
  if (fields.length === 0) return { error: "Hãy dán danh sách từ Excel, dòng đầu là tên cột." };
  if (rows.length === 0) return { error: "Danh sách mới có dòng tên cột, chưa có dòng nào bên dưới." };
  if (rows.length > MAX_COPIES) return { error: `Mỗi lần tạo tối đa ${MAX_COPIES} văn bản; danh sách có ${rows.length} dòng.` };
  if (fields.some((name) => name === "")) return { error: "Có cột chưa có tên ở dòng đầu." };
  if (fields.some((name) => /[{}]/.test(name))) return { error: "Tên cột không được có dấu ngoặc nhọn." };
  const twice = fields.find((name, i) => fields.findIndex((other) => norm(other) === norm(name)) !== i);
  if (twice !== undefined) return { error: `Có hai cột cùng tên "${twice}".` };
  return { fields, rows };
}

const FIELD = /\{\{([^{}]*)\}\}/g;
const unescapeXml = (text: string): string => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d))).replace(/&amp;/g, "&");
const escapeXml = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Thay chữ trong từng đoạn của một phần OOXML. Word hay cắt một trường thành nhiều mảnh chữ, nên ghép các mảnh của cùng đoạn rồi
 * mới tìm; chữ thay vào nằm ở mảnh đầu nên giữ định dạng của mảnh đó.
 */
function replaceFields(xml: string, replace: (name: string) => string | undefined): string {
  const token = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:p(?=[\s>])|<\/w:p>/g;
  const edits: Array<{ start: number; end: number; text: string }> = [];
  let pieces: Array<{ start: number; end: number; text: string }> = [];
  const flush = (): void => {
    const joined = pieces.map((piece) => piece.text).join("");
    const matches = joined.includes("{{") ? [...joined.matchAll(FIELD)].map((match) => ({ match, value: replace(match[1]) })) : [];
    const texts = pieces.map((piece) => piece.text);
    const touched = new Set<number>();
    // Từ cuối lên đầu để vị trí các trường phía trước không đổi.
    for (const { match, value } of matches.reverse()) {
      if (value === undefined) continue;
      let at = 0;
      let first = true;
      const from = match.index;
      const to = from + match[0].length;
      pieces.forEach((piece, i) => {
        const start = Math.max(from, at);
        const end = Math.min(to, at + piece.text.length);
        if (start < end) {
          texts[i] = `${texts[i].slice(0, start - at)}${first ? value : ""}${texts[i].slice(end - at)}`;
          touched.add(i);
          first = false;
        }
        at += piece.text.length;
      });
    }
    touched.forEach((i) => edits.push({ start: pieces[i].start, end: pieces[i].end, text: `<w:t xml:space="preserve">${escapeXml(texts[i])}</w:t>` }));
    pieces = [];
  };
  for (const match of xml.matchAll(token)) {
    if (match[1] === undefined) flush();
    else pieces.push({ start: match.index, end: match.index + match[0].length, text: unescapeXml(match[1]) });
  }
  flush();
  edits.sort((a, b) => a.start - b.start);
  let out = "";
  let at = 0;
  for (const edit of edits) {
    out += xml.slice(at, edit.start) + edit.text;
    at = edit.end;
  }
  return out + xml.slice(at);
}

const isTextPart = (name: string): boolean => /^word\/(?:document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(name);

/** Tên các trường có trong mẫu, theo thứ tự gặp. */
export function templateFields(parts: readonly ZipEntry[]): string[] {
  const found = new Map<string, string>();
  for (const part of parts.filter((item) => isTextPart(item.name))) {
    replaceFields(new TextDecoder().decode(part.data), (name) => {
      if (!found.has(norm(name))) found.set(norm(name), name.replace(/\s+/g, " ").trim());
      return undefined;
    });
  }
  return [...found.values()];
}

export interface TemplateCheck {
  used: string[];
  /** Trường trong mẫu mà danh sách không có cột: phải sửa trước khi tạo. */
  unknown: string[];
  /** Cột trong danh sách mà mẫu không dùng. */
  unused: string[];
  /** Ô trống ở cột có dùng: số thứ tự dòng và tên cột. */
  blanks: Array<{ row: number; field: string }>;
}

export function checkTemplate(parts: readonly ZipEntry[], list: MergeList): TemplateCheck {
  const inTemplate = templateFields(parts);
  const column = (name: string): number => list.fields.findIndex((field) => norm(field) === norm(name));
  const used = inTemplate.filter((name) => column(name) >= 0);
  return {
    used,
    unknown: inTemplate.filter((name) => column(name) < 0),
    unused: list.fields.filter((field) => !inTemplate.some((name) => norm(name) === norm(field))),
    blanks: list.rows.flatMap((row, i) => used.filter((name) => row[column(name)] === "").map((field) => ({ row: i + 1, field }))),
  };
}

/** Tên tệp dùng được trên Windows, có số thứ tự đứng đầu nên không trùng. */
export function copyName(index: number, total: number, label: string): string {
  const safe = [...label].filter((c) => c.charCodeAt(0) >= 32 && !'\\/:*?"<>|'.includes(c)).join("").replace(/\s+/g, " ").trim().slice(0, 80).replace(/[. ]+$/u, "");
  return `${String(index + 1).padStart(String(total).length, "0")}${safe === "" ? "" : ` - ${safe}`}.docx`;
}

/** Tệp .docx của dòng thứ `index`. */
export function buildCopy(parts: readonly ZipEntry[], list: MergeList, index: number): Uint8Array {
  const row = list.rows[index];
  const values = new Map(list.fields.map((field, c) => [norm(field), row[c] === "" ? `[… ${field}]` : row[c]]));
  return zipStore(parts.map((part) => (isTextPart(part.name) ? { name: part.name, data: new TextEncoder().encode(replaceFields(new TextDecoder().decode(part.data), (name) => values.get(norm(name)))) } : part)));
}

/** Tất cả các văn bản trong một tệp .zip; tên tệp theo cột `nameField`. */
export function buildAllCopies(parts: readonly ZipEntry[], list: MergeList, nameField: string): Uint8Array {
  const at = Math.max(0, list.fields.indexOf(nameField));
  return zipStore(list.rows.map((row, i) => ({ name: copyName(i, list.rows.length, row[at]), data: buildCopy(parts, list, i) })));
}
