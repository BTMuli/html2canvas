import { CSSFunction, Parser } from "../../../syntax/parser";
import { Context } from "../../../../core/context";
import { CSSImageType, CSSRadialShape, CSSRadialExtent } from "../../image";
import { color } from "../../color";
import { conicGradient } from "../conic-gradient";
import { repeatingLinearGradient } from "../repeating-linear-gradient";
import { repeatingRadialGradient } from "../repeating-radial-gradient";

const parse = (value: string): CSSFunction => Parser.parseValues(value)[0] as CSSFunction;

describe("extended gradients", () => {
  it("marks repeating linear gradients without changing their stop list", () => {
    const image = repeatingLinearGradient(
      {} as Context,
      parse("repeating-linear-gradient(90deg, red 0 20px, blue 20px 40px)").values,
    );
    expect(image.type).toBe(CSSImageType.REPEATING_LINEAR_GRADIENT);
    expect(image.stops).toHaveLength(4);
    expect(image.stops[1].color).toBe(color.parse({} as Context, Parser.parseValue("red")));
  });

  it("marks repeating radial gradients and keeps the center position", () => {
    const image = repeatingRadialGradient(
      {} as Context,
      parse("repeating-radial-gradient(circle at 25% 75%, red 0 5px, blue 5px 10px)").values,
    );
    expect(image.type).toBe(CSSImageType.REPEATING_RADIAL_GRADIENT);
    expect(image.position.map((value) => value.number)).toEqual([25, 75]);
    expect(image.stops).toHaveLength(4);
  });

  it("distinguishes two-position stops from explicit ellipse dimensions", () => {
    const image = repeatingRadialGradient(
      {} as Context,
      parse("repeating-radial-gradient(red 0 20%,blue 20% 40%)").values,
    );
    expect(image.shape).toBe(CSSRadialShape.ELLIPSE);
    expect(image.size).toBe(CSSRadialExtent.FARTHEST_CORNER);
    expect(image.stops).toHaveLength(4);
  });

  it("parses conic angle, position and angular stops", () => {
    const image = conicGradient(
      {} as Context,
      parse("conic-gradient(from 90deg at 25% 75%, red 0deg, blue 180deg)").values,
    );
    expect(image.type).toBe(CSSImageType.CONIC_GRADIENT);
    expect(image.angle).toBeCloseTo(Math.PI / 2);
    expect(image.position.map((value) => value.number)).toEqual([25, 75]);
    expect(image.stops.map((stop) => stop.stop?.number)).toEqual([0, 50]);
  });
});
