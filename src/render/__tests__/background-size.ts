import { Bounds } from "../../css/layout/bounds";
import { BACKGROUND_SIZE } from "../../css/property-descriptors/background-size";
import { TokenType } from "../../css/syntax/tokenizer";
import { calculateBackgroundSize, isRenderableSize } from "../background";

describe("background dimensions", () => {
  it("does not paint empty or non-finite images", () => {
    expect(isRenderableSize(0, 1)).toBe(false);
    expect(isRenderableSize(NaN, 1)).toBe(false);
    expect(isRenderableSize(1, Infinity)).toBe(false);
    expect(isRenderableSize(0.2, 0.5)).toBe(true);
  });
  it("does not divide by invalid intrinsic aspect ratios", () => {
    const size = [{ type: TokenType.IDENT_TOKEN, value: BACKGROUND_SIZE.CONTAIN }] as const;
    expect(
      calculateBackgroundSize([...size], [null, null, NaN], new Bounds(0, 0, 100, 80)),
    ).toEqual([100, 80]);
    expect(calculateBackgroundSize([...size], [null, null, 0], new Bounds(0, 0, 100, 80))).toEqual([
      100, 80,
    ]);
  });
});
