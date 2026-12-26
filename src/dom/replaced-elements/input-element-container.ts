import { ElementContainer } from "../element-container";
import { BORDER_STYLE } from "../../css/property-descriptors/border-style";
import { BACKGROUND_CLIP } from "../../css/property-descriptors/background-clip";
import { BACKGROUND_ORIGIN } from "../../css/property-descriptors/background-origin";
import { TokenType } from "../../css/syntax/tokenizer";
import { LengthPercentageTuple } from "../../css/types/length-percentage";
import { Bounds } from "../../css/layout/bounds";
import { Context } from "../../core/context";
import { Color } from "../../css/types/color";

const CHECKBOX_BORDER_RADIUS: LengthPercentageTuple = [
  {
    type: TokenType.DIMENSION_TOKEN,
    flags: 0,
    unit: "px",
    number: 3,
  },
];

const RADIO_BORDER_RADIUS: LengthPercentageTuple = [
  {
    type: TokenType.PERCENTAGE_TOKEN,
    flags: 0,
    number: 50,
  },
];

const reformatInputBounds = (bounds: Bounds): Bounds => {
  if (bounds.width > bounds.height) {
    return new Bounds(
      bounds.left + (bounds.width - bounds.height) / 2,
      bounds.top,
      bounds.height,
      bounds.height,
    );
  } else if (bounds.width < bounds.height) {
    return new Bounds(
      bounds.left,
      bounds.top + (bounds.height - bounds.width) / 2,
      bounds.width,
      bounds.width,
    );
  }
  return bounds;
};

const getInputValue = (node: HTMLInputElement): string => {
  const value =
    node.type === PASSWORD ? new Array(node.value.length + 1).join("\u2022") : node.value;

  return value.length === 0 ? node.placeholder || "" : value;
};

export const CHECKBOX = "checkbox";
export const RADIO = "radio";
export const PASSWORD = "password";
export const INPUT_COLOR = 0x2a2a2aff;

// Select the higher-contrast tick for light and dark accent backgrounds.
const checkmarkColor = (accent: Color): Color => {
  const channel = (shift: number): number => {
    const value = ((accent >>> shift) & 255) / 255;
    return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  };
  const luminance = 0.2126 * channel(24) + 0.7152 * channel(16) + 0.0722 * channel(8);
  return luminance > 0.179 ? 0x000000ff : 0xffffffff;
};

export class InputElementContainer extends ElementContainer {
  readonly type: string;
  readonly checked: boolean;
  readonly markColor: Color;
  readonly value: string;

  constructor(context: Context, input: HTMLInputElement) {
    super(context, input);
    this.type = input.type.toLowerCase();
    this.checked = input.checked;
    this.value = getInputValue(input);
    const accent = this.checked && !input.disabled ? this.styles.accentColor : null;
    this.markColor =
      accent === null ? INPUT_COLOR : this.type === RADIO ? accent : checkmarkColor(accent);

    if (this.type === CHECKBOX || this.type === RADIO) {
      this.styles.backgroundColor =
        accent === null ? 0xdededeff : this.type === CHECKBOX ? accent : 0xffffffff;
      this.styles.borderTopColor =
        this.styles.borderRightColor =
        this.styles.borderBottomColor =
        this.styles.borderLeftColor =
          accent ?? 0xa5a5a5ff;
      this.styles.borderTopWidth =
        this.styles.borderRightWidth =
        this.styles.borderBottomWidth =
        this.styles.borderLeftWidth =
          1;
      this.styles.borderTopStyle =
        this.styles.borderRightStyle =
        this.styles.borderBottomStyle =
        this.styles.borderLeftStyle =
          BORDER_STYLE.SOLID;
      this.styles.backgroundClip = [BACKGROUND_CLIP.BORDER_BOX];
      this.styles.backgroundOrigin = [BACKGROUND_ORIGIN.BORDER_BOX];
      this.bounds = reformatInputBounds(this.bounds);
    }

    switch (this.type) {
      case CHECKBOX:
        this.styles.borderTopRightRadius =
          this.styles.borderTopLeftRadius =
          this.styles.borderBottomRightRadius =
          this.styles.borderBottomLeftRadius =
            CHECKBOX_BORDER_RADIUS;
        break;
      case RADIO:
        this.styles.borderTopRightRadius =
          this.styles.borderTopLeftRadius =
          this.styles.borderBottomRightRadius =
          this.styles.borderBottomLeftRadius =
            RADIO_BORDER_RADIUS;
        break;
    }
  }
}
