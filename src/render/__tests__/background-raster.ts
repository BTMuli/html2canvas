import { backgroundRasterSize } from "../background";
describe("background raster dimensions", () => {
  it("preserves CSS tile geometry separately from high-DPI backing pixels", () => {
    expect(backgroundRasterSize(20.5, 10, 1)).toEqual([21, 10]);
    expect(backgroundRasterSize(20.5, 10, 2)).toEqual([41, 20]);
    expect(backgroundRasterSize(20.5, 10, 3)).toEqual([62, 30]);
    expect(backgroundRasterSize(0.1, 0.2, 1)).toEqual([1, 1]);
  });
});
