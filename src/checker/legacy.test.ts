import { rewriteLegacy } from "../ooxml/legacyRewrite";
import { countLegacy } from "../office/legacyGuard";
import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import { runChecks } from "./engine";
import { applyFix } from "./fixes";
import { convertLegacy, legacyKind } from "./legacyEncoding";
import { allRules, needsReview } from "./ruleSets";
import { change, partyReport, report } from "./testDocs";

describe("chuyển mã phông cũ", () => {
  it("nhận ra bộ mã theo tên phông", () => {
    expect([".VnTime", ".VnArialH", "VNI-Times", "Times New Roman", undefined].map(legacyKind)).toEqual(["tcvn3", "tcvn3", "vni", undefined, undefined]);
  });

  it("TCVN3: từng byte thành một chữ; phông đuôi H thì in hoa", () => {
    expect(convertLegacy("C\u00e9ng h\u00dfa x\u00b7 h\u00e9i ch\u00f1 ngh\u00dca Vi\u00d6t Nam", ".VnTime")).toBe("Cộng hòa xã hội chủ nghĩa Việt Nam");
    expect(convertLegacy("\u00a7\u00e9c l\u00cbp - T\u00f9 do - H\u00b9nh ph\u00f3c", ".VnTime")).toBe("Độc lập - Tự do - Hạnh phúc");
    expect(convertLegacy("ch\u00f1 tr\u00ad\u00eang", ".VnTime")).toBe("chủ trường");
    expect(convertLegacy("quy\u00d5t \u00ae\u00deNH", ".VnTimeH")).toBe("QUYẾT ĐỊNH");
  });

  it("VNI: chữ ghép dấu, chữ một ký tự, giữ chữ hoa", () => {
    expect(convertLegacy("Coäng hoøa xaõ hoäi chuû nghóa Vieät Nam", "VNI-Times")).toBe("Cộng hòa xã hội chủ nghĩa Việt Nam");
    expect(convertLegacy("ÑOÄC LAÄP - TÖÏ DO - HAÏNH PHUÙC", "VNI-Times")).toBe("ĐỘC LẬP - TỰ DO - HẠNH PHÚC");
    expect(convertLegacy("đường", "VNI-Times")).toBe("đường");
    expect(convertLegacy("Thöïc hieän keá hoaïch phoøng, choáng thieân tai naêm", "VNI-Times")).toBe("Thực hiện kế hoạch phòng, chống thiên tai năm");
  });

  it("chữ đã là Unicode hoặc phông thường thì giữ nguyên", () => {
    expect(convertLegacy("Cộng hòa", ".VnTime")).toBe("Cộng hòa");
    expect(convertLegacy("Cafe \u00a9", "Times New Roman")).toBe("Cafe \u00a9");
  });
});

const OLD = { fontName: ".VnTime", legacyFonts: [".VnTime"], unicodeText: "Đơn vị đã kiểm tra các tuyến đê." };

describe("bộ kiểm tra với đoạn phông cũ", () => {
  it("chỉ báo chuyển mã cho đoạn đó, không sửa phông đơn thuần", () => {
    const doc = change(report(), /^Trong quý I/u, { text: "\u00a7\u00ac n v\u00de", ...OLD });
    const index = doc.paragraphs.find((p) => p.resolved.legacyFonts)!.index;
    const issues = runChecks(doc, ND30, allRules(ND30)).filter((i) => i.location.kind === "paragraph" && i.location.index === index);
    expect(issues.map((i) => i.ruleId)).toEqual(["font.legacy"]);
    expect(issues[0].expected).toBe(OLD.unicodeText);
    expect(needsReview("font.legacy")).toBe(true);
    const fixed = applyFix(doc, issues[0].fix!).paragraphs[index].resolved;
    expect([fixed.text, fixed.fontName, fixed.legacyFonts]).toEqual([OLD.unicodeText, "Times New Roman", undefined]);
  });
});

describe("tờ trình của Đảng", () => {
  const letter = (type: string): ReturnType<typeof partyReport> => {
    const doc = change(partyReport(), /^BÁO CÁO$/u, { text: type });
    return change(doc, /^Trong quý I/u, { text: "Kính gửi: Đảng ủy A" });
  };
  const found = (doc: ReturnType<typeof partyReport>): string[] => runChecks(doc, HD05, allRules(HD05)).filter((i) => i.ruleId === "header.kinhGui.toTrinh").map((i) => `${i.actual}>${i.expected}`);

  it("ghi Kính gửi thì báo và sửa thành Kính trình; loại khác thì không", () => {
    expect(found(letter("TỜ TRÌNH"))).toEqual(["Kính gửi>Kính trình"]);
    expect(found(letter("BÁO CÁO"))).toEqual([]);
  });
});

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const font = (name: string): string => `<w:rFonts w:ascii="${name}" w:hAnsi="${name}"/>`;
const pkg = (body: string, styles = ""): string => `<pkg ${W}><w:document><w:body>${body}</w:body></w:document><w:styles>${styles}</w:styles></pkg>`;

describe("ghi lại OOXML khi chuyển mã", () => {
  it("đổi chữ và phông của run phông cũ, giữ đậm; run khác giữ nguyên", () => {
    const xml = pkg(`<w:p><w:r><w:rPr>${font(".VnTime")}<w:b/></w:rPr><w:t>C\u00e9ng h\u00dfa</w:t></w:r><w:r><w:rPr>${font("Arial")}</w:rPr><w:t>\u00a9 2026</w:t></w:r></w:p>`);
    const out = rewriteLegacy(xml);
    expect(out.changed).toBe(1);
    expect(out.xml).toContain(">Cộng hòa</w:t>");
    expect(out.xml).toContain(">\u00a9 2026</w:t>");
    expect(out.xml).toContain('w:ascii="Times New Roman"');
    expect(out.xml).toContain("<w:b/>");
    expect(countLegacy(xml)).toBe(1);
    expect(countLegacy(out.xml)).toBe(0);
  });

  it("phông đặt ở style, chữ ư ghi thành softHyphen, dấu VNI tách sang run sau", () => {
    const styles = `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr>${font(".VnTime")}</w:rPr></w:style>`;
    const inherited = rewriteLegacy(pkg(`<w:p><w:r><w:t>Th</w:t><w:softHyphen/><w:t> k\u00fd</w:t></w:r></w:p>`, styles));
    expect(inherited.xml).toContain(">ư</w:t>");
    expect(inherited.xml).toContain(">Th</w:t>");
    expect(countLegacy(pkg(`<w:p><w:r><w:t>\u00a7\u00e9c</w:t></w:r></w:p>`, styles))).toBe(1);
    const split = rewriteLegacy(pkg(`<w:p><w:r><w:rPr>${font("VNI-Times")}</w:rPr><w:t>ho</w:t></w:r><w:r><w:rPr>${font("VNI-Times")}</w:rPr><w:t>øa bình</w:t></w:r></w:p>`));
    expect(split.xml).toContain(">hò</w:t>");
    expect(split.xml).toContain(">a bình</w:t>");
  });

  it("văn bản Unicode không đổi gì", () => {
    const xml = pkg(`<w:p><w:r><w:rPr>${font("Times New Roman")}</w:rPr><w:t>Cộng hòa</w:t></w:r></w:p>`);
    expect(rewriteLegacy(xml)).toEqual({ xml, changed: 0 });
  });
});
