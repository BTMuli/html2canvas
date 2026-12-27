import { IPropertyListDescriptor, PropertyDescriptorParsingType } from "../IPropertyDescriptor";
import { CSSValue, isNumberToken, nonWhiteSpace } from "../syntax/parser";
import { Context } from "../../core/context";

/** CSS Transforms Level 2 independent scale property in two dimensions. */
export type ScaleValue = [number, number] | null;

export const scale: IPropertyListDescriptor<ScaleValue> = {
  name: "scale",
  initialValue: "none",
  prefix: false,
  type: PropertyDescriptorParsingType.LIST,
  parse: (_context: Context, tokens: CSSValue[]): ScaleValue => {
    const values = tokens.filter(nonWhiteSpace);
    if (!values.length || values.length > 2) return null;
    const [x, y = x] = values;
    return isNumberToken(x) && isNumberToken(y) ? [x.number, y.number] : null;
  },
};
