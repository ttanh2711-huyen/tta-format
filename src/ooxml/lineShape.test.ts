import { readParagraph } from "../rules/docModel";
import { rewriteTitleLine, titleLineRun } from "./lineShape";

const pack = (p: string): string => `<pkg:package><pkg:part><pkg:xmlData><w:document><w:body>${p}<w:p><w:r><w:t>đoạn sau</w:t></w:r></w:p></w:body></w:document></pkg:xmlData></pkg:part></pkg:package>`;
const first = (xml: string): string => /<w:p[\s>][\s\S]*?<\/w:p>/.exec(xml)![0];
const SUBJECT = '<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Kết quả thực hiện nhiệm vụ</w:t></w:r>';

describe("rewriteTitleLine: kẻ đường dưới trích yếu của văn bản có sẵn", () => {
  it("thêm đường thẳng ở cuối đoạn trích yếu, đo từ dòng chữ cuối cùng; chữ và đoạn sau giữ nguyên", () => {
    const { xml, changed } = rewriteTitleLine(pack(`<w:p><w:pPr><w:jc w:val="center"/></w:pPr>${SUBJECT}</w:p>`), 40, 14);
    expect(changed).toBe(1);
    const p = first(xml);
    expect(p.indexOf("w:drawing")).toBeGreaterThan(p.indexOf("Kết quả"));
    expect(p).toContain('<wp:positionV relativeFrom="line">');
    expect(p).toContain("<wp:align>center</wp:align>");
    expect(readParagraph(p)).toMatchObject({ text: "Kết quả thực hiện nhiệm vụ", floatingLinesMm: [40] });
    expect(xml).toContain("đoạn sau");
  });

  it("vẽ lại: bỏ đường cũ kiểu mới và kiểu .doc, không để hai đường", () => {
    for (const old of [titleLineRun(90), '<w:r><w:pict><v:line id="a" from="36pt,2pt" to="144pt,2pt"/></w:pict></w:r>']) {
      const { xml } = rewriteTitleLine(pack(`<w:p>${old}${SUBJECT}</w:p>`), 40, 14);
      expect(readParagraph(first(xml)).floatingLinesMm).toEqual([40]);
    }
  });

  it("đoạn trống chứa đường kẻ: đo từ đỉnh đoạn", () => {
    const { xml } = rewriteTitleLine(pack(`<w:p>${titleLineRun(90)}</w:p>`), 40, 14);
    expect(first(xml)).toContain('<wp:positionV relativeFrom="paragraph">');
  });

  it("đoạn có hình khác thì không đụng vào", () => {
    for (const shape of ['<w:r><w:drawing><wp:inline/></w:drawing></w:r>', '<w:r><w:pict><v:group><v:line from="0,0" to="1,1"/></v:group></w:pict></w:r>']) {
      const xml = pack(`<w:p>${shape}${SUBJECT}</w:p>`);
      expect(rewriteTitleLine(xml, 40, 14)).toEqual({ xml, changed: 0 });
    }
  });
});
