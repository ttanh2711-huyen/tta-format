import type { StandardProfile } from "../standards/types";
import { docTypeOf, locateComponents, plain } from "./componentMap";
import type { CheckDocument, CheckParagraph } from "./types";

/**
 * Đọc thông tin cơ quan từ khối đầu, khối cuối của văn bản đang mở để điền sẵn hồ sơ cơ quan. Chỉ lấy đúng chữ đang có
 * trong văn bản; ô không nhận ra thì để trống cho người dùng tự nhập.
 */
export interface FoundAgency {
  parentLines: string[];
  issuerLines: string[];
  place: string;
  abbrs: string;
  positionLines: string[];
  signerName: string;
}

const linesOf = (p: CheckParagraph): string[] => (p.resolved.breakLines ?? [p.resolved.text]).map((line) => line.replace(/\s+/g, " ").trim()).filter((line) => /\p{L}/u.test(line));

export function agencyFromDocument(doc: CheckDocument, profile: StandardProfile): FoundAgency {
  const found = locateComponents(doc, profile);
  const date = found.date ? plain(found.date) : "";
  const place = /^\s*([^,\d]{2,60}),\s*ngày/iu.exec(date.replace(/\s+/g, " "))?.[1].trim() ?? "";
  // Ký hiệu sau dấu "/": văn bản có tên loại thì nhóm đầu là chữ viết tắt tên loại, chuẩn Đảng ghi tên loại trước dấu "/".
  const symbol = /\/\s*([\p{Lu}\d&]+(?:\s*[-–]\s*[\p{Lu}\d&]+)*)/u.exec(found.so ? found.so.resolved.text : "")?.[1] ?? "";
  const parts = symbol.split(/\s*[-–]\s*/u).filter((part) => part !== "");
  const dropType = profile.headerKind === "quocHieu" && found.typeTitle !== undefined && docTypeOf(found.typeTitle, profile) !== undefined;
  return {
    parentLines: found.parents.flatMap(linesOf),
    issuerLines: found.issuer.flatMap(linesOf),
    place,
    abbrs: (dropType ? parts.slice(1) : parts).join("-"),
    positionLines: found.positions.flatMap(linesOf),
    signerName: found.signer ? linesOf(found.signer).join(" ") : "",
  };
}
