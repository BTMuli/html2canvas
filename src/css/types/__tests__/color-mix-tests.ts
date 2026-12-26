import { Context } from "../../../core/context";
import { boxShadow } from "../../property-descriptors/box-shadow";
import { Parser } from "../../syntax/parser";
import { CSSLinearGradientImage, image } from "../image";
import { pack, parseColor } from "../color";

const context = {} as Context;
const parse = (value: string) => parseColor(context, value);

describe("color-mix()", () => {
  it("uses explicit, omitted, and leading percentages", () => {
    expect(parse("color-mix(in srgb, red, blue)")).toBe(pack(128, 0, 128, 1));
    expect(parse("color-mix(in srgb, red 25%, blue)")).toBe(pack(64, 0, 191, 1));
    expect(parse("color-mix(in srgb, 25% red, blue 75%)")).toBe(pack(64, 0, 191, 1));
  });

  it("normalizes weights above 100% and reduces opacity below 100%", () => {
    expect(parse("color-mix(in srgb, red 24%, blue 60%)")).toBe(pack(73, 0, 182, 0.84));
    expect(parse("color-mix(in srgb, red 80%, blue 40%)")).toBe(pack(170, 0, 85, 1));
    expect(parse("color-mix(in srgb, red 25%, blue 25%)")).toBe(pack(128, 0, 128, 0.5));
    expect(parse("color-mix(in srgb, red 0%, blue 0%)")).toBe(pack(0, 0, 0, 0));
  });

  it("premultiplies semitransparent and transparent colors", () => {
    expect(parse("color-mix(in srgb, rgba(255, 0, 0, 50%), blue)")).toBe(pack(85, 0, 170, 0.75));
    expect(parse("color-mix(in srgb, transparent 50%, red 50%)")).toBe(pack(255, 0, 0, 0.5));
  });

  it("supports nested mixes and modern color inputs", () => {
    expect(parse("color-mix(in srgb, color-mix(in srgb, red 25%, blue) 50%, white 50%)")).toBe(
      pack(159, 128, 223, 1),
    );
    expect(parse("color-mix(in srgb, color(srgb 0.5 0 1), red)")).toBe(pack(191, 0, 128, 1));
    expect(parse("color-mix(in srgb, rgb(50% 0% 0%), red)")).toBe(pack(191, 0, 0, 1));
    expect(parse("color-mix(in srgb, rgb(300 0 0), black)")).toBe(pack(128, 0, 0, 1));
    expect(parse("color-mix(in srgb, hsl(240 100% 50%), #f00)")).toBe(pack(128, 0, 128, 1));
  });

  it("mixes in linear sRGB and Oklab", () => {
    expect(parse("color-mix(in srgb-linear, black, white)")).toBe(pack(188, 188, 188, 1));
    expect(parse("color-mix(in oklab, red, blue)")).toBe(pack(140, 83, 162, 1));
    expect(parse("color-mix(red, blue)")).toBe(pack(140, 83, 162, 1));
  });

  it.each([
    "color-mix(in srgb, red -10%, blue)",
    "color-mix(in srgb, red 101%, blue)",
    "color-mix(in srgb, red, unknown)",
    "color-mix(in unknown, red, blue)",
    "color-mix(in srgb, red, blue,)",
    "color-mix(in srgb, red 10% 20%, blue)",
    "color-mix(in srgb, red,)",
    "color-mix(in srgb, red, blue, white)",
  ])("rejects malformed color-mix() syntax: %s", (value) => {
    expect(() => parse(value)).toThrow();
  });

  it("parses raw mixes in gradients and shadows", () => {
    const gradient = image.parse(
      context,
      Parser.parseValue("linear-gradient(color-mix(in srgb, red, blue), white)"),
    ) as CSSLinearGradientImage;
    expect(gradient.stops[0].color).toBe(pack(128, 0, 128, 1));

    const shadows = boxShadow.parse(
      context,
      Parser.parseValues("color-mix(in srgb, red, blue) 1px 2px"),
    );
    expect(shadows[0]).toMatchObject({ color: pack(128, 0, 128, 1) });
  });
});
