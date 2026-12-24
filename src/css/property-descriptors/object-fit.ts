import { Context } from "../../core/context";
import {
  IPropertyIdentValueDescriptor,
  PropertyDescriptorParsingType,
} from "../IPropertyDescriptor";

export const enum OBJECT_FIT {
  FILL = "fill",
  CONTAIN = "contain",
  COVER = "cover",
  NONE = "none",
  SCALE_DOWN = "scale-down",
}

export const objectFit: IPropertyIdentValueDescriptor<OBJECT_FIT> = {
  name: "object-fit",
  initialValue: "fill",
  prefix: false,
  type: PropertyDescriptorParsingType.IDENT_VALUE,
  parse: (_context: Context, value: string) => {
    switch (value) {
      case OBJECT_FIT.CONTAIN:
        return OBJECT_FIT.CONTAIN;
      case OBJECT_FIT.COVER:
        return OBJECT_FIT.COVER;
      case OBJECT_FIT.NONE:
        return OBJECT_FIT.NONE;
      case OBJECT_FIT.SCALE_DOWN:
        return OBJECT_FIT.SCALE_DOWN;
      default:
        return OBJECT_FIT.FILL;
    }
  },
};
