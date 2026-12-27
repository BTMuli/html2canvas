import { Context } from "../../../core/context";
import { CSSImageType } from "../../types/image";
import { parseMaskImage } from "../mask-image";

describe("mask layers", () => {
  it("keeps none placeholders and preloads URL sources", () => {
    const addImage = jest.fn();
    const context = { cache: { addImage } } as unknown as Context;
    const layers = parseMaskImage(
      context,
      'url("mask.png"), none, linear-gradient(black,transparent)',
    );
    expect(addImage).toHaveBeenCalledWith("mask.png");
    expect(layers.map((layer) => layer?.type ?? null)).toEqual([
      CSSImageType.URL,
      null,
      CSSImageType.LINEAR_GRADIENT,
    ]);
  });
  it.each(["none", "none, none", "linear-gradient(black,transparent),unsupported(mask)"])(
    "does not apply a partial mask for %s",
    (value) => {
      expect(parseMaskImage({} as Context, value)).toEqual([]);
    },
  );
});
