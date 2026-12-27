import { Context } from "../../core/context";
import { Parser } from "../syntax/parser";
import {
  CSSImageType,
  CSSURLImage,
  CSSGradientImage,
  image,
  isGradient,
  isSupportedImage,
} from "../types/image";

type Sides = [string, string, string, string];
export type BorderImage = {
  source: CSSURLImage | CSSGradientImage;
  slices: Sides;
  widths: Sides;
  outsets: Sides;
  repeat: [string, string];
  fill: boolean;
};

const sides = (value: string): Sides | null => {
  const parts = value.trim().split(/\s+/);
  if (parts.length > 4 || !parts.every((v) => /^(?:auto|(?:\d+\.?\d*|\.\d+)(?:px|%)?)$/.test(v)))
    return null;
  const [top, right = top, bottom = top, left = right] = parts;
  return [top, right, bottom, left];
};

export const parseBorderImage = (
  context: Context,
  style: CSSStyleDeclaration,
): BorderImage | null => {
  if (!style.borderImageSource || style.borderImageSource === "none") return null;
  const slice = style.borderImageSlice || "100%";
  const slices = sides(slice.replace(/\bfill\b/, ""));
  const widths = sides(style.borderImageWidth || "1");
  const outsets = sides(style.borderImageOutset || "0");
  const [x, y = x] = (style.borderImageRepeat || "stretch").split(/\s+/);
  if (!slices || !widths || !outsets) return null;
  const token = Parser.parseValue(style.borderImageSource);
  if (!isSupportedImage(token)) return null;
  try {
    const source = image.parse(context, token);
    if (source.type !== CSSImageType.URL && !isGradient(source)) return null;
    return {
      source: source as BorderImage["source"],
      slices,
      widths,
      outsets,
      repeat: [x, y],
      fill: /\bfill\b/.test(slice),
    };
  } catch {
    return null;
  }
};
