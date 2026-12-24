// Native Canvas filters are not available in every browser. A separable three-pass
// box blur approximates a Gaussian in premultiplied RGBA without changing image opacity.
const boxBlur = (
  input: Uint8ClampedArray,
  output: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
  horizontal: boolean,
  mirror: boolean,
): void => {
  const length = horizontal ? width : height;
  const lines = horizontal ? height : width;
  const stride = horizontal ? 4 : width * 4;
  const diameter = radius * 2 + 1;
  for (let line = 0; line < lines; line++) {
    const start = line * (horizontal ? width * 4 : 4);
    for (let channel = 0; channel < 4; channel++) {
      const period = length * 2;
      const sample = (index: number): number => {
        if (index < 0 || index >= length) {
          if (!mirror) return 0;
          const repeated = ((index % period) + period) % period;
          index = repeated < length ? repeated : period - 1 - repeated;
        }
        return input[start + index * stride + channel];
      };
      let sum = 0;
      if (mirror) {
        const cycles = Math.floor(diameter / period);
        if (cycles) {
          for (let i = 0; i < length; i++) sum += sample(i) * cycles * 2;
        }
        for (let i = 0; i < diameter % period; i++) sum += sample(i - radius);
      } else {
        for (let i = 0; i <= Math.min(radius, length - 1); i++) sum += sample(i);
      }
      for (let i = 0; i < length; i++) {
        output[start + i * stride + channel] = sum / diameter;
        sum += sample(i + radius + 1) - sample(i - radius);
      }
    }
  }
};

export const blurCanvas = (
  source: HTMLCanvasElement,
  radius: number,
  backdrop = false,
): HTMLCanvasElement => {
  if (!(radius > 0) || !isFinite(radius)) return source;
  const canvas = source.ownerDocument.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d");
  if (!ctx || !canvas.width || !canvas.height) return source;

  if (typeof ctx.filter === "string") {
    ctx.filter = `blur(${radius}px)`;
    if (ctx.filter !== "none") {
      if (backdrop) {
        // Mirror the sampled backdrop at its edges so an opaque background does not
        // acquire a transparent fringe when the filter reaches the edge of the panel.
        const tile = source.ownerDocument.createElement("canvas");
        tile.width = source.width * 2;
        tile.height = source.height * 2;
        const tileCtx = tile.getContext("2d");
        if (tileCtx) {
          for (let x = 0; x < 2; x++) {
            for (let y = 0; y < 2; y++) {
              tileCtx.setTransform(
                x ? -1 : 1,
                0,
                0,
                y ? -1 : 1,
                x ? tile.width : 0,
                y ? tile.height : 0,
              );
              tileCtx.drawImage(source, 0, 0);
            }
          }
          const pattern = ctx.createPattern(tile, "repeat");
          if (pattern) {
            const padding = Math.min(Math.ceil(radius * 3), Math.max(source.width, source.height));
            ctx.fillStyle = pattern;
            ctx.fillRect(
              -padding,
              -padding,
              source.width + padding * 2,
              source.height + padding * 2,
            );
            return canvas;
          }
        }
      }
      ctx.drawImage(source, 0, 0);
      return canvas;
    }
  }

  // The pixel fallback cannot read cross-origin tainted canvases. Keep the original in that case.
  ctx.drawImage(source, 0, 0);
  let image: ImageData;
  try {
    image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  } catch {
    return source;
  }
  const data = image.data;
  const scratch = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    for (let j = 0; j < 3; j++) data[i + j] *= data[i + 3] / 255;
  }
  const boxRadius = Math.round(radius);
  for (let i = 0; i < 3; i++) {
    boxBlur(data, scratch, canvas.width, canvas.height, boxRadius, true, backdrop);
    boxBlur(scratch, data, canvas.width, canvas.height, boxRadius, false, backdrop);
  }
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]) {
      for (let j = 0; j < 3; j++) data[i + j] *= 255 / data[i + 3];
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
};
