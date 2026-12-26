import { Bounds } from "../../css/layout/bounds";
import { GradientMask } from "../../css/property-descriptors/mask-image";
import { asString } from "../../css/types/color";
import {
  calculateGradientDirection,
  calculateRadius,
  processColorStops,
} from "../../css/types/functions/gradient";
import { isLinearGradient } from "../../css/types/image";
import { FIFTY_PERCENT, getAbsoluteValue } from "../../css/types/length-percentage";

// Mask the composited subtree once, after filters. The mask uses the element's
// local border box, while the layer may have been cropped in bitmap space.
export const applyGradientMask = (
  layer: HTMLCanvasElement,
  mask: GradientMask,
  bounds: Bounds,
  matrix: DOMMatrix,
  left: number,
  top: number,
): void => {
  const ctx = layer.getContext("2d");
  if (!ctx) return;
  const { width, height } = bounds;
  ctx.save();
  ctx.setTransform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e - left, matrix.f - top);
  ctx.translate(bounds.left, bounds.top);
  ctx.globalCompositeOperation = "destination-in";
  let gradient: CanvasGradient;
  let length: number;
  let ratio = 1;
  let offset = 0;
  if (isLinearGradient(mask)) {
    const [distance, x0, x1, y0, y1] = calculateGradientDirection(mask.angle, width, height);
    gradient = ctx.createLinearGradient(x0, y0, x1, y1);
    length = distance;
  } else {
    const position = mask.position.length ? mask.position : [FIFTY_PERCENT];
    const x = getAbsoluteValue(position[0], width);
    const y = getAbsoluteValue(position[position.length - 1], height);
    const [rx, ry] = calculateRadius(mask, x, y, width, height);
    if (!(rx > 0 && ry > 0 && isFinite(rx) && isFinite(ry))) {
      ctx.restore();
      return;
    }
    ratio = ry / rx;
    offset = y * (1 - ratio);
    ctx.translate(0, offset);
    ctx.scale(1, ratio);
    gradient = ctx.createRadialGradient(x, y, 0, x, y, rx);
    length = rx;
  }
  processColorStops(mask.stops, length).forEach(({ stop, color }) =>
    gradient.addColorStop(stop, asString(color)),
  );
  ctx.fillStyle = gradient;
  ctx.fillRect(0, -offset / ratio, width, height / ratio);
  ctx.restore();
};
