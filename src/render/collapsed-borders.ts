import { BORDER_STYLE } from "../css/property-descriptors/border-style";
import { DISPLAY } from "../css/property-descriptors/display";
import { VISIBILITY } from "../css/property-descriptors/visibility";
import { asString, Color, isTransparent } from "../css/types/color";
import { contains } from "../core/bitwise";
import { ElementContainer } from "../dom/element-container";

/** The four sides of a CSS border, in clockwise order. */
export const enum COLLAPSED_BORDER_SIDE {
  TOP = 0,
  RIGHT = 1,
  BOTTOM = 2,
  LEFT = 3,
}

/** A winning section of a collapsed border edge in document coordinates. */
export type CollapsedBorderSegment = {
  side: COLLAPSED_BORDER_SIDE;
  position: number;
  start: number;
  end: number;
  style: BORDER_STYLE;
  color: Color;
  width: number;
};

/** The resolved segments and the original borders that must be skipped. */
export type CollapsedBorders = {
  suppressed: Set<ElementContainer>;
  segments: CollapsedBorderSegment[];
};

const TABLE_DISPLAYS = DISPLAY.TABLE | DISPLAY.INLINE_TABLE;
const STRUCTURE = [
  TABLE_DISPLAYS,
  DISPLAY.TABLE_COLUMN_GROUP,
  DISPLAY.TABLE_COLUMN,
  DISPLAY.TABLE_ROW_GROUP | DISPLAY.TABLE_HEADER_GROUP | DISPLAY.TABLE_FOOTER_GROUP,
  DISPLAY.TABLE_ROW,
  DISPLAY.TABLE_CELL,
];
const STYLES = [BORDER_STYLE.DOTTED, BORDER_STYLE.DASHED, BORDER_STYLE.SOLID, BORDER_STYLE.DOUBLE];

const borderProperties = [
  ["borderTopStyle", "borderTopColor", "borderTopWidth"],
  ["borderRightStyle", "borderRightColor", "borderRightWidth"],
  ["borderBottomStyle", "borderBottomColor", "borderBottomWidth"],
  ["borderLeftStyle", "borderLeftColor", "borderLeftWidth"],
] as const;

type Candidate = CollapsedBorderSegment & { priority: number; order: number };
type Edge = { candidate: Candidate; start: boolean };
type Lines = Map<number, Map<number, Edge[]>>;

// Hidden wins even when its computed width is zero. Otherwise resolve ties
// by width, line style, box type and finally tree order.
const compare = (a: Candidate, b: Candidate): number =>
  Number(a.style === BORDER_STYLE.HIDDEN) - Number(b.style === BORDER_STYLE.HIDDEN) ||
  a.width - b.width ||
  STYLES.indexOf(a.style) - STYLES.indexOf(b.style) ||
  a.priority - b.priority ||
  b.order - a.order;

const addEdge = (lines: Lines, candidate: Candidate): void => {
  const events = lines.get(candidate.position) || new Map<number, Edge[]>();
  lines.set(candidate.position, events);
  for (const start of [true, false]) {
    const point = start ? candidate.start : candidate.end;
    const edges = events.get(point) || [];
    edges.push({ candidate, start });
    events.set(point, edges);
  }
};

// Sweep each grid line independently. A spanning cell can have different
// winners along different parts of the same side.
const resolveLine = (events: Map<number, Edge[]>, segments: CollapsedBorderSegment[]): void => {
  const active = new Set<Candidate>();
  const points = Array.from(events.keys()).sort((a, b) => a - b);
  for (let i = 0; i + 1 < points.length; i++) {
    const start = points[i];
    const end = points[i + 1];
    events.get(start)?.forEach((edge) => {
      if (edge.start) active.add(edge.candidate);
      else active.delete(edge.candidate);
    });
    let winner: Candidate | undefined;
    for (const candidate of active) {
      if (!winner || compare(candidate, winner) > 0) winner = candidate;
    }
    if (!winner || winner.style === BORDER_STYLE.HIDDEN) continue;
    const previous = segments[segments.length - 1];
    if (
      previous &&
      previous.side === winner.side &&
      previous.position === winner.position &&
      previous.end === start &&
      previous.style === winner.style &&
      previous.color === winner.color &&
      previous.width === winner.width
    ) {
      previous.end = end;
    } else {
      segments.push({ ...winner, start, end });
    }
  }
};

