/** Nhận biết và đánh số nhãn phụ lục ("Phụ lục", "Phụ lục I", "PHỤ LỤC SỐ 2"), dùng chung cho bộ kiểm tra và phần gọi Word. */

/** Nhãn đứng riêng một dòng. */
const LABEL = /^phụ\s+lục(?:\s+(?:số\s+)?([IVXLC]+|\d{1,3}))?\s*[.:]?$/iu;
/** Nhãn viết liền tên phụ lục trên cùng một dòng: "Phụ lục I: DANH SÁCH ...", "Phụ lục 2 - Biểu mẫu". */
const INLINE = /^phụ\s+lục(?:\s+(?:số\s+)?([IVXLC]+|\d{1,3}))?\s*[.:–-]\s*\S/iu;

export interface AppendixLabel {
  /** Số ghi trên nhãn như người dùng gõ; undefined nếu nhãn không có số. */
  numeral?: string;
  value?: number;
  kind?: "roman" | "arabic";
  /** Nhãn viết liền tên phụ lục. */
  inline: boolean;
}

const ROMAN: ReadonlyArray<readonly [number, string]> = [[100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];

export function toRoman(value: number): string {
  let rest = value;
  let out = "";
  for (const [size, letters] of ROMAN) for (; rest >= size; rest -= size) out += letters;
  return out;
}

/** Giá trị của số La Mã viết đúng; undefined nếu chữ không phải số La Mã ("IIII", "VX"). */
export function fromRoman(text: string): number | undefined {
  const upper = text.toUpperCase();
  for (let value = 1; value < 400; value += 1) if (toRoman(value) === upper) return value;
  return undefined;
}

export function parseAppendixLabel(text: string): AppendixLabel | undefined {
  const clean = text.replace(/[\s\u00a0]+/g, " ").trim();
  const alone = LABEL.exec(clean);
  const match = alone ?? INLINE.exec(clean);
  if (!match) return undefined;
  const numeral = match[1];
  if (numeral === undefined) return { inline: alone === null };
  const arabic = /^\d+$/.test(numeral);
  return { numeral, value: arabic ? Number(numeral) : fromRoman(numeral), kind: arabic ? "arabic" : "roman", inline: alone === null };
}
