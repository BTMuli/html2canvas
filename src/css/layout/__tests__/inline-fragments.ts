import { Context } from "../../../core/context";
import { parseInlineFragments } from "../bounds";

describe("inline layout fragments", () => {
  it("keeps valid fragment rectangles rather than unioning their bounds", () => {
    const context = { windowBounds: { left: 10, top: 20 } } as Context;
    const element = {
      getClientRects: () => [
        { left: 5, top: 6, width: 35, height: 10 },
        { left: 1, top: 18, width: 12, height: 10 },
        { left: 1, top: 30, width: 0, height: 10 },
      ],
    } as unknown as Element;
    expect(
      parseInlineFragments(context, element).map(({ left, top, width, height }) => [
        left,
        top,
        width,
        height,
      ]),
    ).toEqual([
      [15, 26, 35, 10],
      [11, 38, 12, 10],
    ]);
  });
});
