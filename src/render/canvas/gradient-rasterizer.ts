import {
  CSSGradientImage,
  CSSImageType,
  UnprocessedGradientColorStop,
} from "../../css/types/image";
import {
  calculateGradientDirection,
  calculateRadius,
  processColorStops,
} from "../../css/types/functions/gradient";
import { FIFTY_PERCENT, getAbsoluteValue } from "../../css/types/length-percentage";
import { asString, pack } from "../../css/types/color";

export type GradientArea = {
  left: number;
  top: number;
  width: number;
  height: number;
};

const repeating = (image: CSSGradientImage): boolean =>
  image.type === CSSImageType.REPEATING_LINEAR_GRADIENT ||
  image.type === CSSImageType.REPEATING_RADIAL_GRADIENT ||
  image.type === CSSImageType.REPEATING_CONIC_GRADIENT;

const canvasStops = (
  stops: Array<{ color: number; stop: number }>,
  isRepeating: boolean,
): Array<{ color: number; stop: number }> => {
  if (!isRepeating || stops.length < 2) {
    return stops.map((stop) => ({ ...stop, stop: Math.max(0, Math.min(1, stop.stop)) }));
  }

  const first = stops[0];
  const last = stops[stops.length - 1];
  const period = last.stop - first.stop;
  if (!(period > 0)) return [{ stop: 0, color: last.color }];

  const start = first.stop - Math.ceil(first.stop / period) * period;
  const result: Array<{ color: number; stop: number }> = [];
  const cycles = Math.ceil((1 - start) / period) + 1;
  // Avoid unbounded work when a subpixel period is close to zero.
  if (!isFinite(cycles) || cycles * stops.length > 16384) return [{ stop: 0, color: last.color }];
  // Clip partial periods at the canvas endpoints, preserving the interpolated colors.
  let previous = first;
  for (let cycle = 0; cycle < cycles; cycle++) {
    const offset = start + cycle * period - first.stop;
    for (const stop of stops) {
      const value = stop.stop + offset;
      const current = {
        color: stop.color,
        stop: Math.abs(value) < 1e-9 ? 0 : Math.abs(value - 1) < 1e-9 ? 1 : value,
      };
      for (const edge of [0, 1]) {
        if (previous.stop < edge && current.stop > edge) {
          const t = (edge - previous.stop) / (current.stop - previous.stop);
          const a = (previous.color & 255) * (1 - t),
            b = (current.color & 255) * t;
          const channel = (shift: number) =>
            a + b
              ? Math.round(
                  (((previous.color >>> shift) & 255) * a + ((current.color >>> shift) & 255) * b) /
                    (a + b),
                )
              : 0;
          result.push({
            stop: edge,
            color: pack(channel(24), channel(16), channel(8), (a + b) / 255),
          });
        }
      }
      if (current.stop > 1) return result;
      if (current.stop >= 0) result.push(current);
      previous = current;
    }
  }
  return result;
};

const addStops = (
  gradient: CanvasGradient,
  stops: UnprocessedGradientColorStop[],
  isRepeating: boolean,
  lineLength: number,
  basis = lineLength,
): void => {
  if (!stops.length) return;
  const normalized = processColorStops(stops, basis, isRepeating).map((stop) => ({
    ...stop,
    stop: (stop.stop * basis) / lineLength,
  }));
  for (const stop of canvasStops(normalized, isRepeating)) {
    gradient.addColorStop(stop.stop, asString(stop.color));
  }
};

/** Paint one CSS gradient tile in the current coordinate system. */
export const paintGradient = (
  ctx: CanvasRenderingContext2D,
  image: CSSGradientImage,
  area: GradientArea,
): void => {
  if (!image.stops.length) return;
  const { left, top, width, height } = area;
  const isRepeating = repeating(image);
  if (
    image.type === CSSImageType.LINEAR_GRADIENT ||
    image.type === CSSImageType.REPEATING_LINEAR_GRADIENT
  ) {
    const [length, x0, x1, y0, y1] = calculateGradientDirection(image.angle, width, height);
    const gradient = ctx.createLinearGradient(left + x0, top + y0, left + x1, top + y1);
    addStops(gradient, image.stops, isRepeating, length || 1);
    ctx.fillStyle = gradient;
  } else if (
    image.type === CSSImageType.CONIC_GRADIENT ||
    image.type === CSSImageType.REPEATING_CONIC_GRADIENT
  ) {
    const position = image.position.length ? image.position : [FIFTY_PERCENT];
    const cx = left + getAbsoluteValue(position[0], width);
    const cy = top + getAbsoluteValue(position[1] ?? FIFTY_PERCENT, height);
    const createConic = (
      ctx as CanvasRenderingContext2D & {
        createConicGradient?: (angle: number, x: number, y: number) => CanvasGradient;
      }
    ).createConicGradient;
    if (typeof createConic !== "function") {
      ctx.fillStyle = asString(image.stops[image.stops.length - 1].color);
    } else {
      const gradient = createConic.call(ctx, image.angle - Math.PI / 2, cx, cy);
      addStops(gradient, image.stops, isRepeating, 1);
      ctx.fillStyle = gradient;
    }
  } else if (
    image.type === CSSImageType.RADIAL_GRADIENT ||
    image.type === CSSImageType.REPEATING_RADIAL_GRADIENT
  ) {
    const position = image.position.length ? image.position : [FIFTY_PERCENT];
    const cx = getAbsoluteValue(position[0], width);
    const cy = getAbsoluteValue(position[1] ?? FIFTY_PERCENT, height);
    const [rx, ry] = calculateRadius(image, cx, cy, width, height);
    if (!(rx > 0 && ry > 0)) {
      ctx.fillStyle = asString(image.stops[image.stops.length - 1].color);
    } else {
      const dx = Math.max(cx, width - cx) / rx;
      const dy = Math.max(cy, height - cy) / ry;
      const extent = isRepeating ? Math.max(1, Math.sqrt(dx * dx + dy * dy)) : 1;
      ctx.save();
      ctx.translate(left + cx, top + cy);
      if (rx !== ry) ctx.scale(1, ry / rx);
      const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * extent);
      addStops(gradient, image.stops, isRepeating, rx * extent, rx);
      ctx.fillStyle = gradient;
      ctx.fillRect(-cx, -cy / (ry / rx), width, height / (ry / rx));
      ctx.restore();
      return;
    }
  }
  ctx.fillRect(left, top, width, height);
};
