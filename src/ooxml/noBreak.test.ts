import { breakableSoHieu, foldNoBreak, NO_BREAK_HYPHEN, rewriteNoBreak, soHieuTokens, wText } from "./noBreak";

const NB = "</w:t><w:noBreakHyphen/><w:t xml:space=\"preserve\">";

describe("nhận diện số hiệu văn bản", () => {
  it.each([
    ["theo Nghị định số 30/2020/NĐ-CP ngày 05/3/2020", "30/2020/NĐ-CP"],
    ["Số: 12/QĐ-UBND", "12/QĐ-UBND"],
    ["Số:        /CCTL-ĐĐPCTT", "/CCTL-ĐĐPCTT"],
    ["Số 05-HD/VPTW", "05-HD/VPTW"],
    ["Công văn 45/UBND-VX", "45/UBND-VX"],
    ["Tờ trình 123/TTr-CCTL", "123/TTr-CCTL"],
    ["Kế hoạch 15/KH-CCTL-ĐĐPCTT.", "15/KH-CCTL-ĐĐPCTT"],
  ])("%s → %s", (text, token) => {
    expect(soHieuTokens(text)).toEqual([token]);
    expect(breakableSoHieu(text)).toEqual([token]);
  });

  it("không nhầm ngày tháng, phân số, cụm chữ thường có dấu gạch", () => {
    for (const text of ["ngày 05/3/2020", "tỷ lệ 3/4", "kinh tế-xã hội và/hoặc khác", "từ 2020-2025", "24/7", "Luật số 03/2024/QH15"]) {
      expect(breakableSoHieu(text)).toEqual([]);
    }
  });

  it("số hiệu đã dùng gạch nối không ngắt thì không còn bị báo", () => {
    const text = `Số: 05/QĐ${NO_BREAK_HYPHEN}UBND`;
    expect(soHieuTokens(text)).toEqual([`05/QĐ${NO_BREAK_HYPHEN}UBND`]);
    expect(breakableSoHieu(text)).toEqual([]);
  });

  it("foldNoBreak đưa U+2011 về dấu gạch nối thường", () => {
    expect(foldNoBreak(`NĐ${NO_BREAK_HYPHEN}CP`)).toBe("NĐ-CP");
  });
});

describe("wText: chữ của run khi dựng OOXML", () => {
  it("chữ không có số hiệu: một thẻ w:t như trước, có thoát ký tự XML", () => {
    expect(wText("A & B <x>")).toBe('<w:t xml:space="preserve">A &amp; B &lt;x&gt;</w:t>');
    expect(wText("Độc lập - Tự do - Hạnh phúc")).toBe('<w:t xml:space="preserve">Độc lập - Tự do - Hạnh phúc</w:t>');
  });

  it("dấu '-' trong số hiệu thành w:noBreakHyphen, chữ quanh đó giữ nguyên", () => {
    expect(wText("Số: 05/UBND-VP")).toBe(`<w:t xml:space="preserve">Số: 05/UBND${NB}VP</w:t>`);
    expect(wText("Số 05-HD/VPTW")).toBe(`<w:t xml:space="preserve">Số 05${NB}HD/VPTW</w:t>`);
    expect(wText("15/KH-CCTL-ĐĐPCTT")).toBe(`<w:t xml:space="preserve">15/KH${NB}CCTL${NB}ĐĐPCTT</w:t>`);
  });

  it("dấu gạch nối ngoài số hiệu không bị đổi", () => {
    expect(wText("Chi cục - Sở theo 30/2020/NĐ-CP - xong")).toBe(`<w:t xml:space="preserve">Chi cục - Sở theo 30/2020/NĐ${NB}CP - xong</w:t>`);
  });

  it("ký tự U+001E (gạch nối không ngắt của Word) và U+2011 trong số hiệu thành w:noBreakHyphen", () => {
    expect(wText("Số: 05/QĐ\u001EUBND")).toBe(`<w:t xml:space="preserve">Số: 05/QĐ${NB}UBND</w:t>`);
    expect(wText(`Số: 05/QĐ${NO_BREAK_HYPHEN}UBND`)).toBe(`<w:t xml:space="preserve">Số: 05/QĐ${NB}UBND</w:t>`);
  });
});

describe("rewriteNoBreak: sửa OOXML có sẵn của đoạn", () => {
  const run = (text: string) => `<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;

  it("đổi dấu '-' của số hiệu, giữ định dạng run và chữ khác", () => {
    const result = rewriteNoBreak(`<w:p>${run("Căn cứ Nghị định số 30/2020/NĐ-CP ngày 05/3/2020 &amp; khác;")}</w:p>`);
    expect(result.changed).toBe(1);
    expect(result.xml).toBe(`<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Căn cứ Nghị định số 30/2020/NĐ${NB}CP ngày 05/3/2020 &amp; khác;</w:t></w:r></w:p>`);
  });

  it("chạy lại trên kết quả thì không đổi gì thêm", () => {
    const once = rewriteNoBreak(`<w:p>${run("30/2020/NĐ-CP")}</w:p>`);
    expect(once.changed).toBe(1);
    expect(rewriteNoBreak(once.xml)).toEqual({ xml: once.xml, changed: 0 });
  });

  it("đoạn không có số hiệu: giữ nguyên từng ký tự; không đụng w:tab, w:tbl", () => {
    const xml = `<w:tbl><w:tr><w:tc><w:p><w:r><w:tab/><w:t>Độc lập - Tự do</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`;
    expect(rewriteNoBreak(xml)).toEqual({ xml, changed: 0 });
  });

  it("số hiệu chia qua hai run thì không sửa được và không được tính", () => {
    const xml = `<w:p>${run("30/2020/NĐ-")}${run("CP")}</w:p>`;
    expect(rewriteNoBreak(xml).changed).toBe(0);
  });
});

describe("dòng nơi lưu: chữ viết tắt đơn vị, người soạn thảo", () => {
  it("dấu '-' trước chữ viết tắt người soạn không ngắt dòng; dấu gạch đầu dòng giữ nguyên", () => {
    expect(wText("- Lưu: VT, ĐĐPCTT-TTA.")).toBe(`<w:t xml:space="preserve">- Lưu: VT, ĐĐPCTT${NB}TTA.</w:t>`);
    expect(wText("- Lưu: VT, CCTL-ĐĐPCTT-TTA (02).").match(/<w:noBreakHyphen\/>/g)).toHaveLength(2);
    expect(breakableSoHieu("- Lưu: VT, ĐĐPCTT-TTA.")).toEqual(["ĐĐPCTT-TTA"]);
    expect(breakableSoHieu(`- Lưu: VT, ĐĐPCTT${NO_BREAK_HYPHEN}TTA.`)).toEqual([]);
  });

  it("ký hiệu người soạn của văn bản Đảng", () => {
    expect(wText("PCTT-TTA-05b", true).match(/<w:noBreakHyphen\/>/g)).toHaveLength(2);
  });

  it("câu thường và nơi nhận khác không bị đụng", () => {
    for (const text of ["Lưu ý: các đơn vị A-B phối hợp", "- Phòng Tài chính - Kế hoạch;", "- Đảng ủy A-B;", "Lưu trữ hồ sơ A-B"]) expect(breakableSoHieu(text)).toEqual([]);
  });
});