export const prepareCollapsedBorders = (table: ElementContainer): CollapsedBorders => {
  const suppressed = new Set<ElementContainer>();
  const segments: CollapsedBorderSegment[] = [];
  if (
    !contains(table.styles.display, TABLE_DISPLAYS) ||
    table.styles.borderCollapse !== "collapse"
  ) {
    return { suppressed, segments };
  }

  const horizontal: Lines = new Map();
  const vertical: Lines = new Map();
  let order = 0;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  const visit = (container: ElementContainer): void => {
    const { styles, bounds } = container;
    const priority = STRUCTURE.findIndex((value) => contains(styles.display, value));
    if (priority < 0 || (priority === 0 && container !== table)) return;
    const index = order++;
    if (contains(styles.display, DISPLAY.TABLE_CELL)) {
      minX = Math.min(minX, bounds.left);
      minY = Math.min(minY, bounds.top);
      maxX = Math.max(maxX, bounds.left + bounds.width);
      maxY = Math.max(maxY, bounds.top + bounds.height);
    } else {
      container.elements.forEach(visit);
    }

    // The table's DOMRect includes outer half-borders. The cell grid is
    // already measured at the shared centerlines, including the perimeter.
    const grid = container === table && minX < maxX && minY < maxY;
    const left = grid ? minX : bounds.left;
    const top = grid ? minY : bounds.top;
    const right = grid ? maxX : bounds.left + bounds.width;
    const bottom = grid ? maxY : bounds.top + bounds.height;
    if (
      right <= left ||
      bottom <= top ||
      styles.visibility === VISIBILITY.HIDDEN ||
      styles.visibility === VISIBILITY.COLLAPSE
    )
      return;
    borderProperties.forEach(([styleKey, colorKey, widthKey], side) => {
      const style = styles[styleKey];
      const width = styles[widthKey];
      if (style === BORDER_STYLE.NONE || (width <= 0 && style !== BORDER_STYLE.HIDDEN)) return;
      suppressed.add(container);
      const across = side === COLLAPSED_BORDER_SIDE.TOP || side === COLLAPSED_BORDER_SIDE.BOTTOM;
      addEdge(across ? horizontal : vertical, {
        side,
        style,
        width,
        color: styles[colorKey],
        priority,
        order: index,
        position: [top, right, bottom, left][side],
        start: across ? left : top,
        end: across ? right : bottom,
      });
    });
  };
  visit(table);
  horizontal.forEach((events) => resolveLine(events, segments));
  const horizontalCount = segments.length;
  vertical.forEach((events) => resolveLine(events, segments));
  // At each outer corner the horizontal stroke continues to the outside
  // of the adjoining vertical stroke, beyond the cell centerline.
  for (let i = 0; i < horizontalCount; i++) {
    const edge = segments[i];
    if (edge.position !== minY && edge.position !== maxY) continue;
    if (edge.start !== minX && edge.end !== maxX) continue;
    for (let j = horizontalCount; j < segments.length; j++) {
      const side = segments[j];
      if (edge.position !== side.start && edge.position !== side.end) continue;
      if (edge.start === minX && side.position === minX) edge.start -= side.width / 2;
      if (edge.end === maxX && side.position === maxX) edge.end += side.width / 2;
    }
  }
  return { suppressed, segments };
};

const drawSolid = (
  context: CanvasRenderingContext2D,
  segment: CollapsedBorderSegment,
  width: number,
): void => {
  const horizontal =
    segment.side === COLLAPSED_BORDER_SIDE.TOP || segment.side === COLLAPSED_BORDER_SIDE.BOTTOM;
  if (horizontal) {
    context.fillRect(
      segment.start,
      segment.position - width / 2,
      segment.end - segment.start,
      width,
    );
  } else {
    context.fillRect(
      segment.position - width / 2,
      segment.start,
      width,
      segment.end - segment.start,
    );
  }
};

const drawDouble = (context: CanvasRenderingContext2D, segment: CollapsedBorderSegment): void => {
  if (segment.width < 3) {
    drawSolid(context, segment, segment.width);
    return;
  }
  const stripe = segment.width / 3;
  drawSolid(
    context,
    { ...segment, position: segment.position - segment.width / 2 + stripe / 2 },
    stripe,
  );
  drawSolid(
    context,
    { ...segment, position: segment.position + segment.width / 2 - stripe / 2 },
    stripe,
  );
};

const drawDashedOrDotted = (
  context: CanvasRenderingContext2D,
  segment: CollapsedBorderSegment,
): void => {
  const horizontal =
    segment.side === COLLAPSED_BORDER_SIDE.TOP || segment.side === COLLAPSED_BORDER_SIDE.BOTTOM;
  context.beginPath();
  if (horizontal) {
    context.moveTo(segment.start, segment.position);
    context.lineTo(segment.end, segment.position);
  } else {
    context.moveTo(segment.position, segment.start);
    context.lineTo(segment.position, segment.end);
  }
  const dash = segment.style === BORDER_STYLE.DOTTED ? segment.width : segment.width * 2;
  context.setLineDash([dash, dash]);
  context.lineWidth = segment.width;
  context.lineCap = segment.style === BORDER_STYLE.DOTTED ? "round" : "butt";
  context.stroke();
  context.setLineDash([]);
};

/** Paints prepared collapsed border segments on a canvas in CSS coordinates. */
export const drawCollapsedBorders = (
  context: CanvasRenderingContext2D,
  collapsed: CollapsedBorders,
): void => {
  collapsed.segments.forEach((segment) => {
    if (segment.style === BORDER_STYLE.NONE || segment.width <= 0 || isTransparent(segment.color)) {
      return;
    }
    context.save();
    context.fillStyle = asString(segment.color);
    context.strokeStyle = asString(segment.color);
    if (segment.style === BORDER_STYLE.DOUBLE) {
      drawDouble(context, segment);
    } else if (segment.style === BORDER_STYLE.DASHED || segment.style === BORDER_STYLE.DOTTED) {
      drawDashedOrDotted(context, segment);
    } else {
      drawSolid(context, segment, segment.width);
    }
    context.restore();
  });
};
