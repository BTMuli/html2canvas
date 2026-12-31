import { CSSParsedDeclaration } from "../../css";
import { Context } from "../../core/context";
import { Parser } from "../../css/syntax/parser";
import { Bounds } from "../../css/layout/bounds";
import { TextBounds } from "../../css/layout/text";
import {
  TEXT_DECORATION_LINE,
  textDecorationLine,
} from "../../css/property-descriptors/text-decoration-line";
import {
  textDecorationStyle,
  textDecorationThickness,
  textUnderlineOffset,
} from "../../css/property-descriptors/text-decoration";
import { PAINT_ORDER_LAYER } from "../../css/property-descriptors/paint-order";
import { TextContainer } from "../../dom/text-container";
import { CanvasRenderer } from "../canvas/canvas-renderer";
import { decorationLength } from "../text-decoration";

jest.mock("../stacking-context", () => ({ parseStackingContexts: () => ({}) }));
jest.mock("../../dom/node-parser", () => ({ isHTMLElementNode: () => false }));

const context = {} as Context;
const length = (value: string) => textUnderlineOffset.parse(context, Parser.parseValue(value));

describe("text decoration properties", () => {
  it("resolves percentages and em values against the decorating font", () => {
    expect(decorationLength(length("20%"), 30, 1)).toBe(6);
    expect(decorationLength(length("0.2em"), 30, 1)).toBe(6);
    expect(decorationLength(length("-2px"), 30, 1)).toBe(-2);
    expect(decorationLength(length("auto"), 30, 3)).toBe(3);
  });

  it("keeps zero thickness, rejects negative thickness and falls back for font metrics", () => {
    expect(textDecorationThickness.parse(context, Parser.parseValue("0px"))?.number).toBe(0);
    expect(textDecorationThickness.parse(context, Parser.parseValue("-1px"))).toBeNull();
    expect(textDecorationThickness.parse(context, Parser.parseValue("from-font"))).toBeNull();
    expect(textDecorationLine.parse(context, Parser.parseValues("none"))).toEqual([]);
  });

  it.each(["solid", "double", "dotted", "dashed", "wavy"])("parses %s", (value) => {
    expect(textDecorationStyle.parse(context, value)).toBe(value);
  });
});

const setup = (overrides: Partial<CSSParsedDeclaration> = {}) => {
  const ctx = {
    fillText: jest.fn(),
    fillRect: jest.fn(),
    measureText: jest.fn(() => ({ fontBoundingBoxDescent: 5 })),
    save: jest.fn(),
    restore: jest.fn(),
    beginPath: jest.fn(),
    rect: jest.fn(),
    clip: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    bezierCurveTo: jest.fn(),
    setLineDash: jest.fn(),
    stroke: jest.fn(),
    strokeText: jest.fn(),
  };
  const renderer = Object.assign(Object.create(CanvasRenderer.prototype), {
    ctx,
    options: { scale: 2 },
    fontMetrics: { getMetrics: () => ({ baseline: 17, middle: 10 }) },
  }) as CanvasRenderer;
  const styles = {
    fontSize: length("20px"),
    fontFamily: ["Arial"],
    fontVariant: [],
    fontWeight: "400",
    fontStyle: "normal",
    color: 0x000000ff,
    letterSpacing: 0,
    textShadow: [],
    paintOrder: [PAINT_ORDER_LAYER.FILL],
    textDecorationLine: [TEXT_DECORATION_LINE.UNDERLINE],
    textDecorationColor: 0xff0000ff,
    textDecorationStyle: "solid",
    textDecorationThickness: length("3px"),
    textUnderlineOffset: length("4px"),
    textUnderlinePosition: false,
    ...overrides,
  } as CSSParsedDeclaration;
  const text = {
    textBounds: [
      new TextBounds("hello", new Bounds(10, 20, 30, 24)),
      new TextBounds(" ", new Bounds(40, 20, 5, 24)),
      new TextBounds("world", new Bounds(45, 20, 30, 24)),
      new TextBounds("wrap", new Bounds(10, 50, 25, 24)),
    ],
  } as TextContainer;
  return { ctx, renderer, styles, text };
};

