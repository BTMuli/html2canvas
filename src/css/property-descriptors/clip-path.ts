import { CSSValue, nonWhiteSpace, parseFunctionArgs, Parser } from "../syntax/parser";
import { TokenType } from "../syntax/tokenizer";

export type Coordinate = { fraction: number; px: number };

type Radius = {
  x: Coordinate;
  y: Coordinate;
};

export type PolygonClip = {
  box: "border-box" | "padding-box" | "content-box";
  fillRule: CanvasFillRule;
  points: [Coordinate, Coordinate][];
};

export type InsetClip = {
  type: "inset";
  box: "border-box" | "padding-box" | "content-box";
  insets: [Coordinate, Coordinate, Coordinate, Coordinate];
  radii: [Radius, Radius, Radius, Radius];
  fillRule: CanvasFillRule;
};

export type ClipPath = PolygonClip | InsetClip;

// Keep the percentage separate until layout supplies the reference box for each axis.
const parseCoordinate = (value: CSSValue): Coordinate | null => {
  const terms =
    value.type === TokenType.FUNCTION && value.name === "calc"
      ? value.values.filter(nonWhiteSpace)
      : [value];
  if (terms.length % 2 === 0) return null;
  let fraction = 0;
  let px = 0;
  let sign = 1;
  for (let i = 0; i < terms.length; i++) {
    const term = terms[i];
    if (i % 2 === 1) {
      if (term.type !== TokenType.DELIM_TOKEN || (term.value !== "+" && term.value !== "-")) {
        return null;
      }
      sign = term.value === "+" ? 1 : -1;
    } else if (term.type === TokenType.PERCENTAGE_TOKEN) {
      fraction += (sign * term.number) / 100;
    } else if (term.type === TokenType.DIMENSION_TOKEN && term.unit === "px") {
      px += sign * term.number;
    } else if (term.type !== TokenType.NUMBER_TOKEN || term.number !== 0) {
      return null;
    }
  }
  return isFinite(fraction) && isFinite(px) ? { fraction, px } : null;
};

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
  const zero: Coordinate = { fraction: 0, px: 0 };
  const square = { x: zero, y: zero };
  const clip: InsetClip = {
    type: "inset",
    box,
    insets,
    fillRule: "nonzero",
    radii: [square, square, square, square],
  };
  if (round === -1) return clip;

  const radii = args.slice(round + 1);
  const slash = radii.findIndex(
    (value) => value.type === TokenType.DELIM_TOKEN && value.value === "/",
  );
  const horizontal = parseQuad(slash === -1 ? radii : radii.slice(0, slash));
  const vertical = slash === -1 ? horizontal : parseQuad(radii.slice(slash + 1));
  if (!horizontal || !vertical) return null;
  for (let i = 0; i < 4; i++) clip.radii[i] = { x: horizontal[i], y: vertical[i] };
  return clip;
};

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
