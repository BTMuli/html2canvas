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

export const blurPixels = (image: ImageData, radius: number, backdrop: boolean): void => {
  const { data, width, height } = image;
  if (!(radius > 0) || !isFinite(radius)) return;
  const scratch = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    for (let j = 0; j < 3; j++) data[i + j] *= data[i + 3] / 255;
  }
  const boxRadius = Math.round(radius);
  for (let i = 0; i < 3; i++) {
    boxBlur(data, scratch, width, height, boxRadius, true, backdrop);
    boxBlur(scratch, data, width, height, boxRadius, false, backdrop);
  }
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]) {
      for (let j = 0; j < 3; j++) data[i + j] *= 255 / data[i + 3];
    }
  }
};
