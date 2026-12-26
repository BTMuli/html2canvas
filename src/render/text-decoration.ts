import { isDimensionToken } from "../css/syntax/parser";
import { TextDecorationLength } from "../css/property-descriptors/text-decoration";
import { TokenType } from "../css/syntax/tokenizer";

/** Resolve decoration percentages and em lengths against the decorating font. */
export const decorationLength = (
  value: TextDecorationLength,
  fontSize: number,
  fallback: number,
): number => {
  if (value === null) return fallback;
  if (value.type === TokenType.PERCENTAGE_TOKEN) return (value.number * fontSize) / 100;
  if (isDimensionToken(value) && value.unit === "em") return value.number * fontSize;
  // getComputedStyle resolves other CSS lengths to pixels.
  return value.number;
};
