import { findSoHieu } from "../ooxml/noBreak";
import type { StandardProfile } from "../standards/types";
import { paragraphIssue } from "./common";
import type { CheckDocument, Issue } from "./types";

/**
 * Chữ viết tắt trong nội dung văn bản Đảng (Hướng dẫn 05, Phần II, Mục I.6.1.3): "Có thể viết tắt những cụm từ thông dụng, sử dụng
 * nhiều lần trong một văn bản, các chữ viết tắt lần đầu trong văn bản phải đặt trong dấu ngoặc đơn ngay sau cụm từ đó."
 *
 * Chỉ nhắc, không sửa: add-in không biết chắc cụm từ đầy đủ. Bỏ qua chữ nằm trong số hiệu văn bản, chữ số La Mã, dòng viết hoa cả
 * dòng (đề mục), bảng, tên viết tắt quốc tế thông dụng và chữ có F, J, W, Z (không phải viết tắt tiếng Việt).
 */

const REFERENCE = "HD 05, Phần II, Mục I.6.1.3";
const TOKEN = /(?<![\p{L}\d])\p{Lu}{2,}(?![\p{L}\d])/gu;
const ROMAN = /^[IVXLC]+$/u;
const FOREIGN = /[FJWZ]/u;
/** "TP" và "ĐK" trước địa danh được phép viết tắt (I.4.2.3). */
const COMMON = new Set(["TP", "ĐK", "ISO", "AI", "IT", "ID", "PDF", "USD", "GDP", "GRDP", "ASEAN", "APEC", "UNESCO", "UNICEF", "COVID", "QR", "EU", "UN", "SMS", "PCI", "ODA", "KPI", "OCOP", "VNPT", "CNTT-TT"]);
/** Cụm từ đầy đủ của các chữ viết tắt hay gặp, để gợi ý trong lời nhắc. */
const KNOWN: Readonly<Record<string, string>> = {
  BTV: "Ban Thường vụ",
  BCH: "Ban Chấp hành",
  UBKT: "Uỷ ban Kiểm tra",
  UBND: "Uỷ ban nhân dân",
  HĐND: "Hội đồng nhân dân",
  MTTQ: "Mặt trận Tổ quốc",
  BCĐ: "Ban Chỉ đạo",
  TTHC: "thủ tục hành chính",
  PCTT: "phòng, chống thiên tai",
};

export function checkAbbreviations(doc: CheckDocument, profile: StandardProfile): Issue[] {
  if (profile.headerKind !== "dang") return [];
  const seen = new Set<string>();
  const issues: Issue[] = [];
  for (const p of doc.paragraphs) {
    const text = p.resolved.text;
    if (p.inTable || p.resolved.align === "center" || text === text.toUpperCase()) continue;
    const codes = findSoHieu(text).map(({ token, index }) => [index, index + token.length]);
    const fresh: string[] = [];
    for (const m of text.matchAll(TOKEN)) {
      const word = m[0];
      if (seen.has(word) || ROMAN.test(word) || FOREIGN.test(word) || COMMON.has(word)) continue;
      if (codes.some(([from, to]) => m.index >= from && m.index < to)) continue;
      // Chữ thuộc cụm viết hoa liền nhau ("CHI BỘ ẤP A") là nhấn mạnh, không phải viết tắt.
      if (/\p{Lu}{2,}\s+$/u.test(text.slice(0, m.index)) || /^\s+\p{Lu}{2,}(?!\p{Ll})/u.test(text.slice(m.index + word.length))) continue;
      seen.add(word);
      // Đã ghi "Ban Thường vụ (BTV)" hoặc "(sau đây gọi tắt là BTV)".
      const open = text.lastIndexOf("(", m.index);
      const defined = open > 0 && !text.slice(open, m.index).includes(")") && /^\s*\)/u.test(text.slice(m.index + word.length));
      if (!defined) fresh.push(word);
    }
    if (fresh.length === 0) continue;
    const example = `${KNOWN[fresh[0]] ?? "cụm từ đầy đủ"} (${fresh[0]})`;
    issues.push(
      paragraphIssue(p, {
        ruleId: "text.abbreviation",
        severity: "warning",
        message: `${fresh.map((w) => `"${w}"`).join(", ")} dùng lần đầu mà chưa giải thích: lần đầu ghi đủ cụm từ rồi đặt chữ viết tắt trong ngoặc đơn ngay sau, ví dụ "${example}".`,
        reference: REFERENCE,
        actual: fresh[0],
        expected: example,
      }),
    );
  }
  return issues;
}
