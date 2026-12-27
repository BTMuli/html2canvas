import { IPropertyListDescriptor, PropertyDescriptorParsingType } from "../IPropertyDescriptor";
import { CSSValue, isIdentToken } from "../syntax/parser";
import { Context } from "../../core/context";
export const enum BACKGROUND_CLIP {
  BORDER_BOX = 0,
  PADDING_BOX = 1,
  CONTENT_BOX = 2,
  TEXT = 3,
}

export type BackgroundClip = BACKGROUND_CLIP[];

export const backgroundClip: IPropertyListDescriptor<BackgroundClip> = {
  name: "background-clip",
  initialValue: "border-box",
  prefix: false,
  type: PropertyDescriptorParsingType.LIST,
  parse: (_context: Context, tokens: CSSValue[]): BackgroundClip => {
    return tokens.filter(isIdentToken).map((token) => {
      switch (token.value) {
        case "text":
          return BACKGROUND_CLIP.TEXT;
        case "padding-box":
          return BACKGROUND_CLIP.PADDING_BOX;
        case "content-box":
          return BACKGROUND_CLIP.CONTENT_BOX;
      }
      return BACKGROUND_CLIP.BORDER_BOX;
    });
  },
};
