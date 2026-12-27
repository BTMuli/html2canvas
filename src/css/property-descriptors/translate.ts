import { IPropertyListDescriptor, PropertyDescriptorParsingType } from "../IPropertyDescriptor";
import { CSSValue, nonWhiteSpace } from "../syntax/parser";
import { Coordinate, parseCoordinate } from "../types/coordinate";
import { Context } from "../../core/context";

/** CSS Transforms Level 2 independent translate property in two dimensions. */
export type TranslateValue = [Coordinate, Coordinate] | null;

export const translate: IPropertyListDescriptor<TranslateValue> = {
  name: "translate",
  initialValue: "none",
  prefix: false,
  type: PropertyDescriptorParsingType.LIST,
  parse: (_context: Context, tokens: CSSValue[]): TranslateValue => {
    const values = tokens.filter(nonWhiteSpace);
    if (values.length === 0 || values.length > 2) return null;
    const x = parseCoordinate(values[0]);
    const y = values[1] ? parseCoordinate(values[1]) : { fraction: 0, px: 0 };
    return x && y ? [x, y] : null;
  },
};
