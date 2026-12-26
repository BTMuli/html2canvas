import type { Context } from "../../../core/context";
import { parseFilters } from "../filter";

const parse = (value?: string) => parseFilters({} as Context, value, 0x123456ff);

describe("computed filter lists", () => {
  it("combines adjacent blurs without moving color adjustments", () => {
    expect(parse("blur(3px) blur(4px) brightness(35%) blur(4.5px)")).toEqual([
      { name: "blur", radius: 5 },
      { name: "brightness", value: 0.35 },
      { name: "blur", radius: 4.5 },
    ]);
    expect(parse("blur() blur(0)")).toEqual([{ name: "blur", radius: 0 }]);
  });

  it("preserves repetitions, bounds and omitted amounts", () => {
    expect(
      parse(
        "contrast(1.2) grayscale(150%) invert() opacity(25%) saturate(200%) sepia(.5) invert(.2)",
      ),
    ).toEqual([
      { name: "contrast", value: 1.2 },
      { name: "grayscale", value: 1 },
      { name: "invert", value: 1 },
      { name: "opacity", value: 0.25 },
      { name: "saturate", value: 2 },
      { name: "sepia", value: 0.5 },
      { name: "invert", value: 0.2 },
    ]);
    expect(parse("hue-rotate(-.25turn) hue-rotate(0)")).toEqual([
      { name: "hue-rotate", value: -90 },
      { name: "hue-rotate", value: 0 },
    ]);
  });

  it("parses signed offsets, optional blur and computed or inherited shadow color", () => {
    expect(
      parse(
        "drop-shadow(rgba(255, 0, 0, .5) -2px 3px 4px) drop-shadow(0 1px) drop-shadow(0 0 transparent)",
      ),
    ).toEqual([
      { name: "drop-shadow", x: -2, y: 3, radius: 4, color: 0xff000080 },
      { name: "drop-shadow", x: 0, y: 1, radius: 0, color: 0x123456ff },
      { name: "drop-shadow", x: 0, y: 0, radius: 0, color: 0 },
    ]);
  });

  it("skips unsupported functions and invalid filters without losing valid neighbors", () => {
    expect(parse()).toEqual([]);
    expect(parse("none")).toEqual([]);
    expect(
      parse("blur(-1px) blur(20%) brightness(-1) hue-rotate(1px) drop-shadow(0 0 -2px)"),
    ).toEqual([]);
    expect(parse("url(#effect) grayscale(1) unknown(5) blur(3px)")).toEqual([
      { name: "grayscale", value: 1 },
      { name: "blur", radius: 3 },
    ]);
  });
});
