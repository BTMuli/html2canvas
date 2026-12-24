import { OBJECT_FIT } from "../../css/property-descriptors/object-fit";
import { calculateObjectFitBounds, resolveObjectPosition } from "../object-fit";

describe("object-fit", () => {
  it.each([
    [OBJECT_FIT.FILL, [0, 0, 100, 100]],
    [OBJECT_FIT.CONTAIN, [0, 25, 100, 50]],
    [OBJECT_FIT.COVER, [-50, 0, 200, 100]],
    [OBJECT_FIT.NONE, [-50, 0, 200, 100]],
    [OBJECT_FIT.SCALE_DOWN, [0, 25, 100, 50]],
  ] as const)("handles %s", (fit, expected) => {
    const box = calculateObjectFitBounds(fit, "50% 50%", 200, 100, 100, 100);
    expect(box && [box.left, box.top, box.width, box.height]).toEqual(expected);
  });
  it("does not enlarge scale-down", () => {
    const box = calculateObjectFitBounds(OBJECT_FIT.SCALE_DOWN, "right bottom", 25, 20, 100, 100);
    expect(box && [box.left, box.top, box.width, box.height]).toEqual([75, 80, 25, 20]);
  });
  it("preserves non-centered and edge-offset positions, including negative free width", () => {
    expect(resolveObjectPosition("left top", -100, 50)).toEqual([0, 0]);
    expect(resolveObjectPosition("25% 80%", -100, 50)).toEqual([-25, 40]);
    expect(resolveObjectPosition("right 10px bottom 5px", -100, 50)).toEqual([-110, 45]);
    expect(resolveObjectPosition("calc(100% - 10px) 0px", -100, 50)).toEqual([-110, 0]);
    expect(resolveObjectPosition("top left", 20, 40)).toEqual([0, 0]);
  });
  it("skips zero and non-finite dimensions", () => {
    expect(calculateObjectFitBounds(OBJECT_FIT.COVER, "center", 0, 100, 100, 100)).toBeNull();
    expect(
      calculateObjectFitBounds(OBJECT_FIT.COVER, "center", Infinity, 100, 100, 100),
    ).toBeNull();
  });
});
