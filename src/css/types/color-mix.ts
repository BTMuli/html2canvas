import { CSSValue, parseFunctionArgs } from "../syntax/parser";
import { TokenType } from "../syntax/tokenizer";
import {
  decodeSRGB,
  encodeSRGB,
  linearToOklab,
  mapRGB,
  oklabToLinear,
  RGB,
  SRGBColor,
} from "./modern-color";

function parseStop(tokens: CSSValue[]): { color: CSSValue; weight?: number } {
  if (tokens.length === 1) return { color: tokens[0] };
  const [weight, color] =
    tokens[0].type === TokenType.PERCENTAGE_TOKEN ? tokens : [tokens[1], tokens[0]];
  if (
    tokens.length !== 2 ||
    weight.type !== TokenType.PERCENTAGE_TOKEN ||
    !(weight.number >= 0 && weight.number <= 100)
  ) {
    throw new Error("Invalid color-mix() percentage");
  }
  return { color, weight: weight.number };
}

function interpolationSpace(tokens: CSSValue[]): string {
  const [keyword, space] = tokens;
  if (
    tokens.length === 2 &&
    keyword.type === TokenType.IDENT_TOKEN &&
    keyword.value.toLowerCase() === "in" &&
    space.type === TokenType.IDENT_TOKEN
  ) {
    const name = space.value.toLowerCase();
    if (name === "srgb" || name === "srgb-linear" || name === "oklab") return name;
  }
  throw new Error("Unsupported color-mix() interpolation method");
}

// https://www.w3.org/TR/css-color-5/#color-mix
export function parseColorMix(args: CSSValue[], parse: (token: CSSValue) => SRGBColor): SRGBColor {
  const parts = parseFunctionArgs(args);
  if (
    (parts.length !== 2 && parts.length !== 3) ||
    args.filter((token) => token.type === TokenType.COMMA_TOKEN).length !== parts.length - 1
  ) {
    throw new Error("Expected two colors in color-mix()");
  }
  const space = parts.length === 3 ? interpolationSpace(parts[0]) : "oklab";
  const first = parseStop(parts[parts.length - 2]);
  const second = parseStop(parts[parts.length - 1]);
  const p = first.weight ?? 100 - (second.weight ?? 50);
  const q = second.weight ?? 100 - p;
  const left = parse(first.color);
  const right = parse(second.color);

  // Premultiply in the interpolation space. A total below 100% also reduces opacity.
  const a = p * left.alpha;
  const b = q * right.alpha;
  if (a + b === 0) return { rgb: [0, 0, 0], alpha: 0 };
  const convert = (rgb: RGB): RGB => {
    if (space === "srgb") return rgb;
    const linear = mapRGB(rgb, decodeSRGB);
    return space === "oklab" ? linearToOklab(linear) : linear;
  };
  const x = convert(left.rgb);
  const y = convert(right.rgb);
  const mixed = x.map((v, i) => (v * a + y[i] * b) / (a + b)) as RGB;
  const rgb =
    space === "srgb"
      ? mixed
      : mapRGB(space === "oklab" ? oklabToLinear(...mixed) : mixed, encodeSRGB);
  return { rgb, alpha: (a + b) / Math.max(100, p + q) };
}
