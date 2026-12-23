import { formatVn, INDEX_HEADER, NOT_ADDITIVE, parseVnNumber, TOTAL, UNIT_HEADER } from "../checker/numberRules";
import { cleanText, hasStrings, isRecord, storedList } from "../settings/danhSach";

/**
 * Tổng hợp báo cáo của nhiều đơn vị (ví dụ cấp xã): mỗi đơn vị một bảng cùng cột, dán từ Excel. Đơn vị chưa gửi, khác kỳ, khác
 * đơn vị tính thì báo và để trống, không điền số thay. Dòng cộng chỉ tính trên các đơn vị đã ghép được.
 */
export interface Submission {
  donVi: string;
  ky: string;
  donViTinh: string;
  cot: string[];
  dong: string[][];
}

export interface Round {
  id: string;
  ten: string;
  ky: string;
  donViTinh: string;
  /** Các đơn vị phải gửi. */
  donVi: string[];
  nop: Submission[];
}

const isTexts = (v: unknown): v is string[] => Array.isArray(v) && v.every((item) => typeof item === "string");
const isSubmission = (v: unknown): v is Submission => isRecord(v) && hasStrings(v, ["donVi", "ky", "donViTinh"]) && isTexts(v.cot) && Array.isArray(v.dong) && v.dong.every(isTexts);

export const rounds = storedList<Round>("nd30.tonghop", (v): v is Round => isRecord(v) && hasStrings(v, ["id", "ten", "ky", "donViTinh"]) && isTexts(v.donVi) && Array.isArray(v.nop) && v.nop.every(isSubmission));

const same = (a: string, b: string): boolean => cleanText(a).toLowerCase() === cleanText(b).toLowerCase();
export const parseUnits = (text: string): string[] => text.split(/\n/).map(cleanText).filter((name, i, all) => name !== "" && all.findIndex((other) => same(other, name)) === i);

/** Tách tiêu đề và dòng số liệu; tiêu đề nhiều dòng thì ghép lại, ô gộp ngang bị Excel để trống được điền theo ô bên trái. */
export function splitHeader(rows: readonly (readonly string[])[], headerRows: number): { cot: string[]; dong: string[][] } {
  const head = rows.slice(0, headerRows).map((row, r) => {
    let last = "";
    return row.map((text, c) => {
      if (text !== "") last = text;
      const below = rows.slice(r + 1, headerRows).some((other) => (other[c] ?? "") !== "");
      return text === "" && below ? last : text;
    });
  });
  const cot = (rows[0] ?? []).map((_, c) => [...new Set(head.map((row) => row[c]).filter((text) => text !== ""))].join(" - "));
  // Dòng số thứ tự cột "(1) (2) (3)" không phải số liệu.
  const isColumnNumbers = (row: readonly string[]): boolean => row.length >= 3 && row.every((text, i) => text.replace(/[()]/g, "") === String(i + 1));
  return { cot, dong: rows.slice(headerRows).filter((row, i) => !(i === 0 && isColumnNumbers(row))).map((row) => [...row]) };
}

const isTotalRow = (row: readonly string[]): boolean => row.filter((text) => text !== "").slice(0, 2).some((text) => TOTAL.test(text));
/** Chữ trông như số nhưng không đọc chắc được theo cách ghi Việt Nam, ví dụ "1,234" (nghìn hay phần lẻ?), "1.5". */
const isUnclearNumber = (text: string): boolean => /^[-–]?\d[\d.,\s]*$/.test(text) && (typeof parseVnNumber(text) !== "object" || /^[-–]?[1-9]\d{0,2},\d{3}$/.test(text));

export type UnitStatus = "du" | "chuaGui" | "loi";
export interface UnitReport {
  donVi: string;
  status: UnitStatus;
  /** Lý do chưa ghép (khi `loi`), hoặc điểm cần xem lại (khi `du`). */
  notes: string[];
}

export interface MergeResult {
  units: UnitReport[];
  /** Bảng tổng hợp, dòng đầu là tiêu đề; rỗng nếu chưa ghép được đơn vị nào. */
  table: string[][];
  /** Tổng theo từng chỉ tiêu khi các đơn vị cùng gửi một danh sách chỉ tiêu; rỗng nếu không phải dạng này. */
  byItem: string[][];
  /** Vì sao có cột không cộng, hoặc điều cần biết về dòng cộng. */
  notes: string[];
}

function blockers(round: Round, nop: Submission, cot: readonly string[]): string[] {
  const problems: string[] = [];
  if (nop.ky === "") problems.push("chưa ghi kỳ báo cáo");
  else if (!same(nop.ky, round.ky)) problems.push(`khác kỳ: ${nop.ky}`);
  if (round.donViTinh !== "" && nop.donViTinh === "") problems.push("chưa ghi đơn vị tính");
  else if (!same(nop.donViTinh, round.donViTinh)) problems.push(`khác đơn vị tính: ${nop.donViTinh}`);
  if (nop.cot.length !== cot.length) problems.push(`có ${nop.cot.length} cột, mẫu chung ${cot.length} cột`);
  else nop.cot.forEach((name, i) => (same(name, cot[i]) ? undefined : problems.push(`cột ${i + 1} là "${name}", mẫu chung là "${cot[i]}"`)));
  if (nop.dong.length === 0) problems.push("không có dòng số liệu");
  return problems;
}

