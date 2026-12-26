import { IPropertyValueDescriptor, PropertyDescriptorParsingType } from "../IPropertyDescriptor";
import { CSSValue, nonWhiteSpace, Parser } from "../syntax/parser";
import { NumberValueToken, TokenType } from "../syntax/tokenizer";
import { Context } from "../../core/context";
import { angle, isAngle } from "../types/angle";
export type Matrix = [number, number, number, number, number, number];
export type Transform = Matrix | null;

export const multiplyMatrices = (left: Matrix, right: Matrix): Matrix => [
  left[0] * right[0] + left[2] * right[1],
  left[1] * right[0] + left[3] * right[1],
  left[0] * right[2] + left[2] * right[3],
  left[1] * right[2] + left[3] * right[3],
  left[0] * right[4] + left[2] * right[5] + left[4],
  left[1] * right[4] + left[3] * right[5] + left[5],
];

/** The individual rotation precedes the transform list in CSS matrix order. */
export const parseRotate = (context: Context, value: string | undefined): Transform => {
  if (!value || value === "none") return null;
  const tokens = Parser.parseValues(value).filter(nonWhiteSpace);
  if (tokens.length === 2 && tokens[0].type === TokenType.IDENT_TOKEN && tokens[0].value === "z") {
    tokens.shift();
  }
  if (tokens.length !== 1 || !isAngle(tokens[0])) return null;
  const radians = angle.parse(context, tokens[0]);
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return [cosine, sine, -sine, cosine, 0, 0];
};

export const transform: IPropertyValueDescriptor<Transform> = {
  name: "transform",
  initialValue: "none",
  prefix: true,
  type: PropertyDescriptorParsingType.VALUE,
  parse: (_context: Context, token: CSSValue) => {
    if (token.type === TokenType.IDENT_TOKEN && token.value === "none") {
      return null;
    }

    if (token.type === TokenType.FUNCTION) {
      const transformFunction = SUPPORTED_TRANSFORM_FUNCTIONS[token.name];
      if (typeof transformFunction === "undefined") {
        throw new Error(`Attempting to parse an unsupported transform function "${token.name}"`);
      }
      return transformFunction(token.values);
    }

    return null;
  },
};

const matrix = (args: CSSValue[]): Transform => {
  const values = args
    .filter((arg): arg is NumberValueToken => arg.type === TokenType.NUMBER_TOKEN)
    .map((arg) => arg.number);

  return values.length === 6 ? (values as Matrix) : null;
};

// doesn't support 3D transforms at the moment
const matrix3d = (args: CSSValue[]): Transform => {
  const values = args
    .filter((arg): arg is NumberValueToken => arg.type === TokenType.NUMBER_TOKEN)
    .map((arg) => arg.number);

  const [a1, b1, {}, {}, a2, b2, {}, {}, {}, {}, {}, {}, a4, b4, {}, {}] = values;

  return values.length === 16 ? [a1, b1, a2, b2, a4, b4] : null;
};

const SUPPORTED_TRANSFORM_FUNCTIONS: {
  [key: string]: (args: CSSValue[]) => Transform;
} = {
  matrix: matrix,
  matrix3d: matrix3d,
};
