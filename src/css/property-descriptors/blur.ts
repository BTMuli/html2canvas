import { Parser } from "../syntax/parser";
import { TokenType } from "../syntax/tokenizer";

// Computed filter lengths are in CSS pixels. Independent Gaussian blurs add variance.
export const parseBlur = (value: string | undefined): number | null => {
  let variance = 0;
  let found = false;
  for (const token of Parser.parseValues(value || "none")) {
    if (token.type !== TokenType.FUNCTION || token.name !== "blur") continue;
    const args = token.values.filter((arg) => arg.type !== TokenType.WHITESPACE_TOKEN);
    const arg = args[0];
    if (!arg) {
      found = true;
    } else if (
      args.length === 1 &&
      ((arg.type === TokenType.DIMENSION_TOKEN && arg.unit === "px") ||
        (arg.type === TokenType.NUMBER_TOKEN && arg.number === 0)) &&
      arg.number >= 0 &&
      isFinite(arg.number)
    ) {
      found = true;
      variance += arg.number * arg.number;
    }
  }
  return found && isFinite(variance) ? Math.sqrt(variance) : null;
};
