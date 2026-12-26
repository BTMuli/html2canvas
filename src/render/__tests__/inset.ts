import { parseClipPath } from "../../css/property-descriptors/clip-path";
import { Bounds } from "../../css/layout/bounds";
import { isBezierCurve } from "../bezier-curve";
import { insetPath } from "../inset";
import { isVector } from "../vector";

describe("inset clip paths", () => {
  const box = new Bounds(10, 20, 100, 80);

  it("resolves pixel and percentage offsets against the reference box", () => {
    const clip = parseClipPath("inset(10px 20% 25% 4px)");
    if (!clip || !("insets" in clip)) throw new Error("Expected inset clip");

    const path = insetPath(clip, box);
    expect(path).toHaveLength(4);
    expect(path.every(isVector)).toBe(true);
    expect(path).toMatchObject([
      { x: 14, y: 30 },
      { x: 90, y: 30 },
      { x: 90, y: 80 },
      { x: 14, y: 80 },
    ]);
  });

  it("creates rounded corners and returns an empty path when the inset collapses", () => {
    const rounded = parseClipPath("inset(4px round 8px 12px)");
    if (!rounded || !("insets" in rounded)) throw new Error("Expected inset clip");
    expect(insetPath(rounded, box).every(isBezierCurve)).toBe(true);

    const collapsed = parseClipPath("inset(60px 50px)");
    if (!collapsed || !("insets" in collapsed)) throw new Error("Expected inset clip");
    expect(insetPath(collapsed, box)).toEqual([]);
  });
});
