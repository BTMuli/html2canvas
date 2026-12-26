import { CSSValue, nonWhiteSpace, parseFunctionArgs, Parser } from "../syntax/parser";
import { TokenType } from "../syntax/tokenizer";

type Coordinate = { fraction: number; px: number };

export type PolygonClip = {
  box: "border-box" | "padding-box" | "content-box";
  fillRule: CanvasFillRule;
  points: [Coordinate, Coordinate][];
};

// Keep the percentage separate until layout supplies the reference box for each axis.
const coordinate = (value: CSSValue): Coordinate | null => {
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

export const parseClipPath = (value: string | undefined): PolygonClip | null => {
  if (!value || value === "none") return null;
  const tokens = Parser.parseValues(value).filter(nonWhiteSpace);
  if (tokens[0]?.type === TokenType.IDENT_TOKEN) tokens.reverse();
  const [shape, reference] = tokens;
  if (tokens.length > 2 || shape?.type !== TokenType.FUNCTION || shape.name !== "polygon") {
    return null;
  }
  if (reference && reference.type !== TokenType.IDENT_TOKEN) return null;
  const box = reference?.value ?? "border-box";
  if (box !== "border-box" && box !== "padding-box" && box !== "content-box") return null;

  const args = shape.values.filter(nonWhiteSpace);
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
    const x = coordinate(pair[0]);
    const y = coordinate(pair[1]);
    if (!x || !y) return null;
    points.push([x, y]);
  }
  return points.length >= 3 ? { box, fillRule, points } : null;
};
