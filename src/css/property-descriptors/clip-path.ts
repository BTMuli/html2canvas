import { CSSValue, nonWhiteSpace, parseFunctionArgs, Parser } from "../syntax/parser";
import { TokenType } from "../syntax/tokenizer";

import { Coordinate, parseCoordinate } from "../types/coordinate";
export type { Coordinate } from "../types/coordinate";

type Radius = {
  x: Coordinate;
  y: Coordinate;
};

export type ClipReferenceBox = "border-box" | "padding-box" | "content-box";
export type ShapeRadius = Coordinate | "closest-side" | "farthest-side";

export type PolygonClip = {
  box: "border-box" | "padding-box" | "content-box";
  fillRule: CanvasFillRule;
  points: [Coordinate, Coordinate][];
};

export type InsetClip = {
  type: "inset";
  box: ClipReferenceBox;
  insets: [Coordinate, Coordinate, Coordinate, Coordinate];
  radii: [Radius, Radius, Radius, Radius];
  fillRule: CanvasFillRule;
};

export type CircleClip = {
  type: "circle";
  box: ClipReferenceBox;
  radius: ShapeRadius;
  center: [Coordinate, Coordinate];
  fillRule: CanvasFillRule;
};

export type EllipseClip = {
  type: "ellipse";
  box: ClipReferenceBox;
  radii: [ShapeRadius, ShapeRadius];
  center: [Coordinate, Coordinate];
  fillRule: CanvasFillRule;
};

export type PathClip = {
  type: "path";
  box: ClipReferenceBox;
  d: string;
  fillRule: CanvasFillRule;
};

export type XywhClip = {
  type: "xywh";
  box: ClipReferenceBox;
  x: Coordinate;
  y: Coordinate;
  width: Coordinate;
  height: Coordinate;
  radii: [Radius, Radius, Radius, Radius];
  fillRule: CanvasFillRule;
};

export type ClipPath = PolygonClip | InsetClip | CircleClip | EllipseClip | PathClip | XywhClip;

const expandQuad = <T>(values: T[]): [T, T, T, T] | null => {
  switch (values.length) {
    case 1:
      return [values[0], values[0], values[0], values[0]];
    case 2:
      return [values[0], values[1], values[0], values[1]];
    case 3:
      return [values[0], values[1], values[2], values[1]];
    case 4:
      return [values[0], values[1], values[2], values[3]];
    default:
      return null;
  }
};

const parseQuad = (tokens: CSSValue[]): [Coordinate, Coordinate, Coordinate, Coordinate] | null => {
  const values = tokens.map(parseCoordinate);
  return values.every((value): value is Coordinate => value !== null) ? expandQuad(values) : null;
};

const parseInset = (args: CSSValue[], box: InsetClip["box"]): InsetClip | null => {
  const round = args.findIndex(
    (value) => value.type === TokenType.IDENT_TOKEN && value.value === "round",
  );
  const insets = parseQuad(round === -1 ? args : args.slice(0, round));
  if (!insets) return null;
  const radii = parseRoundedRadii(args);
  return radii ? { type: "inset", box, insets, fillRule: "nonzero", radii } : null;
};

const zeroCoordinate = (): Coordinate => ({ fraction: 0, px: 0 });
const centerCoordinate = (): Coordinate => ({ fraction: 0.5, px: 0 });

const parsePosition = (values: CSSValue[]): [Coordinate, Coordinate] | null => {
  if (values.length === 0) return [centerCoordinate(), centerCoordinate()];
  if (values.length > 2) return null;
  const result: Coordinate[] = [];
  for (const value of values) {
    if (value.type === TokenType.IDENT_TOKEN) {
      switch (value.value) {
        case "left":
          result.push(zeroCoordinate());
          continue;
        case "center":
          result.push(centerCoordinate());
          continue;
        case "right":
          result.push({ fraction: 1, px: 0 });
          continue;
        case "top":
          result.push(zeroCoordinate());
          continue;
        case "bottom":
          result.push({ fraction: 1, px: 0 });
          continue;
      }
    }
    const coordinate = parseCoordinate(value);
    if (!coordinate) return null;
    result.push(coordinate);
  }
  const vertical = (v: CSSValue) =>
    v.type === TokenType.IDENT_TOKEN && (v.value === "top" || v.value === "bottom");
  if (
    vertical(values[0]) ||
    (values[1]?.type === TokenType.IDENT_TOKEN &&
      (values[1].value === "left" || values[1].value === "right"))
  )
    return [result[1] ?? centerCoordinate(), result[0]];
  return [result[0], result[1] ?? centerCoordinate()];
};

const parseRadius = (value: CSSValue | undefined): ShapeRadius | null => {
  if (!value) return "closest-side";
  if (value.type === TokenType.IDENT_TOKEN) {
    return value.value === "closest-side" || value.value === "farthest-side" ? value.value : null;
  }
  return parseCoordinate(value);
};

const parseRoundedRadii = (args: CSSValue[]): [Radius, Radius, Radius, Radius] | null => {
  const round = args.findIndex(
    (value) => value.type === TokenType.IDENT_TOKEN && value.value === "round",
  );
  const zero = { x: zeroCoordinate(), y: zeroCoordinate() };
  if (round === -1) return [zero, zero, zero, zero];
  const radii = args.slice(round + 1);
  const slash = radii.findIndex(
    (value) => value.type === TokenType.DELIM_TOKEN && value.value === "/",
  );
  const horizontal = parseQuad(slash === -1 ? radii : radii.slice(0, slash));
  const vertical = parseQuad(slash === -1 ? radii : radii.slice(slash + 1));
  if (!horizontal || !vertical) return null;
  return horizontal.map((x, index) => ({ x, y: vertical[index] })) as [
    Radius,
    Radius,
    Radius,
    Radius,
  ];
};