/** Bỏ dòng cộng của từng đơn vị (để không cộng hai lần) sau khi so với tổng các dòng của đơn vị đó. */
function withoutTotals(dong: readonly string[][], columns: readonly number[]): { rows: string[][]; notes: string[] } {
  const rows = dong.filter((row) => !isTotalRow(row));
  if (rows.length === 0 || rows.length === dong.length) return { rows: dong.map((row) => [...row]), notes: [] };
  const totals = dong.filter(isTotalRow);
  // Nhiều dòng cộng là cộng theo nhóm: không biết dòng nào cho nhóm nào nên không so.
  const wrong = totals.length > 1 ? [] : columns.filter((c) => {
    const total = parseVnNumber(totals[0][c]);
    const sum = sumColumn(rows, c);
    return typeof total === "object" && sum !== undefined && Math.abs(sum.value - total.value) > 0.5 * 10 ** -Math.max(sum.decimals, total.decimals) * rows.length * (sum.decimals > 0 ? 1 : 0) + 1e-9;
  });
  return { rows: rows.map((row) => [...row]), notes: wrong.map((c) => `dòng cộng của đơn vị khác tổng các dòng ở cột ${c + 1}`) };
}

interface Sum {
  value: number;
  decimals: number;
  blanks: number;
}

/** Tổng một cột; undefined khi cột có chữ, có số ghi không rõ hoặc không có số nào. */
function sumColumn(rows: readonly (readonly string[])[], c: number): Sum | undefined {
  let value = 0;
  let decimals = 0;
  let blanks = 0;
  for (const row of rows) {
    const number = parseVnNumber(row[c]);
    if (number === "text" || isUnclearNumber(row[c])) return undefined;
    if (number === "none") blanks += 1;
    else {
      value += number.value;
      decimals = Math.max(decimals, number.decimals);
    }
  }
  return blanks === rows.length ? undefined : { value, decimals, blanks };
}

