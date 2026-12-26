import type { Context } from "../../core/context";
import type { ColorFilter } from "../../render/color-filter";
import { CSSValue, nonWhiteSpace, Parser } from "../syntax/parser";
import { TokenType } from "../syntax/tokenizer";
import { angle, isAngle } from "../types/angle";
import { color, Color } from "../types/color";

export type Filter =
  | ColorFilter
  | { name: "blur"; radius: number }
  | { name: "drop-shadow"; x: number; y: number; radius: number; color: Color };

const pixelLength = (token: CSSValue): number | null => {
  if (token.type === TokenType.NUMBER_TOKEN && token.number === 0) return 0;
  return token.type === TokenType.DIMENSION_TOKEN && token.unit === "px" && isFinite(token.number)
    ? token.number
    : null;
};

const parseShadow = (context: Context, args: CSSValue[], currentColor: Color): Filter | null => {
  const lengths: number[] = [];
  let tint: Color | undefined;
  for (const token of args) {
    const px = pixelLength(token);
    if (px !== null) {
      lengths.push(px);
    } else if (
      tint === undefined &&
      (token.type === TokenType.FUNCTION ||
        token.type === TokenType.HASH_TOKEN ||
        token.type === TokenType.IDENT_TOKEN)
    ) {
      try {
        tint =
          token.type === TokenType.IDENT_TOKEN && token.value.toLowerCase() === "currentcolor"
            ? currentColor
            : color.parse(context, token);
      } catch {
        // Skip an unsupported shadow color without dropping the other filters.
        return null;
      }
    } else {
      return null;
    }
  }
  const [x, y, radius = 0] = lengths;
  if (lengths.length < 2 || lengths.length > 3 || radius < 0) return null;
  return { name: "drop-shadow", x, y, radius, color: tint ?? currentColor };
};

const parseFunction = (
  context: Context,
  name: string,
  args: CSSValue[],
  currentColor: Color,
): Filter | null => {
  if (name === "drop-shadow") return parseShadow(context, args, currentColor);
  if (args.length > 1) return null;
  const arg = args[0];
  if (name === "blur") {
    const radius = arg ? pixelLength(arg) : 0;
    return radius !== null && radius >= 0 ? { name, radius } : null;
  }
  if (name === "hue-rotate") {
    if (!arg || (arg.type === TokenType.NUMBER_TOKEN && arg.number === 0))
      return { name, value: 0 };
    if (!isAngle(arg)) return null;
    const value = (angle.parse(context, arg) * 180) / Math.PI;
    return isFinite(value) ? { name, value } : null;
  }
  let value = 1;
  if (arg) {
    if (arg.type !== TokenType.NUMBER_TOKEN && arg.type !== TokenType.PERCENTAGE_TOKEN) return null;
    value = arg.type === TokenType.PERCENTAGE_TOKEN ? arg.number / 100 : arg.number;
    if (!isFinite(value) || value < 0) return null;
  }
  switch (name) {
    case "brightness":
    case "contrast":
    case "saturate":
      return { name, value };
    case "grayscale":
    case "invert":
    case "opacity":
    case "sepia":
      return { name, value: Math.min(1, value) };
    default:
      return null;
  }
};

/** Preserve computed CSS order. Only adjacent Gaussian blurs can be combined. */
export const parseFilters = (
  context: Context,
  value: string | undefined,
  currentColor: Color,
): Filter[] => {
  const filters: Filter[] = [];
  if (!value || value === "none") return filters;
  for (const token of Parser.parseValues(value)) {
    if (token.type !== TokenType.FUNCTION) continue;
    const filter = parseFunction(
      context,
      token.name,
      token.values.filter(nonWhiteSpace),
      currentColor,
    );
    if (!filter) continue;
    const previous = filters[filters.length - 1];
    if (filter.name === "blur" && previous && previous.name === "blur") {
      previous.radius = Math.sqrt(previous.radius ** 2 + filter.radius ** 2);
    } else {
      filters.push(filter);
    }
  }
  return filters;
};
