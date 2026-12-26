/** The normalized color filter functions supported by the software filter path. */
export type ColorFilter = {
  name:
    | "brightness"
    | "contrast"
    | "grayscale"
    | "invert"
    | "opacity"
    | "saturate"
    | "sepia"
    | "hue-rotate";
  value: number;
};

const LUMA_RED = 0.2126;
const LUMA_GREEN = 0.7152;
const LUMA_BLUE = 0.0722;

const clamp = (value: number, min = 0, max = 1): number => Math.min(max, Math.max(min, value));

const applyMatrix = (data: Uint8ClampedArray, matrix: ReadonlyArray<number>, offset = 0): void => {
  for (let i = 0; i + 2 < data.length; i += 4) {
    const red = data[i] / 255;
    const green = data[i + 1] / 255;
    const blue = data[i + 2] / 255;
    data[i] = clamp(matrix[0] * red + matrix[1] * green + matrix[2] * blue + offset) * 255;
    data[i + 1] = clamp(matrix[3] * red + matrix[4] * green + matrix[5] * blue + offset) * 255;
    data[i + 2] = clamp(matrix[6] * red + matrix[7] * green + matrix[8] * blue + offset) * 255;
  }
};

const applyChannelScale = (data: Uint8ClampedArray, scale: number): void => {
  for (let i = 0; i + 2 < data.length; i += 4) {
    data[i] *= scale;
    data[i + 1] *= scale;
    data[i + 2] *= scale;
  }
};

const applyContrast = (data: Uint8ClampedArray, amount: number): void => {
  for (let i = 0; i + 2 < data.length; i += 4) {
    data[i] = (data[i] - 127.5) * amount + 127.5;
    data[i + 1] = (data[i + 1] - 127.5) * amount + 127.5;
    data[i + 2] = (data[i + 2] - 127.5) * amount + 127.5;
  }
};

const applyOpacity = (data: Uint8ClampedArray, amount: number): void => {
  for (let i = 3; i < data.length; i += 4) data[i] *= amount;
};

const grayscaleMatrix = (amount: number): ReadonlyArray<number> => {
  const inverse = 1 - amount;
  return [
    inverse + amount * LUMA_RED,
    amount * LUMA_GREEN,
    amount * LUMA_BLUE,
    amount * LUMA_RED,
    inverse + amount * LUMA_GREEN,
    amount * LUMA_BLUE,
    amount * LUMA_RED,
    amount * LUMA_GREEN,
    inverse + amount * LUMA_BLUE,
  ];
};

const invertMatrix = (amount: number): ReadonlyArray<number> => {
  const inverse = 1 - 2 * amount;
  return [inverse, 0, 0, 0, inverse, 0, 0, 0, inverse];
};

const saturateMatrix = (amount: number): ReadonlyArray<number> => [
  LUMA_RED + (1 - LUMA_RED) * amount,
  LUMA_GREEN * (1 - amount),
  LUMA_BLUE * (1 - amount),
  LUMA_RED * (1 - amount),
  LUMA_GREEN + (1 - LUMA_GREEN) * amount,
  LUMA_BLUE * (1 - amount),
  LUMA_RED * (1 - amount),
  LUMA_GREEN * (1 - amount),
  LUMA_BLUE + (1 - LUMA_BLUE) * amount,
];

const sepiaMatrix = (amount: number): ReadonlyArray<number> => [
  1 - 0.607 * amount,
  0.769 * amount,
  0.189 * amount,
  0.349 * amount,
  1 - 0.314 * amount,
  0.168 * amount,
  0.272 * amount,
  0.534 * amount,
  1 - 0.869 * amount,
];

const hueRotateMatrix = (degrees: number): ReadonlyArray<number> => {
  const radians = (degrees * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return [
    0.213 + 0.787 * cosine - 0.213 * sine,
    0.715 - 0.715 * cosine - 0.715 * sine,
    0.072 - 0.072 * cosine + 0.928 * sine,
    0.213 - 0.213 * cosine + 0.143 * sine,
    0.715 + 0.285 * cosine + 0.14 * sine,
    0.072 - 0.072 * cosine - 0.283 * sine,
    0.213 - 0.213 * cosine - 0.787 * sine,
    0.715 - 0.715 * cosine + 0.715 * sine,
    0.072 + 0.928 * cosine + 0.072 * sine,
  ];
};

/** Apply one normalized CSS color filter to unpremultiplied RGBA pixels in place. */
export const applyColorFilter = (data: Uint8ClampedArray, filter: ColorFilter): void => {
  switch (filter.name) {
    case "brightness":
      applyChannelScale(data, Math.max(0, filter.value));
      break;
    case "contrast":
      applyContrast(data, Math.max(0, filter.value));
      break;
    case "grayscale":
      applyMatrix(data, grayscaleMatrix(clamp(filter.value)));
      break;
    case "invert":
      {
        const amount = clamp(filter.value);
        applyMatrix(data, invertMatrix(amount), amount);
      }
      break;
    case "opacity":
      applyOpacity(data, clamp(filter.value));
      break;
    case "saturate":
      applyMatrix(data, saturateMatrix(Math.max(0, filter.value)));
      break;
    case "sepia":
      applyMatrix(data, sepiaMatrix(clamp(filter.value)));
      break;
    case "hue-rotate":
      applyMatrix(data, hueRotateMatrix(filter.value));
      break;
  }
};