export function mergeRound(round: Round): MergeResult {
  // Cột theo đa số các đơn vị; bằng nhau thì theo đơn vị gửi trước.
  const shape = (nop: Submission): string => nop.cot.map((name) => cleanText(name).toLowerCase()).join("\t");
  const counts = new Map<string, number>();
  round.nop.forEach((nop) => counts.set(shape(nop), (counts.get(shape(nop)) ?? 0) + 1));
  const top = Math.max(0, ...counts.values());
  const cot = round.nop.find((nop) => counts.get(shape(nop)) === top)?.cot ?? [];

  const indexAt = cot.findIndex((name) => INDEX_HEADER.test(name));
  const unitAt = cot.findIndex((name) => UNIT_HEADER.test(name));
  const additive = cot.map((_, c) => c).filter((c) => c !== indexAt && c !== unitAt && !NOT_ADDITIVE.test(cot[c]));
  const names = [...round.donVi, ...round.nop.map((nop) => nop.donVi).filter((name) => !round.donVi.some((other) => same(other, name)))];

  const units: UnitReport[] = [];
  const ready: Array<{ donVi: string; rows: string[][] }> = [];
  for (const donVi of names) {
    const nop = round.nop.find((item) => same(item.donVi, donVi));
    if (!nop) {
      units.push({ donVi, status: "chuaGui", notes: [] });
      continue;
    }
    const problems = blockers(round, nop, cot);
    if (problems.length > 0) {
      units.push({ donVi, status: "loi", notes: problems });
      continue;
    }
    const { rows, notes } = withoutTotals(nop.dong, additive);
    const unclear = additive.flatMap((c) => rows.filter((row) => isUnclearNumber(row[c])).map((row) => `số "${row[c]}" ở cột "${cot[c]}" chưa rõ cách ghi`));
    units.push({ donVi, status: "du", notes: [...notes, ...unclear, ...(round.donVi.some((name) => same(name, donVi)) ? [] : ["không có trong danh sách đơn vị phải gửi"])] });
    ready.push({ donVi, rows });
  }
  if (ready.length === 0) return { units, table: [], byItem: [], notes: [] };

  // Bảng của đơn vị đã có sẵn cột tên đơn vị thì không thêm cột.
  const ownColumn = cot.findIndex((_, c) => ready.every(({ donVi, rows }) => rows.every((row) => same(row[c], donVi))));
  const blank = cot.map(() => "");
  const all = names.flatMap((donVi) => {
    const found = ready.find((item) => item.donVi === donVi);
    const rows = found ? found.rows : [blank.map((_, c) => (c === ownColumn ? donVi : ""))];
    return rows.map((row) => ({ donVi, row: [...row] }));
  });
  const single = ready.every(({ rows }) => rows.length === 1);
  // Mỗi đơn vị một dòng thì đánh lại số thứ tự; nhiều dòng thì giữ số của đơn vị.
  if (indexAt >= 0 && single) all.forEach(({ row }, i) => (row[indexAt] = String(i + 1)));

  const notes: string[] = [];
  const done = ready.flatMap(({ rows }) => rows);
  const labelAt = cot.findIndex((_, c) => c !== indexAt && c !== unitAt && c !== ownColumn && done.some((row) => typeof parseVnNumber(row[c]) !== "object" && row[c] !== ""));
  const labels = ready.map(({ rows }) => rows.map((row) => (labelAt < 0 ? "" : cleanText(row[labelAt]).toLowerCase())).join("\t"));
  const sameItems = !single && ready.length > 1 && labelAt >= 0 && new Set(labels).size === 1;
  const mixedUnits = unitAt >= 0 && new Set(done.map((row) => cleanText(row[unitAt]).toLowerCase()).filter((text) => text !== "")).size > 1;
  const missing = names.length - ready.length;
  const scope = missing > 0 ? ` (${ready.length}/${names.length} đơn vị)` : "";
  const byItem: string[][] = [];
  const table = [ownColumn >= 0 ? [...cot] : ["Đơn vị", ...cot], ...all.map(({ donVi, row }) => (ownColumn >= 0 ? row : [donVi, ...row]))];

  const numeric = additive.filter((c) => done.some((row) => /\d/.test(row[c]) && (typeof parseVnNumber(row[c]) === "object" || isUnclearNumber(row[c]))));
  const skipped = numeric.filter((c) => sumColumn(done, c) === undefined);
  if (skipped.length > 0) notes.push(`Không cộng cột ${skipped.map((c) => `"${cot[c]}"`).join(", ")} vì có ô không đọc chắc được là số.`);

  if (sameItems) {
    byItem.push([...cot]);
    ready[0].rows.forEach((first, r) => {
      const across = ready.map(({ rows }) => rows[r]);
      const units = unitAt < 0 ? 1 : new Set(across.map((row) => cleanText(row[unitAt]).toLowerCase())).size;
      if (units > 1) notes.push(`Không cộng chỉ tiêu "${first[labelAt]}" vì các đơn vị ghi khác đơn vị tính.`);
      byItem.push(cot.map((_, c) => {
        if (c === indexAt || c === labelAt || (c === unitAt && units === 1)) return first[c];
        const sum = numeric.includes(c) && units === 1 ? sumColumn(across, c) : undefined;
        return sum ? formatVn(sum.value, sum.decimals) : "";
      }));
    });
    notes.push(`Các đơn vị gửi cùng một danh sách chỉ tiêu nên cộng theo từng chỉ tiêu${scope}.`);
  } else if (mixedUnits) notes.push("Bảng có nhiều đơn vị tính nên không có dòng cộng.");
  else if (hasLevels(done, indexAt)) notes.push("Số thứ tự có nhiều cấp (dòng mẹ, dòng con) nên không có dòng cộng, để khỏi cộng hai lần.");
  else {
    const sums = cot.map((_, c) => (numeric.includes(c) ? sumColumn(done, c) : undefined));
    const total = sums.map((sum) => (sum ? formatVn(sum.value, sum.decimals) : ""));
    if (total.some((text) => text !== "")) {
      const label = `Tổng cộng${scope}`;
      if (ownColumn < 0) table.push([label, ...total]);
      else table.push(total.map((text, c) => (c === ownColumn ? label : text)));
      if (missing > 0) notes.push(`Dòng tổng cộng chỉ gồm ${ready.length}/${names.length} đơn vị đã ghép được.`);
      const blanks = sums.reduce((n, sum) => n + (sum?.blanks ?? 0), 0);
      if (blanks > 0) notes.push(`${blanks} ô để trống không được tính là 0.`);
    }
  }
  return { units, table, byItem, notes };
}

function hasLevels(rows: readonly (readonly string[])[], indexAt: number): boolean {
  if (indexAt < 0) return rows.some((row) => row.some((text) => /^trong đó/iu.test(text)));
  const shapes = new Set(rows.map((row) => row[indexAt].replace(/[.)]+$/u, "")).map((t) => (/^\d+$/.test(t) ? "1" : /^[IVX]+$/.test(t) ? "I" : /^\d+(?:\.\d+)+$/.test(t) ? "1.1" : t === "" ? "" : "a")));
  return shapes.size > 1;
}

const STATUS_LABELS: Record<UnitStatus, string> = { du: "Đã ghép", chuaGui: "Chưa gửi", loi: "Chưa ghép được" };
export const statusLabel = (report: UnitReport): string => (report.status === "du" && report.notes.length > 0 ? "Đã ghép, cần xem lại" : STATUS_LABELS[report.status]);

export const statusRows = (units: readonly UnitReport[]): string[][] => [["TT", "Đơn vị", "Tình trạng", "Nội dung cần xử lý"], ...units.map((unit, i) => [String(i + 1), unit.donVi, statusLabel(unit), unit.notes.join("; ")])];
