import { rewriteKeepNext } from "./keepNext";

const pkg = (paragraph: string) => `<pkg:package><pkg:part pkg:name="/word/styles.xml"><w:styles><w:style><w:pPr><w:keepLines/></w:pPr></w:style></w:styles></pkg:part><pkg:part pkg:name="/word/document.xml"><w:document><w:body>${paragraph}<w:sectPr><w:pgSz w:w="11906"/></w:sectPr></w:body></w:document></pkg:part></pkg:package>`;

describe("rewriteKeepNext: đặt Keep with next cho đoạn trong gói OOXML", () => {
  it("đoạn không có w:pPr: thêm w:pPr chứa w:keepNext", () => {
    const r = rewriteKeepNext(pkg("<w:p><w:r><w:t>Nội dung</w:t></w:r></w:p>"));
    expect(r.changed).toBe(1);
    expect(r.xml).toContain("<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:t>Nội dung</w:t></w:r></w:p>");
  });

  it("w:pPr rỗng tự đóng", () => {
    expect(rewriteKeepNext(pkg("<w:p><w:pPr/><w:r><w:t>A</w:t></w:r></w:p>")).xml).toContain("<w:p><w:pPr><w:keepNext/></w:pPr><w:r>");
  });

  it("đặt đúng thứ tự lược đồ: sau w:pStyle, trước w:spacing, w:jc, w:rPr", () => {
    const r = rewriteKeepNext(pkg('<w:p><w:pPr><w:pStyle w:val="ND30NoiDung"/><w:spacing w:before="0"/><w:jc w:val="both"/></w:pPr><w:r><w:t>A</w:t></w:r></w:p>'));
    expect(r.xml).toContain('<w:pPr><w:pStyle w:val="ND30NoiDung"/><w:keepNext/><w:spacing w:before="0"/><w:jc w:val="both"/></w:pPr>');
    const noStyle = rewriteKeepNext(pkg('<w:p><w:pPr><w:spacing w:before="0"/><w:jc w:val="both"/></w:pPr><w:r><w:t>A</w:t></w:r></w:p>'));
    expect(noStyle.xml).toContain('<w:pPr><w:keepNext/><w:spacing w:before="0"/><w:jc w:val="both"/></w:pPr>');
    const afterLines = rewriteKeepNext(pkg('<w:p><w:pPr><w:keepLines/><w:jc w:val="both"/></w:pPr><w:r><w:t>A</w:t></w:r></w:p>'));
    expect(afterLines.xml).toContain("<w:pPr><w:keepNext/><w:keepLines/><w:jc");
  });

  it("đã có w:keepNext thì không đổi; w:keepNext w:val=0 được bật lại", () => {
    const has = pkg("<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:t>A</w:t></w:r></w:p>");
    expect(rewriteKeepNext(has)).toEqual({ xml: has, changed: 0 });
    const off = rewriteKeepNext(pkg('<w:p><w:pPr><w:keepNext w:val="0"/></w:pPr><w:r><w:t>A</w:t></w:r></w:p>'));
    expect(off.changed).toBe(1);
    expect(off.xml).toContain("<w:pPr><w:keepNext/></w:pPr>");
  });

  it("chỉ đụng đoạn đầu của phần thân, không đụng w:pPr trong phần styles, giữ w:sectPr", () => {
    const r = rewriteKeepNext(pkg('<w:p w:rsidR="00A1"><w:r><w:t>Một</w:t></w:r></w:p>'));
    expect(r.xml).toContain('<w:p w:rsidR="00A1"><w:pPr><w:keepNext/></w:pPr>');
    expect(r.xml).toContain("<w:style><w:pPr><w:keepLines/></w:pPr></w:style>");
    expect(r.xml).toContain('<w:sectPr><w:pgSz w:w="11906"/></w:sectPr>');
  });

  it("không có phần thân hoặc không có đoạn: không đổi", () => {
    expect(rewriteKeepNext("<x/>")).toEqual({ xml: "<x/>", changed: 0 });
    const noP = "<w:document><w:body><w:sectPr/></w:body></w:document>";
    expect(rewriteKeepNext(noP)).toEqual({ xml: noP, changed: 0 });
  });
});
