import { Coordinate, InsetClip } from "../css/property-descriptors/clip-path";
import { Bounds } from "../css/layout/bounds";
import { CORNER, getCurvePoints } from "./bound-curves";
import { Path } from "./path";
import { Vector } from "./vector";

const resolve = (value: Coordinate, reference: number): number =>
  value.fraction * reference + value.px;

/** Resolve an inset clip against its reference box, including rounded corners. */
export const insetPath = (clip: InsetClip, box: Bounds): Path[] => {
  const [topInset, rightInset, bottomInset, leftInset] = clip.insets;
  const left = box.left + resolve(leftInset, box.width);
  const top = box.top + resolve(topInset, box.height);
  const right = box.left + box.width - resolve(rightInset, box.width);
  const bottom = box.top + box.height - resolve(bottomInset, box.height);
  const width = right - left;
  const height = bottom - top;

  if (width <= 0 || height <= 0) return [];

  let [topLeft, topRight, bottomRight, bottomLeft] = clip.radii.map((radius) => ({
    x: Math.max(0, resolve(radius.x, width)),
    y: Math.max(0, resolve(radius.y, height)),
  }));
  const factors = [
    (topLeft.x + topRight.x) / width,
    (bottomLeft.x + bottomRight.x) / width,
    (topLeft.y + bottomLeft.y) / height,
    (topRight.y + bottomRight.y) / height,
  ];
  const factor = Math.max(...factors);
  if (factor > 1) {
    topLeft = { x: topLeft.x / factor, y: topLeft.y / factor };
    topRight = { x: topRight.x / factor, y: topRight.y / factor };
    bottomRight = { x: bottomRight.x / factor, y: bottomRight.y / factor };
    bottomLeft = { x: bottomLeft.x / factor, y: bottomLeft.y / factor };
  }

  return [
    topLeft.x > 0 || topLeft.y > 0
      ? getCurvePoints(left, top, topLeft.x, topLeft.y, CORNER.TOP_LEFT)
      : new Vector(left, top),
    topRight.x > 0 || topRight.y > 0
      ? getCurvePoints(right - topRight.x, top, topRight.x, topRight.y, CORNER.TOP_RIGHT)
      : new Vector(right, top),
    bottomRight.x > 0 || bottomRight.y > 0
      ? getCurvePoints(
          right - bottomRight.x,
          bottom - bottomRight.y,
          bottomRight.x,
          bottomRight.y,
          CORNER.BOTTOM_RIGHT,
        )
      : new Vector(right, bottom),
    bottomLeft.x > 0 || bottomLeft.y > 0
      ? getCurvePoints(left, bottom - bottomLeft.y, bottomLeft.x, bottomLeft.y, CORNER.BOTTOM_LEFT)
      : new Vector(left, bottom),
  ];
};
