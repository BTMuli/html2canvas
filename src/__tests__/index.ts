import html2canvas from "../index";

import { CanvasRenderer } from "../render/canvas/canvas-renderer";
import { DocumentCloner } from "../dom/document-cloner";
import { COLORS } from "../css/types/color";

jest.mock("../core/logger");
jest.mock("../css/layout/bounds");
jest.mock("../dom/document-cloner");
jest.mock("../dom/node-parser", () => {
  return {
    isBodyElement: () => false,
    isHTMLElement: () => false,
    parseTree: jest.fn().mockImplementation(() => {
      return { styles: {} };
    }),
  };
});

jest.mock("../render/stacking-context");
jest.mock("../render/canvas/canvas-renderer");

describe("html2canvas", () => {
  const element = {
    ownerDocument: {
      defaultView: {
        pageXOffset: 12,
        pageYOffset: 34,
      },
    },
  } as HTMLElement;

  it("stops before creating a clone for an already aborted signal", async () => {
    const controller = new AbortController();
    controller.abort();
    const onProgress = jest.fn();
    await expect(
      html2canvas(element, { signal: controller.signal, onProgress }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(onProgress).not.toHaveBeenCalled();
  });

  it("cleans up once and omits completion after cancellation in a progress callback", async () => {
    const controller = new AbortController();
    const events: number[] = [];
    DocumentCloner.destroy = jest.fn().mockReturnValue(true);
    await expect(
      html2canvas(element, {
        signal: controller.signal,
        onProgress: (_, percent) => {
          events.push(percent);
          if (percent === 50) controller.abort();
        },
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(events).toEqual([10, 30, 50]);
    expect(DocumentCloner.destroy).toHaveBeenCalledTimes(1);
  });

  it("should render with an element", async () => {
    DocumentCloner.destroy = jest.fn().mockReturnValue(true);
    await html2canvas(element);
    expect(CanvasRenderer).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cache: expect.any(Object),
        logger: expect.any(Object),
        windowBounds: expect.objectContaining({ left: 12, top: 34 }),
      }),
      expect.objectContaining({
        backgroundColor: 0xffffffff,
        scale: 1,
        height: 50,
        width: 200,
        x: 0,
        y: 0,
        canvas: undefined,
      }),
    );
    expect(DocumentCloner.destroy).toHaveBeenCalled();
  });

  it("releases the clone when rendering rejects", async () => {
    DocumentCloner.destroy = jest.fn().mockReturnValue(true);
    const failure = new Error("render failed");
    const renderer = jest.mocked(CanvasRenderer.prototype.render);
    renderer.mockRejectedValueOnce(failure);
    await expect(html2canvas(element)).rejects.toThrow("render failed");
    expect(DocumentCloner.destroy).toHaveBeenCalledTimes(1);
  });

  it("should have transparent background with backgroundColor: null", async () => {
    await html2canvas(element, { backgroundColor: null });
    expect(CanvasRenderer).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        backgroundColor: COLORS.TRANSPARENT,
      }),
    );
  });

  it("should use existing canvas when given as option", async () => {
    const canvas = {} as HTMLCanvasElement;
    await html2canvas(element, { canvas });
    expect(CanvasRenderer).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        canvas,
      }),
    );
  });

  it("should not remove cloned window when removeContainer: false", async () => {
    DocumentCloner.destroy = jest.fn();
    await html2canvas(element, { removeContainer: false });
    expect(CanvasRenderer).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        backgroundColor: 0xffffffff,
        scale: 1,
        height: 50,
        width: 200,
        x: 0,
        y: 0,
        canvas: undefined,
      }),
    );
    expect(DocumentCloner.destroy).not.toHaveBeenCalled();
  });
});
