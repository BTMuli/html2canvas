import { Context } from "../../core/context";
import { CSSValue } from "../syntax/parser";
import { TokenType } from "../syntax/tokenizer";
import { angle, deg } from "./angle";

export type RGB = [number, number, number];
export interface SRGBColor {
  rgb: RGB;
  alpha: number;
}
type Matrix = [RGB, RGB, RGB];

const XYZ_TO_SRGB: Matrix = [
  [3.2409699419045226, -1.537383177570094, -0.4986107602930034],
  [-0.9692436362808796, 1.8759675015077202, 0.0415550574071756],
  [0.0556300796969937, -0.2039769588889765, 1.0569715142428786],
];
const P3_TO_XYZ: Matrix = [
  [0.4865709486482162, 0.265667693169093, 0.1982172852343625],
  [0.2289745640697488, 0.6917385218365064, 0.079286914093745],
  [0, 0.0451133818589026, 1.043944368900976],
];
const A98_TO_XYZ: Matrix = [
  [0.5766690429101305, 0.1855582379065463, 0.1882286462349947],
  [0.297344975250536, 0.627363566255466, 0.0752914584939979],
  [0.0270313613864123, 0.0706888525358272, 0.9913375368376388],
];
const PROPHOTO_TO_XYZ_D50: Matrix = [
  [0.7977666449006423, 0.1351812974005331, 0.0313477341283922],
  [0.2880748288194013, 0.711835234241873, 0.0000899369387256],
  [0, 0, 0.8251046025104601],
];
const REC2020_TO_XYZ: Matrix = [
  [0.6369580483012914, 0.1446169035862083, 0.1688809751641721],
  [0.2627002120112671, 0.6779980715188708, 0.059301716469862],
  [0, 0.0280726930490874, 1.060985057710791],
];
const D50_TO_D65: Matrix = [
  [0.955473421488075, -0.0230984549487647, 0.0632592432005707],
  [-0.0283697093338637, 1.0099953980813041, 0.0210414411919173],
  [0.0123140148644819, -0.0205076492988989, 1.330365926242124],
];

// CSS Color 4 uses D50 Lab, D65 RGB and signed transfer functions.
// https://www.w3.org/TR/css-color-4/#color-conversion-code
const convert = (m: Matrix, v: RGB): RGB =>
  m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) as RGB;
export const mapRGB = (v: RGB, fn: (value: number) => number): RGB => v.map(fn) as RGB;
const clamp = (v: number, max = 1): number => Math.max(0, Math.min(max, v));
const signed = (v: number, fn: (abs: number) => number): number =>
  (v < 0 ? -1 : 1) * fn(Math.abs(v));

export const decodeSRGB = (v: number): number =>
  signed(v, (a) => (a <= 0.04045 ? a / 12.92 : Math.pow((a + 0.055) / 1.055, 2.4)));
export const encodeSRGB = (v: number): number =>
  signed(v, (a) => (a <= 0.0031308 ? 12.92 * a : 1.055 * Math.pow(a, 1 / 2.4) - 0.055));

const xyzToLinear = (xyz: RGB, d50 = false): RGB =>
  convert(XYZ_TO_SRGB, d50 ? convert(D50_TO_D65, xyz) : xyz);

function labToLinear(l: number, a: number, b: number): RGB {
  const f = (l + 16) / 116;
  const inverse = (v: number) => (v > 6 / 29 ? v * v * v : (108 / 841) * (v - 4 / 29));
  return xyzToLinear(
    [
      inverse(f + a / 500) * (0.3457 / 0.3585),
      inverse(f),
      inverse(f - b / 200) * ((1 - 0.3457 - 0.3585) / 0.3585),
    ],
    true,
  );
}

export function linearToOklab(rgb: RGB): RGB {
  const lms = convert(
    [
      [0.4122214708, 0.5363325363, 0.0514459929],
      [0.2119034982, 0.6806995451, 0.1073969566],
      [0.0883024619, 0.2817188376, 0.6299787005],
    ],
    rgb,
  );
  return convert(
    [
      [0.2104542553, 0.793617785, -0.0040720468],
      [1.9779984951, -2.428592205, 0.4505937099],
      [0.0259040371, 0.7827717662, -0.808675766],
    ],
    mapRGB(lms, Math.cbrt),
  );
}

export function oklabToLinear(l: number, a: number, b: number): RGB {
  const ll = l + 0.3963377774 * a + 0.2158037573 * b;
  const mm = l - 0.1055613458 * a - 0.0638541728 * b;
  const ss = l - 0.0894841775 * a - 1.291485548 * b;
  const v: RGB = [ll * ll * ll, mm * mm * mm, ss * ss * ss];
  return convert(
    [
      [4.0767416621, -3.3077115913, 0.2309699292],
      [-1.2684380046, 2.6097574011, -0.3413193965],
      [-0.0041960863, -0.7034186147, 1.707614701],
    ],
    v,
  );
}

