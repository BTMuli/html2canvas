import { parseColor, pack } from "../color";
import { Context } from "../../../core/context";
const parse = (v: string) => parseColor({} as Context, v);
const rgb = (color: number) => [(color >>> 24) & 255, (color >>> 16) & 255, (color >>> 8) & 255];

describe("CSS Color 4", () => {
  it.each([
    "oklch(65% 0.15 270)",
    "oklch(65% 0.15 .75turn)",
    "lab(57.9% 11.4 -53.7)",
    "color(display-p3 0.445 0.529 0.891)",
    "color(rec2020 0.522 0.557 0.892)",
  ])("converts the equivalent W3C color %s to sRGB", (color) =>
    rgb(parse(color)).forEach((channel, i) =>
      expect(Math.abs(channel - [108, 136, 234][i])).toBeLessThanOrEqual(1),
    ),
  );
  it("applies transfer functions, slash alpha and missing components", () => {
    expect(parse("color(srgb 0.5 0 1 / 50%)")).toBe(pack(128, 0, 255, 0.5));
    expect(parse("color(srgb-linear .5 none 1)")).toBe(pack(188, 0, 255, 1));
    expect(parse("oklab(.5 0 0 / .25)")).toBe(pack(99, 99, 99, 0.25));
    expect(parse("lab(50 0 0)")).toBe(pack(119, 119, 119, 1));
    expect(parse("rgb(128 0 255 / 50%)")).toBe(pack(128, 0, 255, 0.5));
    expect(parse("hsl(0 0% 0% / 50%)")).toBe(pack(0, 0, 0, 0.5));
  });
  it("does not silently interpret other color spaces as sRGB", () => {
    expect(parse("color(display-p3 .5 .3 .1)")).not.toBe(parse("color(srgb .5 .3 .1)"));
    expect(() => parse("color(unsupported .5 0 1)")).toThrow();
  });
  it.each([
    "color(xyz-d50 0.964295676 1 0.825104603)",
    "color(prophoto-rgb 1 1 1)",
    "color(a98-rgb 1 1 1)",
    "color(rec2020 1 1 1)",
  ])("maps white to white: %s", (c) => {
    expect(rgb(parse(c))).toEqual([255, 255, 255]);
  });
});
