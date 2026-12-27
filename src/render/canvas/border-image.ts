import { BorderImage } from "../../css/property-descriptors/border-image";
import { CSSImageType } from "../../css/types/image";
import { Bounds } from "../../css/layout/bounds";
import { paintGradient } from "./gradient-rasterizer";
import { backgroundRasterSize } from "../background";

const resolve = (value: string, extent: number, unit: number, auto = 0): number => {
  if (value === "auto") return auto;
  const n = parseFloat(value);
  return value.endsWith("%") ? (n / 100) * extent : value.endsWith("px") ? n : n * unit;
};

const tiles = (mode: string, span: number, size: number) => {
  if (mode === "round") size = span / Math.max(1, Math.round(span / size));
  if (mode === "space") {
    const count = Math.floor(span / size);
    const gap = (span - count * size) / (count + 1);
    return { size, start: gap, step: size + gap, count };
  }
  if (mode === "repeat") {
    const center = (span - size) / 2;
    const start = center - Math.ceil(center / size) * size;
    return { size, start, step: size, count: Math.ceil((span - start) / size - 1e-8) };
  }
  if (mode === "stretch") size = span;
  return { size, start: 0, step: size, count: Math.round(span / size) };
};

// Nine-slice scaling. Numeric slices are in source units, numeric widths and
// outsets are multiples of the corresponding computed border width.
export const drawBorderImage = (
  ctx: CanvasRenderingContext2D,
  border: BorderImage,
  bounds: Bounds,
  edges: number[],
  scale: number,
  bitmap?: HTMLImageElement,
): boolean => {
  const [ot, or, ob, ol] = border.outsets.map((v, i) => resolve(v, 0, edges[i]));
  const width = bounds.width + ol + or,
    height = bounds.height + ot + ob;
  if (!(width > 0 && height > 0)) return false;
  let source: HTMLCanvasElement | HTMLImageElement;
  let sw = width,
    sh = height;
  if (border.source.type === CSSImageType.URL) {
    if (!bitmap?.naturalWidth || !bitmap.naturalHeight) return false;
    source = bitmap;
    sw = bitmap.naturalWidth;
    sh = bitmap.naturalHeight;
  } else {
    const tile = document.createElement("canvas");
    [tile.width, tile.height] = backgroundRasterSize(width, height, scale);
    const brush = tile.getContext("2d");
    if (!brush) return false;
    brush.scale(tile.width / width, tile.height / height);
    paintGradient(brush, border.source, { left: 0, top: 0, width, height });
    source = tile;
  }
  const sx = (bitmap?.naturalWidth || source.width) / sw,
    sy = (bitmap?.naturalHeight || source.height) / sh;
  const slices = border.slices.map((v, i) => {
    const dim = i % 2 ? sw : sh;
    return Math.min(dim, resolve(v, dim, 1));
  });
  const [st, sr, sb, sl] = slices;
  const widths = border.widths.map((v, i) =>
    resolve(v, i % 2 ? width : height, edges[i], slices[i]),
  );
  const factor = Math.min(1, width / (widths[1] + widths[3]), height / (widths[0] + widths[2]));
  const [dt, dr, db, dl] = widths.map((v) => v * factor);
  const x = [0, sl, sw - sr, sw],
    y = [0, st, sh - sb, sh];
  const u = [0, dl, width - dr, width],
    v = [0, dt, height - db, height];
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++) {
      if (i === 1 && j === 1 && !border.fill) continue;
      const w = x[i + 1] - x[i],
        h = y[j + 1] - y[j],
        tw = u[i + 1] - u[i],
        th = v[j + 1] - v[j];
      if (Math.min(w, h, tw, th) <= 0) continue;
      const fx = j !== 1 ? th / h : st && dt ? dt / st : sb && db ? db / sb : 1;
      const fy = i !== 1 ? tw / w : sl && dl ? dl / sl : sr && dr ? dr / sr : 1;
      const horizontal = tiles(i === 1 ? border.repeat[0] : "stretch", tw, w * fx);
      const vertical = tiles(j === 1 ? border.repeat[1] : "stretch", th, h * fy);
      if (!horizontal.count || !vertical.count) continue;
      ctx.save();
      ctx.translate(bounds.left - ol + u[i], bounds.top - ot + v[j]);
      ctx.beginPath();
      ctx.rect(0, 0, tw, th);
      ctx.clip();
      // Paint contiguous repeats in one pass. Separate drawImage calls can
      // antialias adjacent edges twice and expose the slice beside them.
      if (
        (horizontal.count > 1 || vertical.count > 1) &&
        horizontal.size === horizontal.step &&
        vertical.size === vertical.step
      ) {
        const tile = ctx.canvas.ownerDocument.createElement("canvas");
        [tile.width, tile.height] = backgroundRasterSize(
          Math.min(tw, horizontal.size),
          Math.min(th, vertical.size),
          scale,
        );
        const brush = tile.getContext("2d");
        if (brush) {
          brush.drawImage(
            source,
            x[i] * sx,
            y[j] * sy,
            w * sx,
            h * sy,
            0,
            0,
            tile.width,
            tile.height,
          );
          const pattern = ctx.createPattern(tile, "repeat");
          if (pattern) {
            ctx.translate(horizontal.start, vertical.start);
            ctx.scale(horizontal.size / tile.width, vertical.size / tile.height);
            ctx.fillStyle = pattern;
            ctx.fill();
            ctx.restore();
            continue;
          }
        }
      }
      // Bound work for pathological subpixel repeat sizes.
      if (horizontal.count * vertical.count > 4096) {
        ctx.drawImage(source, x[i] * sx, y[j] * sy, w * sx, h * sy, 0, 0, tw, th);
      } else {
        for (let r = 0; r < vertical.count; r++) {
          const row = vertical.start + r * vertical.step;
          for (let c = 0; c < horizontal.count; c++) {
            const col = horizontal.start + c * horizontal.step;
            ctx.drawImage(
              source,
              x[i] * sx,
              y[j] * sy,
              w * sx,
              h * sy,
              col,
              row,
              horizontal.size,
              vertical.size,
            );
          }
        }
      }
      ctx.restore();
    }
  return true;
};
