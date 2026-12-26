import type { Filter } from "../css/property-descriptors/filter";
import { asString } from "../css/types/color";
import { blurPixels } from "./blur";
import { applyColorFilter } from "./color-filter";

// Canvas filters use bitmap coordinates. Transform offsets as vectors, not points.
export const scaleFilters = (
  filters: Filter[],
  matrix: DOMMatrix | null,
  scale: number,
): Filter[] => {
  const { a, b, c, d } = matrix ?? { a: scale, b: 0, c: 0, d: scale };
  const factor = Math.sqrt((a * a + b * b + c * c + d * d) / 2);
  return filters.map((filter) => {
    if (filter.name === "blur") return { name: filter.name, radius: filter.radius * factor };
    if (filter.name === "drop-shadow") {
      return {
        ...filter,
        x: a * filter.x + c * filter.y,
        y: b * filter.x + d * filter.y,
        radius: filter.radius * factor,
      };
    }
    return filter;
  });
};

// Include the input needed by every spatial stage, even outside the requested crop.
export const filterPadding = (filters: Filter[]): number =>
  Math.ceil(
    filters.reduce((total, filter) => {
      if (filter.name === "blur") return total + 3 * filter.radius;
      if (filter.name === "drop-shadow")
        return total + 3 * filter.radius + Math.max(Math.abs(filter.x), Math.abs(filter.y));
      return total;
    }, 0),
  );

const serialize = (filter: Filter): string => {
  switch (filter.name) {
    case "blur":
      return `blur(${filter.radius}px)`;
    case "drop-shadow":
      return `drop-shadow(${filter.x}px ${filter.y}px ${filter.radius}px ${asString(filter.color)})`;
    case "hue-rotate":
      return `hue-rotate(${filter.value}deg)`;
    default:
      return `${filter.name}(${filter.value})`;
  }
};

const drawMirroredBackdrop = (
  source: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  padding: number,
): boolean => {
  // Mirror the sampled backdrop at its edges so an opaque background does not
  // acquire a transparent fringe when the filter reaches the edge of the panel.
  const tile = source.ownerDocument.createElement("canvas");
  tile.width = source.width * 2;
  tile.height = source.height * 2;
  const tileCtx = tile.getContext("2d");
  if (tileCtx) {
    for (let x = 0; x < 2; x++) {
      for (let y = 0; y < 2; y++) {
        tileCtx.setTransform(x ? -1 : 1, 0, 0, y ? -1 : 1, x ? tile.width : 0, y ? tile.height : 0);
        tileCtx.drawImage(source, 0, 0);
      }
    }
    const pattern = ctx.createPattern(tile, "repeat");
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(-padding, -padding, source.width + padding * 2, source.height + padding * 2);
      return true;
    }
  }

  return false;
};

const applyShadow = (
  ctx: CanvasRenderingContext2D,
  image: ImageData,
  shadow: Extract<Filter, { name: "drop-shadow" }>,
): ImageData => {
  const { width, height } = image;
  const mask = ctx.canvas.ownerDocument.createElement("canvas");
  mask.width = width;
  mask.height = height;
  const maskCtx = mask.getContext("2d");
  if (!maskCtx) return image;
  maskCtx.putImageData(image, 0, 0);
  maskCtx.globalCompositeOperation = "source-in";
  maskCtx.fillStyle = asString(shadow.color);
  maskCtx.fillRect(0, 0, width, height);
  if (shadow.radius > 0) {
    const tinted = maskCtx.getImageData(0, 0, width, height);
    blurPixels(tinted, shadow.radius, false);
    maskCtx.putImageData(tinted, 0, 0);
  }
  ctx.putImageData(image, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = "destination-over";
  ctx.drawImage(mask, shadow.x, shadow.y);
  ctx.restore();
  return ctx.getImageData(0, 0, width, height);
};

export const filterCanvas = (
  source: HTMLCanvasElement,
  filters: Filter[],
  backdrop = false,
): HTMLCanvasElement => {
  const { width, height } = source;
  if (!width || !height || !filters.length) return source;
  const canvas = source.ownerDocument.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return source;

  if (typeof ctx.filter === "string") {
    ctx.filter = filters.map(serialize).join(" ");
    if (ctx.filter !== "none") {
      const padding =
        backdrop && filters.some((f) => f.name === "blur" && f.radius > 0)
          ? Math.min(filterPadding(filters), Math.max(width, height))
          : 0;
      if (!padding || !drawMirroredBackdrop(source, ctx, padding)) ctx.drawImage(source, 0, 0);
      return canvas;
    }
  }

  ctx.drawImage(source, 0, 0);
  let image: ImageData;
  try {
    image = ctx.getImageData(0, 0, width, height);
  } catch {
    // A cross-origin tainted layer is drawable but not readable.
    return source;
  }
  for (const filter of filters) {
    switch (filter.name) {
      case "blur":
        blurPixels(image, filter.radius, backdrop);
        break;
      case "drop-shadow":
        image = applyShadow(ctx, image, filter);
        break;
      default:
        applyColorFilter(image.data, filter);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
};
