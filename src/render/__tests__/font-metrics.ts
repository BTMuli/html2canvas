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
});
