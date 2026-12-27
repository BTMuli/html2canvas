import { CanvasRenderer, RenderConfigurations } from "../canvas/canvas-renderer";
import { ElementContainer } from "../../dom/element-container";
jest.mock("../stacking-context", () => ({ parseStackingContexts: () => ({}) }));
jest.mock("../../dom/node-parser", () => ({ isHTMLElementNode: () => false }));

describe("returned canvas origin", () => {
  it("undoes the screenshot offset after rendering", async () => {
    const translate = jest.fn();
    const renderer = Object.assign(Object.create(CanvasRenderer.prototype), {
      options: { x: -12, y: 25, scale: 2, backgroundColor: null } as RenderConfigurations,
      ctx: { translate },
      context: {},
      canvas: {},
      renderStack: jest.fn().mockResolvedValue(undefined),
      applyEffects: jest.fn(),
    }) as CanvasRenderer;
    expect(await renderer.render({} as ElementContainer)).toBe(renderer.canvas);
    expect(translate).toHaveBeenCalledWith(-12, 25);
  });
});
