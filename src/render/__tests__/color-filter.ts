import { applyColorFilter, ColorFilter } from "../color-filter";

const apply = (values: Array<number>, filter: ColorFilter): Array<number> => {
  const data = new Uint8ClampedArray(values);
  applyColorFilter(data, filter);
  return Array.from(data);
};

describe("software color filters", () => {
  it("scales brightness and leaves alpha unchanged", () => {
    expect(apply([50, 100, 150, 200], { name: "brightness", value: 0.5 })).toEqual([
      25, 50, 75, 200,
    ]);
  });

  it("applies contrast around the midpoint", () => {
    expect(apply([0, 128, 255, 200], { name: "contrast", value: 0 })).toEqual([128, 128, 128, 200]);
    expect(apply([64, 128, 192, 200], { name: "contrast", value: 2 })).toEqual([0, 128, 255, 200]);
  });

  it("interpolates grayscale and saturation with the sRGB luminance", () => {
    expect(apply([255, 0, 0, 200], { name: "grayscale", value: 1 })).toEqual([54, 54, 54, 200]);
    expect(apply([255, 0, 0, 200], { name: "saturate", value: 0 })).toEqual([54, 54, 54, 200]);
  });

  it("interpolates inversion and sepia", () => {
    expect(apply([255, 127, 0, 200], { name: "invert", value: 1 })).toEqual([0, 128, 255, 200]);
    expect(apply([255, 0, 0, 200], { name: "sepia", value: 1 })).toEqual([100, 89, 69, 200]);
  });

  it("rotates hue while preserving neutral colors", () => {
    expect(apply([128, 128, 128, 200], { name: "hue-rotate", value: 90 })).toEqual([
      128, 128, 128, 200,
    ]);
    expect(apply([255, 0, 0, 200], { name: "hue-rotate", value: 0 })).toEqual([255, 0, 0, 200]);
  });

  it("scales opacity without changing unpremultiplied color channels", () => {
    expect(apply([10, 20, 30, 128], { name: "opacity", value: 0.5 })).toEqual([10, 20, 30, 64]);
  });

  it("clamps bounded filter amounts", () => {
    expect(apply([100, 150, 200, 128], { name: "grayscale", value: 2 })).toEqual([
      143, 143, 143, 128,
    ]);
    expect(apply([100, 150, 200, 128], { name: "opacity", value: -1 })).toEqual([100, 150, 200, 0]);
  });

  it("preserves filter order and only opacity changes alpha", () => {
    const first = new Uint8ClampedArray([80, 120, 200, 160]);
    const second = new Uint8ClampedArray(first);
    applyColorFilter(first, { name: "brightness", value: 0.5 });
    applyColorFilter(first, { name: "contrast", value: 2 });
    applyColorFilter(second, { name: "contrast", value: 2 });
    applyColorFilter(second, { name: "brightness", value: 0.5 });
    expect(Array.from(first)).not.toEqual(Array.from(second));
    expect(first[3]).toBe(160);
    expect(second[3]).toBe(160);
  });
});
