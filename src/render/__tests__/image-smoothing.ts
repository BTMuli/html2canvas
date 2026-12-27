import { Context } from "../../core/context";
import { IMAGE_RENDERING, imageRendering } from "../../css/property-descriptors/image-rendering";
import { configureImageSmoothing } from "../canvas/canvas-renderer";

jest.mock("../stacking-context", () => ({ parseStackingContexts: () => ({}) }));
jest.mock("../../dom/node-parser", () => ({ isHTMLElementNode: () => false }));

const context = {} as Context;

describe("image-rendering", () => {
  it.each([
    ["auto", IMAGE_RENDERING.AUTO],
    ["pixelated", IMAGE_RENDERING.PIXELATED],
    ["crisp-edges", IMAGE_RENDERING.CRISP_EDGES],
    ["smooth", IMAGE_RENDERING.SMOOTH],
    ["-moz-crisp-edges", IMAGE_RENDERING.CRISP_EDGES],
  ])("parses %s", (value, expected) => {
    expect(imageRendering.parse(context, value)).toBe(expected);
  });

  it("applies CSS pixelation over the API default and restores the context", () => {
    const ctx = {
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "high" as ImageSmoothingQuality,
    } as CanvasRenderingContext2D;

    const restore = configureImageSmoothing(ctx, IMAGE_RENDERING.PIXELATED, {
      imageSmoothing: true,
      imageSmoothingQuality: "low",
    });

    expect(ctx.imageSmoothingEnabled).toBe(false);
    expect(ctx.imageSmoothingQuality).toBe("low");
    restore();
    expect(ctx.imageSmoothingEnabled).toBe(true);
    expect(ctx.imageSmoothingQuality).toBe("high");
  });

  it("uses the API setting for auto and lets smooth re-enable interpolation", () => {
    const ctx = {
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "medium" as ImageSmoothingQuality,
    } as CanvasRenderingContext2D;

    const restoreAuto = configureImageSmoothing(ctx, IMAGE_RENDERING.AUTO, {
      imageSmoothing: false,
      imageSmoothingQuality: "low",
    });
    expect(ctx.imageSmoothingEnabled).toBe(false);
    restoreAuto();

    const restoreSmooth = configureImageSmoothing(ctx, IMAGE_RENDERING.SMOOTH);
    expect(ctx.imageSmoothingEnabled).toBe(true);
    restoreSmooth();
    expect(ctx.imageSmoothingEnabled).toBe(true);
  });
});
