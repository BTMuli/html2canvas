import { Context } from "../../core/context";
import { nonWhiteSpace, Parser } from "../syntax/parser";
import { TokenType } from "../syntax/tokenizer";
import { linearGradient } from "../types/functions/linear-gradient";
import { radialGradient } from "../types/functions/radial-gradient";
import { CSSLinearGradientImage, CSSRadialGradientImage } from "../types/image";

export type GradientMask = CSSLinearGradientImage | CSSRadialGradientImage;

// A partial mask can hide otherwise visible content. Ignore unsupported layer lists as a whole.
export const parseMaskImage = (context: Context, value: string): GradientMask | null => {
  if (!value || value === "none") return null;
  const tokens = Parser.parseValues(value).filter(nonWhiteSpace);
  const token = tokens[0];
  if (tokens.length !== 1 || token.type !== TokenType.FUNCTION) return null;
  const parse =
    token.name === "linear-gradient"
      ? linearGradient
      : token.name === "radial-gradient"
        ? radialGradient
        : null;
  if (!parse) return null;
  try {
    const mask = parse(context, token.values);
    return mask.stops.length >= 2 ? mask : null;
  } catch {
    return null;
  }
};
