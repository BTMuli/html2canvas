import { Bounds } from "../../css/layout/bounds";
import { CSSParsedDeclaration } from "../../css";
import { CSSImageType } from "../../css/types/image";
import { BACKGROUND_REPEAT } from "../../css/property-descriptors/background-repeat";
import { backgroundRasterSize, calculateBackgroundSize, isRenderableSize } from "../background";
import { resolveObjectPosition } from "../object-fit";
import { paintGradient } from "./gradient-rasterizer";

const repeatMode = (value: BACKGROUND_REPEAT): string => {
  switch (value) {
    case BACKGROUND_REPEAT.NO_REPEAT:
      return "no-repeat";
    case BACKGROUND_REPEAT.REPEAT_X:
      return "repeat-x";
    case BACKGROUND_REPEAT.REPEAT_Y:
      return "repeat-y";
    default:
      return "repeat";
  }
};

// Compose mask layers with source-over (CSS add). Apply their combined alpha to
// the filtered subtree exactly once, in bitmap coordinates including crop offsets.
export const applyMaskLayers = async (
  layer: HTMLCanvasElement,
  styles: CSSParsedDeclaration,
  bounds: Bounds,
  matrix: DOMMatrix,
  left: number,
  top: number,
  scale: number,
  load: (url: string) => Promise<HTMLImageElement | undefined>,
): Promise<void> => {
  const mask = layer.ownerDocument.createElement("canvas");
  mask.width = layer.width;
  mask.height = layer.height;
  const ctx = mask.getContext("2d");
  const target = layer.getContext("2d");
  if (!ctx || !target) return;
  ctx.setTransform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e - left, matrix.f - top);
  ctx.translate(bounds.left, bounds.top);
  ctx.beginPath();
  ctx.rect(0, 0, bounds.width, bounds.height);
  ctx.clip();
  const { maskImage, maskPosition, maskSize, maskRepeat } = styles;
  for (let i = maskImage.length - 1; i >= 0; i--) {
    const source = maskImage[i];
    if (!source) continue;
    const bitmap = source.type === CSSImageType.URL ? await load(source.url) : undefined;
    if (source.type === CSSImageType.URL && !bitmap?.naturalWidth) continue;
    const [width, height] = calculateBackgroundSize(
      maskSize[i % maskSize.length],
      bitmap
        ? [bitmap.naturalWidth, bitmap.naturalHeight, bitmap.naturalWidth / bitmap.naturalHeight]
        : [null, null, null],
      bounds,
    );
    if (!isRenderableSize(width, height)) continue;
    const [x, y] = resolveObjectPosition(
      maskPosition[i % maskPosition.length],
      bounds.width - width,
      bounds.height - height,
    );
    if (!isFinite(x) || !isFinite(y)) continue;
    // WebKit can mark a pattern made directly from a data-URL SVG as tainted.
    // Rasterize both image types at the requested resolution first.
    const tile = layer.ownerDocument.createElement("canvas");
    [tile.width, tile.height] = backgroundRasterSize(width, height, scale);
    const brush = tile.getContext("2d");
    if (!brush) continue;
    brush.scale(tile.width / width, tile.height / height);
    if (bitmap) brush.drawImage(bitmap, 0, 0, width, height);
    else if (source.type !== CSSImageType.URL)
      paintGradient(brush, source, { left: 0, top: 0, width, height });
    const mode = repeatMode(maskRepeat[i % maskRepeat.length]);
    if (mode === "no-repeat") {
      ctx.drawImage(tile, x, y, width, height);
      continue;
    }
    const pattern = ctx.createPattern(tile, mode);
    if (!pattern) continue;
    const sx = width / tile.width,
      sy = height / tile.height;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.fillStyle = pattern;
    ctx.fillRect(-x / sx, -y / sy, bounds.width / sx, bounds.height / sy);
    ctx.restore();
  }
  target.save();
  target.setTransform(1, 0, 0, 1, 0, 0);
  target.globalCompositeOperation = "destination-in";
  target.drawImage(mask, 0, 0);
  target.restore();
};
