import { CSSParsedDeclaration } from "../../css";
import { BORDER_STYLE } from "../../css/property-descriptors/border-style";
import { DISPLAY } from "../../css/property-descriptors/display";
import { COLORS } from "../../css/types/color";
import { Bounds } from "../../css/layout/bounds";
import { ElementContainer } from "../../dom/element-container";
import {
  COLLAPSED_BORDER_SIDE,
  drawCollapsedBorders,
  prepareCollapsedBorders,
} from "../collapsed-borders";

type BorderValues = Partial<{
  borderTopStyle: BORDER_STYLE;
  borderRightStyle: BORDER_STYLE;
  borderBottomStyle: BORDER_STYLE;
  borderLeftStyle: BORDER_STYLE;
  borderTopWidth: number;
  borderRightWidth: number;
  borderBottomWidth: number;
  borderLeftWidth: number;
}>;

const createContainer = (
  display: number,
  bounds: Bounds,
  border: BorderValues = {},
): ElementContainer => {
  const styles = {
    display,
    borderCollapse: display === DISPLAY.TABLE ? "collapse" : "separate",
    borderTopStyle: BORDER_STYLE.NONE,
    borderRightStyle: BORDER_STYLE.NONE,
    borderBottomStyle: BORDER_STYLE.NONE,
    borderLeftStyle: BORDER_STYLE.NONE,
    borderTopColor: COLORS.BLACK,
    borderRightColor: COLORS.BLACK,
    borderBottomColor: COLORS.BLACK,
    borderLeftColor: COLORS.BLACK,
    borderTopWidth: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderLeftWidth: 0,
    ...border,
  } as CSSParsedDeclaration;
  return {
    styles,
    bounds,
    elements: [],
  } as unknown as ElementContainer;
};

describe("collapsed table borders", () => {
  it("chooses the wider shared cell edge and suppresses the participating borders", () => {
    const table = createContainer(DISPLAY.TABLE, new Bounds(0, 0, 100, 40), {
      borderTopStyle: BORDER_STYLE.SOLID,
      borderTopWidth: 1,
    });
    const row = createContainer(DISPLAY.TABLE_ROW, new Bounds(0, 0, 100, 40));
    const left = createContainer(DISPLAY.TABLE_CELL, new Bounds(0, 0, 50, 40), {
      borderRightStyle: BORDER_STYLE.SOLID,
      borderRightWidth: 2,
    });
    const right = createContainer(DISPLAY.TABLE_CELL, new Bounds(50, 0, 50, 40), {
      borderLeftStyle: BORDER_STYLE.SOLID,
      borderLeftWidth: 3,
    });
    table.elements.push(row);
    row.elements.push(left, right);

    const collapsed = prepareCollapsedBorders(table);
    const shared = collapsed.segments.find(
      (segment) =>
        segment.side === COLLAPSED_BORDER_SIDE.LEFT &&
        segment.position === 50 &&
        segment.start === 0 &&
        segment.end === 40,
    );
    expect(shared).toMatchObject({ width: 3, style: BORDER_STYLE.SOLID });
    expect(collapsed.suppressed).toEqual(new Set([table, left, right]));
  });

  it("returns no segments for separate tables", () => {
    const table = createContainer(DISPLAY.TABLE, new Bounds(0, 0, 10, 10), {
      borderBottomStyle: BORDER_STYLE.SOLID,
      borderBottomWidth: 1,
    });
    table.styles.borderCollapse = "separate";
    expect(prepareCollapsedBorders(table)).toEqual({ suppressed: new Set(), segments: [] });
  });

  it("splits a spanning cell where the adjacent winning style changes", () => {
    const table = createContainer(DISPLAY.TABLE, new Bounds(0, 0, 100, 40));
    const span = createContainer(DISPLAY.TABLE_CELL, new Bounds(0, 0, 50, 40), {
      borderRightStyle: BORDER_STYLE.SOLID,
      borderRightWidth: 2,
    });
    const first = createContainer(DISPLAY.TABLE_CELL, new Bounds(50, 0, 50, 20), {
      borderLeftStyle: BORDER_STYLE.DASHED,
      borderLeftWidth: 2,
    });
    const last = createContainer(DISPLAY.TABLE_CELL, new Bounds(50, 20, 50, 20), {
      borderLeftStyle: BORDER_STYLE.DOUBLE,
      borderLeftWidth: 4,
    });
    table.elements.push(span, first, last);
    expect(prepareCollapsedBorders(table).segments).toMatchObject([
      { position: 50, start: 0, end: 20, style: BORDER_STYLE.SOLID },
      { position: 50, start: 20, end: 40, style: BORDER_STYLE.DOUBLE },
    ]);
  });

  it("does not absorb borders from a nested table", () => {
    const outer = createContainer(DISPLAY.TABLE, new Bounds(0, 0, 100, 40), {
      borderTopStyle: BORDER_STYLE.SOLID,
      borderTopWidth: 1,
    });
    const row = createContainer(DISPLAY.TABLE_ROW, new Bounds(0, 0, 100, 40));
    const cell = createContainer(DISPLAY.TABLE_CELL, new Bounds(0, 0, 100, 40));
    const nested = createContainer(DISPLAY.TABLE, new Bounds(20, 10, 60, 20), {
      borderLeftStyle: BORDER_STYLE.SOLID,
      borderLeftWidth: 4,
    });
    outer.elements.push(row);
    row.elements.push(cell);
    cell.elements.push(nested);

    const collapsed = prepareCollapsedBorders(outer);
    expect(collapsed.suppressed.has(nested)).toBe(false);
    expect(collapsed.segments.some((segment) => segment.position === 20)).toBe(false);
  });

  it("draws solid, double and dotted segments in CSS coordinates", () => {
    const context = {
      save: jest.fn(),
      restore: jest.fn(),
      fillRect: jest.fn(),
      beginPath: jest.fn(),
      moveTo: jest.fn(),
      lineTo: jest.fn(),
      setLineDash: jest.fn(),
      stroke: jest.fn(),
    } as unknown as CanvasRenderingContext2D;
    drawCollapsedBorders(context, {
      suppressed: new Set(),
      segments: [
        {
          side: COLLAPSED_BORDER_SIDE.TOP,
          position: 10,
          start: 0,
          end: 20,
          width: 2,
          style: BORDER_STYLE.SOLID,
          color: COLORS.BLACK,
        },
        {
          side: COLLAPSED_BORDER_SIDE.LEFT,
          position: 20,
          start: 0,
          end: 20,
          width: 6,
          style: BORDER_STYLE.DOUBLE,
          color: COLORS.BLACK,
        },
        {
          side: COLLAPSED_BORDER_SIDE.BOTTOM,
          position: 30,
          start: 0,
          end: 20,
          width: 2,
          style: BORDER_STYLE.DOTTED,
          color: COLORS.BLACK,
        },
      ],
    });

    expect(context.fillRect).toHaveBeenCalledWith(0, 9, 20, 2);
    expect(context.fillRect).toHaveBeenCalledWith(17, 0, 2, 20);
    expect(context.fillRect).toHaveBeenCalledWith(21, 0, 2, 20);
    expect(context.setLineDash).toHaveBeenCalledWith([2, 2]);
    expect(context.stroke).toHaveBeenCalledTimes(1);
  });
});
