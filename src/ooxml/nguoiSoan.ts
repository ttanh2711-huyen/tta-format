/**
 * Chữ viết tắt người soạn thảo ở dòng nơi lưu, hạ xuống dưới như chỉ số công thức hoá học: "- Lưu: VT, CCTL" rồi "TTA" chữ nhỏ thấp hơn
 * dòng (Home > Subscript). Cách ghi này theo thói quen của người dùng; Nghị định 30 và Hướng dẫn 05 không quy định chỉ số dưới.
 */

const LUU = /^\s*(?:[-–]\s*)?Lưu(?=[\s:])(?!\s+ý)/iu;
/** Dấu cuối dòng và số lượng bản lưu: "(02)." */
const TAIL = /\s*(?:\(\d+(?:\s*b(?:ản)?)?\))?\s*[.;,]?\s*$/u;

export const cleanNguoiSoan = (text: string): string => text.replace(/[.;,]+\s*$/u, "").replace(/\s+/gu, " ").trim();

export const isLuuLine = (text: string): boolean => LUU.test(text);

/** Vị trí chữ viết tắt người soạn ở cuối dòng Lưu; undefined nếu không phải dòng Lưu hoặc chưa có chữ này. */
function findNguoiSoan(line: string, nguoiSoan: string): number | undefined {
  if (nguoiSoan === "" || !isLuuLine(line)) return undefined;
  const end = line.length - (TAIL.exec(line)?.[0].length ?? 0);
  const at = end - nguoiSoan.length;
  // Phần đứng trước phải có nội dung: "Lưu: TTA" không có nơi lưu thì vẫn hạ được, "LưuTTA" thì không.
  return at > 0 && line.slice(at, end) === nguoiSoan ? at : undefined;
}

export const hasNguoiSoan = (line: string, nguoiSoan: string): boolean => findNguoiSoan(line, cleanNguoiSoan(nguoiSoan)) !== undefined;

/**
 * Tách dòng thành các phần chữ thường và phần hạ xuống dưới. Dòng Lưu đã có sẵn chữ viết tắt ở cuối ("VT, CCTLTTA") thì hạ chữ đó; chưa có
 * thì thêm vào sau, trước dấu cuối dòng. Dòng khác, hoặc không nhập người soạn, giữ nguyên.
 */
export function splitNguoiSoan(line: string, nguoiSoan: string | undefined): Array<{ text: string; sub?: boolean }> {
  const name = cleanNguoiSoan(nguoiSoan ?? "");
  if (name === "" || !isLuuLine(line)) return [{ text: line }];
  const found = findNguoiSoan(line, name);
  const at = found ?? line.length - (TAIL.exec(line)?.[0].length ?? 0);
  const rest = line.slice(found === undefined ? at : at + name.length);
  return [{ text: line.slice(0, at) }, { text: name, sub: true }, ...(rest === "" ? [] : [{ text: rest }])];
}
