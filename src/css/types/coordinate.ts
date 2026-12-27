import { CSSValue, nonWhiteSpace } from "../syntax/parser";
import { TokenType } from "../syntax/tokenizer";

export type Coordinate = { fraction: number; px: number };

// Keep the percentage separate until layout supplies the reference box for each axis.
export const parseCoordinate = (value: CSSValue): Coordinate | null => {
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
