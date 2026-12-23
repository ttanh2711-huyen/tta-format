import { buildRegistry, defaultValues } from "../settings/formatOptions";
import { HD05 } from "../standards/hd05/profile";
import { ND30 } from "../standards/nd30/profile";
import { pageBars, pageSpecOf } from "./PageSpec";

describe("trang mẫu thu nhỏ ở tab Nhanh", () => {
  it.each([ND30, HD05])("$name: thông số lấy từ giá trị đang dùng, không viết cứng", (profile) => {
    const values = defaultValues(buildRegistry(profile));
    const spec = pageSpecOf(profile, values);
    expect(spec.marginsMm).toEqual({ top: values.marginTop, bottom: values.marginBottom, left: values.marginLeft, right: values.marginRight });
    expect(spec.facts.map((f) => f.label)).toEqual(["Lề trên, dưới", "Lề trái, phải", "Cỡ chữ", "Giãn dòng"]);
    expect(pageSpecOf(profile, { ...values, marginLeft: 35, fontSize: 13 }).facts.map((f) => f.value)).toEqual(expect.arrayContaining([expect.stringMatching(/^35 và /), "13 pt"]));
  });

  it("hai chuẩn có cùng số vạch, cùng loại theo thứ tự, để đổi chuẩn thì từng vạch trượt sang chỗ mới", () => {
    const kinds = (profile: typeof ND30) => pageBars(profile.headerKind, pageSpecOf(profile, defaultValues(buildRegistry(profile))).marginsMm).map((bar) => bar[3]);
    expect(kinds(HD05)).toEqual(kinds(ND30));
  });

  it("giãn dòng ghi đúng đơn vị của chuẩn", () => {
    const line = (profile: typeof ND30) => pageSpecOf(profile, defaultValues(buildRegistry(profile))).facts[3].value;
    expect(line(ND30)).toMatch(/^1,17 dòng$/);
    expect(line(HD05)).toMatch(/pt$/);
  });

  it.each([ND30, HD05])("$name: mọi vạch chữ nằm trong lề", (profile) => {
    const { marginsMm: m } = pageSpecOf(profile, defaultValues(buildRegistry(profile)));
    for (const [x, y, width] of pageBars(profile.headerKind, m)) {
      expect(x).toBeGreaterThanOrEqual(m.left - 0.01);
      expect(x + width).toBeLessThanOrEqual(210 - m.right + 0.01);
      expect(y).toBeGreaterThanOrEqual(m.top);
      expect(y + 5).toBeLessThanOrEqual(297 - m.bottom);
    }
  });
});
