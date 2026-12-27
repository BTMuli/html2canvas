import { Context } from "../../core/context";
import { backgroundRepeat } from "./background-repeat";
import { backgroundSize } from "./background-size";
import {
  CSSGradientImage,
  CSSImageType,
  CSSURLImage,
  image,
  isGradient,
  isSupportedImage,
} from "../types/image";
import { Parser, parseFunctionArgs, isIdentToken } from "../syntax/parser";

export type MaskImage = (CSSGradientImage | CSSURLImage | null)[];

// A missing or unsupported layer must not shift the position/size of later layers.
export const parseMaskImage = (context: Context, value: string): MaskImage => {
  if (!value || value.trim() === "none") return [];
  try {
    const layers: MaskImage = [];
    for (const args of parseFunctionArgs(Parser.parseValues(value))) {
      const token = args[0];
      if (args.length !== 1) return [];
      if (isIdentToken(token) && token.value === "none") {
        layers.push(null);
        continue;
      }
      if (!isSupportedImage(token)) return [];
      const source = image.parse(context, token);
      if (source.type === CSSImageType.URL) layers.push(source as CSSURLImage);
      else if (isGradient(source) && source.stops.length >= 2) layers.push(source);
      else return [];
    }
    return layers.some((layer) => layer !== null) ? layers : [];
  } catch {
    return [];
  }
};

export const parseMaskPosition = (value: string) => (value || "0% 0%").split(/,\s*/);
export const parseMaskRepeat = (context: Context, value: string) =>
  backgroundRepeat.parse(context, Parser.parseValues(value || "repeat"));
export const parseMaskSize = (context: Context, value: string) =>
  backgroundSize.parse(context, Parser.parseValues(value || "auto"));
