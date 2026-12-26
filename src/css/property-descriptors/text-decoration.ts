import {
  IPropertyIdentValueDescriptor,
  IPropertyListDescriptor,
  IPropertyValueDescriptor,
  PropertyDescriptorParsingType,
} from "../IPropertyDescriptor";
import { isIdentToken } from "../syntax/parser";
import { isLengthPercentage, LengthPercentage } from "../types/length-percentage";

export type TextDecorationStyle = "solid" | "double" | "dotted" | "dashed" | "wavy";
export type TextDecorationLength = LengthPercentage | null;

export const textDecorationStyle: IPropertyIdentValueDescriptor<TextDecorationStyle> = {
  name: "text-decoration-style",
  initialValue: "solid",
  prefix: false,
  type: PropertyDescriptorParsingType.IDENT_VALUE,
  parse: (_context, value) => {
    switch (value) {
      case "double":
      case "dotted":
      case "dashed":
      case "wavy":
        return value;
      default:
        return "solid";
    }
  },
};

// Canvas does not expose the font's underline metrics. Use auto for from-font.
export const textDecorationThickness: IPropertyValueDescriptor<TextDecorationLength> = {
  name: "text-decoration-thickness",
  initialValue: "auto",
  prefix: false,
  type: PropertyDescriptorParsingType.VALUE,
  parse: (_context, token) => (isLengthPercentage(token) && token.number >= 0 ? token : null),
};

export const textUnderlineOffset: IPropertyValueDescriptor<TextDecorationLength> = {
  name: "text-underline-offset",
  initialValue: "auto",
  prefix: false,
  type: PropertyDescriptorParsingType.VALUE,
  parse: (_context, token) => (isLengthPercentage(token) ? token : null),
};

export const textUnderlinePosition: IPropertyListDescriptor<boolean> = {
  name: "text-underline-position",
  initialValue: "auto",
  prefix: false,
  type: PropertyDescriptorParsingType.LIST,
  parse: (_context, tokens) =>
    tokens.some((token) => isIdentToken(token) && token.value === "under"),
};
