import { CSSValue, isIdentToken, parseFunctionArgs } from "../../syntax/parser";
import { Context } from "../../../core/context";
import { angle, isAngle } from "../angle";
import { CSSConicGradientImage, CSSImageType, UnprocessedGradientColorStop } from "../image";
import { appendColorStop } from "./gradient";
import { FIFTY_PERCENT, LengthPercentage, isLengthPercentage } from "../length-percentage";

const parsePosition = (tokens: CSSValue[]): LengthPercentage[] => {
  const result: LengthPercentage[] = [];
  for (const token of tokens) {
    if (isLengthPercentage(token)) result.push(token);
    else if (isIdentToken(token)) {
      if (token.value === "center") result.push(FIFTY_PERCENT);
      else if (token.value === "left" || token.value === "top")
        result.push({ ...FIFTY_PERCENT, number: 0 });
      else if (token.value === "right" || token.value === "bottom")
        result.push({ ...FIFTY_PERCENT, number: 100 });
    }
  }
  return result.slice(0, 2);
};

export const conicGradient = (context: Context, tokens: CSSValue[]): CSSConicGradientImage => {
  let from = 0;
  let position: LengthPercentage[] = [];
  const stops: UnprocessedGradientColorStop[] = [];
  parseFunctionArgs(tokens).forEach((arg, index) => {
    const first = arg[0];
    if (
      index === 0 &&
      first &&
      isIdentToken(first) &&
      (first.value === "from" || first.value === "at")
    ) {
      for (let i = 0; i < arg.length; i++) {
        const token = arg[i];
        if (!token || !isIdentToken(token)) continue;
        const next = arg[i + 1];
        if (token.value === "from" && next && isAngle(next)) from = angle.parse(context, next);
        if (token.value === "at") position = parsePosition(arg.slice(i + 1));
      }
      return;
    }
    appendColorStop(context, stops, arg, true);
  });
  return { angle: from, position, stops, type: CSSImageType.CONIC_GRADIENT };
};

export const repeatingConicGradient = (
  context: Context,
  tokens: CSSValue[],
): CSSConicGradientImage => {
  return { ...conicGradient(context, tokens), type: CSSImageType.REPEATING_CONIC_GRADIENT };
};