const parseCircle = (args: CSSValue[], box: ClipReferenceBox): CircleClip | null => {
  const at = args.findIndex(
    (value) => value.type === TokenType.IDENT_TOKEN && value.value === "at",
  );
  if ((at < 0 ? args.length : at) > 1 || (at >= 0 && at === args.length - 1)) return null;
  const radius = parseRadius((at === -1 ? args : args.slice(0, at))[0]);
  const center = parsePosition(at === -1 ? [] : args.slice(at + 1));
  return radius && center ? { type: "circle", box, radius, center, fillRule: "nonzero" } : null;
};

const parseEllipse = (args: CSSValue[], box: ClipReferenceBox): EllipseClip | null => {
  const at = args.findIndex(
    (value) => value.type === TokenType.IDENT_TOKEN && value.value === "at",
  );
  const radii = at === -1 ? args : args.slice(0, at);
  if ((radii.length && radii.length !== 2) || (at >= 0 && at === args.length - 1)) return null;
  const rx = parseRadius(radii[0]);
  const ry = parseRadius(radii[1] ?? radii[0]);
  const center = parsePosition(at === -1 ? [] : args.slice(at + 1));
  return rx && ry && center
    ? { type: "ellipse", box, radii: [rx, ry], center, fillRule: "nonzero" }
    : null;
};

const parsePath = (args: CSSValue[], box: ClipReferenceBox): PathClip | null => {
  let fillRule: CanvasFillRule = "nonzero";
  const values = args.slice();
  if (values[0]?.type === TokenType.IDENT_TOKEN) {
    if (values[0].value !== "nonzero" && values[0].value !== "evenodd") return null;
    const rule = values.shift();
    if (!rule || rule.type !== TokenType.IDENT_TOKEN) return null;
    fillRule = rule.value as CanvasFillRule;
    if (values.shift()?.type !== TokenType.COMMA_TOKEN) return null;
  }
  if (values.length !== 1 || values[0].type !== TokenType.STRING_TOKEN) return null;
  return { type: "path", box, d: values[0].value, fillRule };
};

const parseXywh = (args: CSSValue[], box: ClipReferenceBox): XywhClip | null => {
  const round = args.findIndex(
    (value) => value.type === TokenType.IDENT_TOKEN && value.value === "round",
  );
  const values = round === -1 ? args : args.slice(0, round);
  if (values.length !== 4) return null;
  const [x, y, width, height] = values.map(parseCoordinate);
  const radii = parseRoundedRadii(args);
  if (!x || !y || !width || !height || !radii) return null;
  return { type: "xywh", box, x, y, width, height, radii, fillRule: "nonzero" };
};

export const supportsPathClip = (): boolean =>
  typeof Path2D !== "undefined" &&
  typeof CanvasRenderingContext2D !== "undefined" &&
  typeof CanvasRenderingContext2D.prototype.getTransform === "function";

export const parseClipPath = (value: string | undefined): ClipPath | null => {
  if (!value || value === "none") return null;
  const tokens = Parser.parseValues(value).filter(nonWhiteSpace);
  if (tokens[0]?.type === TokenType.IDENT_TOKEN) tokens.reverse();
  const [shape, reference] = tokens;
  if (tokens.length > 2 || shape?.type !== TokenType.FUNCTION) return null;
  if (reference && reference.type !== TokenType.IDENT_TOKEN) return null;
  const box = reference?.value ?? "border-box";
  if (box !== "border-box" && box !== "padding-box" && box !== "content-box") return null;

  const args = shape.values.filter(nonWhiteSpace);
  if (shape.name === "inset") return parseInset(args, box);
  if (shape.name === "circle") return parseCircle(args, box);
  if (shape.name === "ellipse") return parseEllipse(args, box);
  if (shape.name === "path") return parsePath(args, box);
  if (shape.name === "xywh") return parseXywh(args, box);
  if (shape.name === "rect") {
    const round = args.findIndex(
      (value) => value.type === TokenType.IDENT_TOKEN && value.value === "round",
    );
    const values = round === -1 ? args : args.slice(0, round);
    if (values.length !== 4) return null;
    const resolved = values.map((value, index) => {
      if (value.type === TokenType.IDENT_TOKEN && value.value === "auto") {
        return zeroCoordinate();
      }
      const coordinate = parseCoordinate(value);
      return coordinate && (index === 1 || index === 2)
        ? { fraction: 1 - coordinate.fraction, px: -coordinate.px }
        : coordinate;
    });
    const radii = parseRoundedRadii(args);
    if (resolved.some((value) => !value) || !radii) return null;
    return {
      type: "inset",
      box,
      insets: resolved as [Coordinate, Coordinate, Coordinate, Coordinate],
      fillRule: "nonzero",
      radii,
    };
  }
  if (shape.name !== "polygon") return null;
  if (args[args.length - 1]?.type === TokenType.COMMA_TOKEN) return null;
  let pairs: CSSValue[][];
  try {
    pairs = parseFunctionArgs(args);
  } catch {
    // Empty arguments invalidate the entire shape.
    return null;
  }
  let fillRule: CanvasFillRule = "nonzero";
  if (pairs[0]?.length === 1 && pairs[0][0].type === TokenType.IDENT_TOKEN) {
    const rule = pairs[0][0].value;
    if (rule !== "nonzero" && rule !== "evenodd") return null;
    fillRule = rule;
    pairs.shift();
  }
  const points: PolygonClip["points"] = [];
  for (const pair of pairs) {
    if (pair.length !== 2) return null;
    const x = parseCoordinate(pair[0]);
    const y = parseCoordinate(pair[1]);
    if (!x || !y) return null;
    points.push([x, y]);
  }
  return points.length >= 3 ? { box, fillRule, points } : null;
};
