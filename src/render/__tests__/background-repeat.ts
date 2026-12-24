import { Bounds } from "../../css/layout/bounds";
import { BACKGROUND_REPEAT } from "../../css/property-descriptors/background-repeat";
import { calculateBackgroundRepeatPath } from "../background";

describe("background-repeat path", () => {
  const positioning = new Bounds(20, 30, 100, 80);
  const painting = new Bounds(10, 15, 130, 110);
  it("extends repeat-x across the painting box", () => {
    const path = calculateBackgroundRepeatPath(
      BACKGROUND_REPEAT.REPEAT_X,
      [5, 7],
      [25, 20],
      positioning,
      painting,
    );
    expect(path.map(({ x, y }) => [x, y])).toEqual([
      [10, 37],
      [140, 37],
      [140, 57],
      [10, 57],
    ]);
  });
  it("extends repeat-y across the painting box", () => {
    const path = calculateBackgroundRepeatPath(
      BACKGROUND_REPEAT.REPEAT_Y,
      [5, 7],
      [25, 20],
      positioning,
      painting,
    );
    expect(path.map(({ x, y }) => [x, y])).toEqual([
      [25, 15],
      [50, 15],
      [50, 125],
      [25, 125],
    ]);
  });
});