const number = (token: CSSValue, percentMax = 1): number => {
  if (token.type === TokenType.NUMBER_TOKEN) return token.number;
  if (token.type === TokenType.PERCENTAGE_TOKEN) return (token.number * percentMax) / 100;
  if (token.type === TokenType.IDENT_TOKEN && token.value.toLowerCase() === "none") return 0;
  throw new Error("Invalid color component");
};

const hueRadians = (context: Context, token: CSSValue): number => {
  if (token.type === TokenType.NUMBER_TOKEN) return deg(token.number);
  if (token.type === TokenType.IDENT_TOKEN && token.value.toLowerCase() === "none") return 0;
  return angle.parse(context, token);
};

export const isColorSeparator = (token: CSSValue): boolean =>
  token.type === TokenType.WHITESPACE_TOKEN ||
  token.type === TokenType.COMMA_TOKEN ||
  (token.type === TokenType.DELIM_TOKEN && token.value === "/");

function parseComponents(
  args: CSSValue[],
  count: number,
): { components: CSSValue[]; alpha: number } {
  const tokens = args.filter((t) => t.type !== TokenType.WHITESPACE_TOKEN);
  if (tokens.length === count) return { components: tokens, alpha: 1 };
  const slash = tokens[count];
  if (tokens.length !== count + 2 || slash?.type !== TokenType.DELIM_TOKEN || slash.value !== "/") {
    throw new Error("Invalid modern color components");
  }
  return { components: tokens.slice(0, count), alpha: clamp(number(tokens[count + 1])) };
}

function colorSpaceToLinear(space: string, rgb: RGB): RGB {
  switch (space) {
    case "srgb-linear":
      return rgb;
    case "display-p3":
      return xyzToLinear(convert(P3_TO_XYZ, mapRGB(rgb, decodeSRGB)));
    case "display-p3-linear":
      return xyzToLinear(convert(P3_TO_XYZ, rgb));
    case "a98-rgb":
      return xyzToLinear(
        convert(
          A98_TO_XYZ,
          mapRGB(rgb, (v) => signed(v, (a) => Math.pow(a, 563 / 256))),
        ),
      );
    case "prophoto-rgb":
      return xyzToLinear(
        convert(
          PROPHOTO_TO_XYZ_D50,
          mapRGB(rgb, (v) => signed(v, (a) => (a <= 16 / 512 ? a / 16 : Math.pow(a, 1.8)))),
        ),
        true,
      );
    case "rec2020":
      return xyzToLinear(
        convert(
          REC2020_TO_XYZ,
          mapRGB(rgb, (v) => signed(v, (a) => Math.pow(a, 2.4))),
        ),
      );
    case "xyz":
    case "xyz-d65":
      return xyzToLinear(rgb);
    case "xyz-d50":
      return xyzToLinear(rgb, true);
    default:
      throw new Error("Unsupported color space: " + space);
  }
}

export function parseModernColor(context: Context, name: string, args: CSSValue[]): SRGBColor {
  const { components, alpha } = parseComponents(args, name === "color" ? 4 : 3);
  let linear: RGB;
  if (name === "color") {
    const [space, r, g, b] = components;
    if (space.type !== TokenType.IDENT_TOKEN) throw new Error("Missing color space");
    const rgb: RGB = [number(r), number(g), number(b)];
    if (space.value.toLowerCase() === "srgb") return { rgb, alpha };
    linear = colorSpaceToLinear(space.value.toLowerCase(), rgb);
  } else {
    const [lightness, second, third] = components;
    const ok = name === "oklab" || name === "oklch";
    const l = clamp(number(lightness, ok ? 1 : 100), ok ? 1 : 100);
    let a: number;
    let b: number;
    if (name === "lch" || name === "oklch") {
      const c = Math.max(0, number(second, ok ? 0.4 : 150));
      const hue = hueRadians(context, third);
      a = c * Math.cos(hue);
      b = c * Math.sin(hue);
    } else {
      a = number(second, ok ? 0.4 : 125);
      b = number(third, ok ? 0.4 : 125);
    }
    linear = ok ? oklabToLinear(l, a, b) : labToLinear(l, a, b);
  }
  return { rgb: mapRGB(linear, encodeSRGB), alpha };
}

// Keep out-of-gamut coordinates and fractional alpha until all mixes are complete.
export function toRGBA({ rgb, alpha }: SRGBColor): [number, number, number, number] {
  const [r, g, b] = mapRGB(rgb, (value) => Math.round(clamp(value) * 255));
  return [r, g, b, alpha];
}
