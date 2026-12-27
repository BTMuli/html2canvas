import { CSSValue } from "../../syntax/parser";
import { Context } from "../../../core/context";
import { CSSImageType, CSSLinearGradientImage } from "../image";
import { linearGradient } from "./linear-gradient";

export const repeatingLinearGradient = (
  context: Context,
  tokens: CSSValue[],
): CSSLinearGradientImage => {
  return { ...linearGradient(context, tokens), type: CSSImageType.REPEATING_LINEAR_GRADIENT };
};