describe("canvas text decorations", () => {
  it("honors thickness and offset and joins adjacent fragments without joining wrapped lines", async () => {
    const { ctx, renderer, styles, text } = setup();
    await renderer.renderTextNode(text, styles);
    expect(ctx.fillText).toHaveBeenCalledWith("hello", 10, 37);
    expect(ctx.fillRect.mock.calls).toEqual([
      [10, 41, 65, 3],
      [10, 71, 25, 3],
    ]);
  });

  it("positions underlines below descenders and permits negative offsets", async () => {
    const { ctx, renderer, styles, text } = setup({
      textUnderlinePosition: true,
      textUnderlineOffset: length("-2px"),
    });
    await renderer.renderTextNode(text, styles);
    expect(ctx.fillRect).toHaveBeenCalledWith(10, 40, 65, 3);
  });

  it("scales auto thickness with the font and retains transparent decoration color", async () => {
    const { ctx, renderer, styles, text } = setup({
      textDecorationThickness: null,
      textDecorationColor: 0,
    });
    await renderer.renderTextNode(text, styles);
    expect(ctx.fillRect).toHaveBeenCalledWith(10, 41, 65, 2);
    expect(ctx).toHaveProperty("fillStyle", "rgba(0,0,0,0)");
  });

  it("draws double lines with a gap", async () => {
    const { ctx, renderer, styles, text } = setup({ textDecorationStyle: "double" });
    await renderer.renderTextNode(text, styles);
    expect(ctx.fillRect).toHaveBeenCalledWith(10, 41, 65, 3);
    expect(ctx.fillRect).toHaveBeenCalledWith(10, 45, 65, 3);
  });

  it("rounds automatic thickness without adding an antialiased row", async () => {
    const { ctx, renderer, styles, text } = setup({
      fontSize: length("24px")!,
      textDecorationThickness: null,
      textUnderlineOffset: null,
    });
    await renderer.renderTextNode(text, styles);
    expect(ctx.fillRect).toHaveBeenCalledWith(10, 39, 65, 2);
  });

  it("rounds fractional CSS thickness and offset before display scaling", async () => {
    const { ctx, renderer, styles, text } = setup({
      textDecorationThickness: length("2.4px"),
      textUnderlineOffset: length("2.5px"),
    });
    await renderer.renderTextNode(text, styles);
    expect(ctx.fillRect).toHaveBeenCalledWith(10, 40, 65, 2);
  });

  it.each(["dotted", "dashed", "wavy"] as const)("draws %s as a path", async (style) => {
    const { ctx, renderer, styles, text } = setup({ textDecorationStyle: style });
    await renderer.renderTextNode(text, styles);
    expect(ctx.fillRect).not.toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalledTimes(2);
    if (style === "wavy") {
      expect(ctx.bezierCurveTo).toHaveBeenCalled();
      expect(ctx.clip).toHaveBeenCalledTimes(2);
    } else {
      expect(ctx.setLineDash).toHaveBeenCalledWith(style === "dotted" ? [3, 3] : [9, 6]);
    }
  });

  it("does not offset overline or line-through and draws decorations even for stroke-only text", async () => {
    const { ctx, renderer, styles, text } = setup({
      paintOrder: [PAINT_ORDER_LAYER.STROKE],
      textDecorationLine: [TEXT_DECORATION_LINE.OVERLINE, TEXT_DECORATION_LINE.LINE_THROUGH],
    });
    await renderer.renderTextNode(text, styles);
    expect(ctx.fillRect).toHaveBeenCalledWith(10, 17, 65, 3);
    expect(ctx.fillRect).toHaveBeenCalledWith(10, 30, 65, 3);
  });
});
