import {
  CircleClip,
  ClipPath,
  EllipseClip,
  ShapeRadius,
  XywhClip,
} from "../css/property-descriptors/clip-path";
import { Coordinate } from "../css/types/coordinate";
import { Bounds } from "../css/layout/bounds";
import { BezierCurve } from "./bezier-curve";
import { insetPath } from "./inset";
import { Path } from "./path";
import { Vector } from "./vector";

const resolve = (value: Coordinate, reference: number): number =>
  value.fraction * reference + value.px;

const ellipsePath = (cx: number, cy: number, rx: number, ry: number): Path[] => {
  if (!(rx > 0 && ry > 0) || !isFinite(rx) || !isFinite(ry)) return [];
  const k = 0.5522847498307936;
  const right = new Vector(cx + rx, cy);
  const bottom = new Vector(cx, cy + ry);
  const left = new Vector(cx - rx, cy);
  const top = new Vector(cx, cy - ry);
  return [
    new BezierCurve(
      right,
      new Vector(cx + rx, cy + k * ry),
      new Vector(cx + k * rx, cy + ry),
      bottom,
    ),
    new BezierCurve(
      bottom,
      new Vector(cx - k * rx, cy + ry),
      new Vector(cx - rx, cy + k * ry),
      left,
    ),
    new BezierCurve(left, new Vector(cx - rx, cy - k * ry), new Vector(cx - k * rx, cy - ry), top),
    new BezierCurve(top, new Vector(cx + k * rx, cy - ry), new Vector(cx + rx, cy - k * ry), right),
  ];
};

const resolveRadius = (radius: ShapeRadius, center: number, start: number, end: number): number => {
  if (typeof radius !== "string") return resolve(radius, end - start);
  const distances = [Math.abs(center - start), Math.abs(end - center)];
  return radius === "farthest-side" ? Math.max(...distances) : Math.min(...distances);
};

const circlePath = (clip: CircleClip, box: Bounds): Path[] => {
  const cx = box.left + resolve(clip.center[0], box.width);
  const cy = box.top + resolve(clip.center[1], box.height);
  // A circle's percentage basis is the normalized diagonal of the reference box.
  const radius =
    typeof clip.radius === "string"
      ? (clip.radius === "farthest-side" ? Math.max : Math.min)(
          resolveRadius(clip.radius, cx, box.left, box.left + box.width),
          resolveRadius(clip.radius, cy, box.top, box.top + box.height),
        )
      : resolve(clip.radius, Math.sqrt((box.width * box.width + box.height * box.height) / 2));
  return ellipsePath(cx, cy, radius, radius);
};

const ellipseShapePath = (clip: EllipseClip, box: Bounds): Path[] => {
  const cx = box.left + resolve(clip.center[0], box.width);
  const cy = box.top + resolve(clip.center[1], box.height);
  const rx = resolveRadius(clip.radii[0], cx, box.left, box.left + box.width);
  const ry = resolveRadius(clip.radii[1], cy, box.top, box.top + box.height);
  return ellipsePath(cx, cy, rx, ry);
};

const xywhPath = (clip: XywhClip, box: Bounds): Path[] => {
  const left = box.left + resolve(clip.x, box.width);
  const top = box.top + resolve(clip.y, box.height);
  const width = resolve(clip.width, box.width);
  const height = resolve(clip.height, box.height);
  if (width <= 0 || height <= 0) return [];
  const zero: Coordinate = { fraction: 0, px: 0 };
  return insetPath(
    {
      type: "inset",
      box: "border-box",
      insets: [zero, zero, zero, zero],
      radii: clip.radii,
      fillRule: clip.fillRule,
    },
    new Bounds(left, top, width, height),
  );
};

export const clipPathToPath = (clip: ClipPath, box: Bounds): Path[] | null => {
  if ("points" in clip) {
    return clip.points.map(
      ([x, y]) => new Vector(box.left + resolve(x, box.width), box.top + resolve(y, box.height)),
    );
  }
  if (clip.type === "inset") return insetPath(clip, box);
  if (clip.type === "circle") return circlePath(clip, box);
  if (clip.type === "ellipse") return ellipseShapePath(clip, box);
  if (clip.type === "xywh") return xywhPath(clip, box);
  return null;
};
