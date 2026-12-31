import { FontMetrics } from "../font-metrics";

describe("FontMetrics", () => {
  it("uses the full font shorthand as the cache key", () => {
    const metrics = new FontMetrics(document);
    const normal = metrics.getMetrics("normal normal 400 24px Arial");
    const italic = metrics.getMetrics("italic normal 400 24px Arial");
    const bold = metrics.getMetrics("normal normal 700 24px Arial");
    expect(italic).not.toBe(normal);
    expect(bold).not.toBe(normal);
    expect(metrics.getMetrics("italic normal 400 24px Arial")).toBe(italic);
  });

  it("shares metrics only for text ranges of the same height within a font", () => {
    const metrics = new FontMetrics(document);
    const font = "12px Arial, sans-serif";
    const latin = metrics.getMetrics(font, "Gallery", 14);
    const fallback = metrics.getMetrics(font, "风之歌", 16);
    expect(fallback).not.toBe(latin);
    expect(metrics.getMetrics(font, "花之名", 16)).toBe(fallback);
    expect(metrics.getMetrics(font, "123", 14)).toBe(latin);
  });
});
