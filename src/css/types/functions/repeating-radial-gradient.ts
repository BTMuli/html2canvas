import { CSSValue } from "../../syntax/parser";
import { Context } from "../../../core/context";
import { CSSImageType, CSSRadialGradientImage } from "../image";
import { radialGradient } from "./radial-gradient";

export const repeatingRadialGradient = (
  context: Context,
  tokens: CSSValue[],
): CSSRadialGradientImage => {
  return { ...radialGradient(context, tokens), type: CSSImageType.REPEATING_RADIAL_GRADIENT };
};
