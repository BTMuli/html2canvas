import { CSSPropertyDescriptor, PropertyDescriptorParsingType } from "./IPropertyDescriptor";
import { parseBorderImage } from "./property-descriptors/border-image";
import { blendOperation } from "./property-descriptors/blend-mode";
import { backgroundClip } from "./property-descriptors/background-clip";
import { backgroundColor } from "./property-descriptors/background-color";
import { backgroundImage } from "./property-descriptors/background-image";
import { backgroundOrigin } from "./property-descriptors/background-origin";
import { backgroundPosition } from "./property-descriptors/background-position";
import { backgroundRepeat } from "./property-descriptors/background-repeat";
import { backgroundSize } from "./property-descriptors/background-size";
import {
  borderBottomColor,
  borderLeftColor,
  borderRightColor,
  borderTopColor,
} from "./property-descriptors/border-color";
import {
  borderBottomLeftRadius,
  borderBottomRightRadius,
  borderTopLeftRadius,
  borderTopRightRadius,
} from "./property-descriptors/border-radius";
import {
  borderBottomStyle,
  borderLeftStyle,
  borderRightStyle,
  borderTopStyle,
} from "./property-descriptors/border-style";
import {
  borderBottomWidth,
  borderLeftWidth,
  borderRightWidth,
  borderTopWidth,
} from "./property-descriptors/border-width";
import { parseClipPath, ClipPath, supportsPathClip } from "./property-descriptors/clip-path";
import {
  parseMaskImage,
  parseMaskPosition,
  parseMaskSize,
  parseMaskRepeat,
} from "./property-descriptors/mask-image";
import { color } from "./property-descriptors/color";
import { direction } from "./property-descriptors/direction";
import { display, DISPLAY } from "./property-descriptors/display";
import { float, FLOAT } from "./property-descriptors/float";
import { letterSpacing } from "./property-descriptors/letter-spacing";
import { lineBreak } from "./property-descriptors/line-break";
import { lineHeight } from "./property-descriptors/line-height";
import { listStyleImage } from "./property-descriptors/list-style-image";
import { listStylePosition } from "./property-descriptors/list-style-position";
import { listStyleType } from "./property-descriptors/list-style-type";
import { marginBottom, marginLeft, marginRight, marginTop } from "./property-descriptors/margin";
import { overflow, OVERFLOW } from "./property-descriptors/overflow";
import { overflowWrap } from "./property-descriptors/overflow-wrap";
import {
  paddingBottom,
  paddingLeft,
  paddingRight,
  paddingTop,
} from "./property-descriptors/padding";
import { textAlign } from "./property-descriptors/text-align";
import { position, POSITION } from "./property-descriptors/position";
import { textShadow } from "./property-descriptors/text-shadow";
import { textTransform } from "./property-descriptors/text-transform";
import { translate } from "./property-descriptors/translate";
import { scale } from "./property-descriptors/scale";
import { imageRendering } from "./property-descriptors/image-rendering";
import { Matrix, multiplyMatrices, parseRotate, transform } from "./property-descriptors/transform";
import { transformOrigin } from "./property-descriptors/transform-origin";
import { visibility, VISIBILITY } from "./property-descriptors/visibility";
import { wordBreak } from "./property-descriptors/word-break";
import { zIndex } from "./property-descriptors/z-index";
import { CSSValue, isIdentToken, Parser } from "./syntax/parser";
import { Tokenizer } from "./syntax/tokenizer";
import { Color, color as colorType, isTransparent } from "./types/color";
import { angle } from "./types/angle";
import { image } from "./types/image";
import { time } from "./types/time";
import { opacity } from "./property-descriptors/opacity";
import { objectFit } from "./property-descriptors/object-fit";
import { textDecorationColor } from "./property-descriptors/text-decoration-color";
import { textDecorationLine } from "./property-descriptors/text-decoration-line";
import {
  textDecorationStyle,
  textDecorationThickness,
  textUnderlineOffset,
  textUnderlinePosition,
} from "./property-descriptors/text-decoration";
import { isLengthPercentage, LengthPercentage, ZERO_LENGTH } from "./types/length-percentage";
import { fontFamily } from "./property-descriptors/font-family";
import { fontSize } from "./property-descriptors/font-size";
import { isLength } from "./types/length";
import { fontWeight } from "./property-descriptors/font-weight";
import { fontVariant } from "./property-descriptors/font-variant";
import { fontStyle } from "./property-descriptors/font-style";
import { contains } from "../core/bitwise";
import { content } from "./property-descriptors/content";
import { counterIncrement } from "./property-descriptors/counter-increment";
import { counterReset } from "./property-descriptors/counter-reset";
import { duration } from "./property-descriptors/duration";
import { quotes } from "./property-descriptors/quotes";
import { boxShadow } from "./property-descriptors/box-shadow";
import { paintOrder } from "./property-descriptors/paint-order";
import { webkitTextStrokeColor } from "./property-descriptors/webkit-text-stroke-color";
import { webkitTextStrokeWidth } from "./property-descriptors/webkit-text-stroke-width";
import { Context } from "../core/context";
import { Filter, parseFilters } from "./property-descriptors/filter";

export class CSSParsedDeclaration {
  accentColor: Color | null;
  animationDuration: ReturnType<typeof duration.parse>;
  backdropFilters: Filter[];
  filters: Filter[];
  borderImage: ReturnType<typeof parseBorderImage>;
  backgroundBlendMode: GlobalCompositeOperation[];
  mixBlendMode: GlobalCompositeOperation;
  textFillColor: Color;
  backgroundClip: ReturnType<typeof backgroundClip.parse>;
  backgroundColor: Color;
  backgroundImage: ReturnType<typeof backgroundImage.parse>;
  backgroundOrigin: ReturnType<typeof backgroundOrigin.parse>;
  backgroundPosition: ReturnType<typeof backgroundPosition.parse>;
  backgroundRepeat: ReturnType<typeof backgroundRepeat.parse>;
  backgroundSize: ReturnType<typeof backgroundSize.parse>;
  borderCollapse: string;
  borderTopColor: Color;
  borderRightColor: Color;
  borderBottomColor: Color;
  borderLeftColor: Color;
  borderTopLeftRadius: ReturnType<typeof borderTopLeftRadius.parse>;
  borderTopRightRadius: ReturnType<typeof borderTopRightRadius.parse>;
  borderBottomRightRadius: ReturnType<typeof borderBottomRightRadius.parse>;
  borderBottomLeftRadius: ReturnType<typeof borderBottomLeftRadius.parse>;
  borderTopStyle: ReturnType<typeof borderTopStyle.parse>;
  borderRightStyle: ReturnType<typeof borderRightStyle.parse>;
  borderBottomStyle: ReturnType<typeof borderBottomStyle.parse>;
  borderLeftStyle: ReturnType<typeof borderLeftStyle.parse>;
  borderTopWidth: ReturnType<typeof borderTopWidth.parse>;
  borderRightWidth: ReturnType<typeof borderRightWidth.parse>;
  borderBottomWidth: ReturnType<typeof borderBottomWidth.parse>;
  borderLeftWidth: ReturnType<typeof borderLeftWidth.parse>;
  boxShadow: ReturnType<typeof boxShadow.parse>;
  clipPath: ClipPath | null;
  color: Color;
  direction: ReturnType<typeof direction.parse>;
  display: ReturnType<typeof display.parse>;
  order: number;
  float: ReturnType<typeof float.parse>;
  fontFamily: ReturnType<typeof fontFamily.parse>;
  fontSize: LengthPercentage;
  fontStyle: ReturnType<typeof fontStyle.parse>;
  fontVariant: ReturnType<typeof fontVariant.parse>;
  fontVariantNumeric: string;
  fontWeight: ReturnType<typeof fontWeight.parse>;
  isolation: string;
  letterSpacing: ReturnType<typeof letterSpacing.parse>;
  lineBreak: ReturnType<typeof lineBreak.parse>;
  lineClamp: number;
  lineHeight: CSSValue;
  listStyleImage: ReturnType<typeof listStyleImage.parse>;
  listStylePosition: ReturnType<typeof listStylePosition.parse>;
  listStyleType: ReturnType<typeof listStyleType.parse>;
  marginTop: CSSValue;
  marginRight: CSSValue;
  marginBottom: CSSValue;
  marginLeft: CSSValue;
  maskImage: ReturnType<typeof parseMaskImage>;
  maskPosition: ReturnType<typeof parseMaskPosition>;
  maskRepeat: ReturnType<typeof parseMaskRepeat>;
  maskSize: ReturnType<typeof parseMaskSize>;
  objectFit: ReturnType<typeof objectFit.parse>;
  objectPosition: string;
  opacity: ReturnType<typeof opacity.parse>;
  outlineColor: Color;
  outlineOffset: number;
  outlineStyle: string;
  outlineWidth: number;
  overflowX: OVERFLOW;
  overflowY: OVERFLOW;
  overflowWrap: ReturnType<typeof overflowWrap.parse>;
  paddingTop: LengthPercentage;
  paddingRight: LengthPercentage;
  paddingBottom: LengthPercentage;
  paddingLeft: LengthPercentage;
  paintOrder: ReturnType<typeof paintOrder.parse>;
  position: ReturnType<typeof position.parse>;
  textAlign: ReturnType<typeof textAlign.parse>;
  textDecorationColor: Color;
  textDecorationLine: ReturnType<typeof textDecorationLine.parse>;
  textDecorationStyle: ReturnType<typeof textDecorationStyle.parse>;
  textDecorationThickness: ReturnType<typeof textDecorationThickness.parse>;
  textUnderlineOffset: ReturnType<typeof textUnderlineOffset.parse>;
  textUnderlinePosition: ReturnType<typeof textUnderlinePosition.parse>;
  textOverflow: string;
  textShadow: ReturnType<typeof textShadow.parse>;
  textTransform: ReturnType<typeof textTransform.parse>;
  imageRendering: ReturnType<typeof imageRendering.parse>;
  translate: ReturnType<typeof translate.parse>;
  scale: ReturnType<typeof scale.parse>;
  transform: ReturnType<typeof transform.parse>;
  transformOrigin: ReturnType<typeof transformOrigin.parse>;
  visibility: ReturnType<typeof visibility.parse>;
  webkitTextStrokeColor: Color;
  webkitTextStrokeWidth: ReturnType<typeof webkitTextStrokeWidth.parse>;
  wordBreak: ReturnType<typeof wordBreak.parse>;
  zIndex: ReturnType<typeof zIndex.parse>;

  constructor(context: Context, declaration: CSSStyleDeclaration) {
    this.accentColor =
      declaration.accentColor && declaration.accentColor !== "auto"
        ? parse(context, color, declaration.accentColor)
        : null;
    this.animationDuration = parse(context, duration, declaration.animationDuration);
    this.backgroundClip = parse(
      context,
      backgroundClip,
      declaration.backgroundClip ||
        declaration.getPropertyValue("-webkit-background-clip") ||
        "border-box",
    );
    this.backgroundBlendMode = (declaration.backgroundBlendMode || "normal")
      .split(/,\s*/)
      .map(blendOperation);
    this.mixBlendMode = blendOperation(declaration.mixBlendMode);
    this.backgroundColor = parse(context, backgroundColor, declaration.backgroundColor);
    this.backgroundImage = parse(context, backgroundImage, declaration.backgroundImage);
    this.backgroundOrigin = parse(context, backgroundOrigin, declaration.backgroundOrigin);
    this.backgroundPosition = parse(context, backgroundPosition, declaration.backgroundPosition);
    this.backgroundRepeat = parse(context, backgroundRepeat, declaration.backgroundRepeat);
    this.backgroundSize = parse(context, backgroundSize, declaration.backgroundSize);
    this.borderImage = parseBorderImage(context, declaration);
    this.borderCollapse = declaration.borderCollapse || "separate";
    this.borderTopColor = parse(context, borderTopColor, declaration.borderTopColor);
    this.borderRightColor = parse(context, borderRightColor, declaration.borderRightColor);
    this.borderBottomColor = parse(context, borderBottomColor, declaration.borderBottomColor);
    this.borderLeftColor = parse(context, borderLeftColor, declaration.borderLeftColor);
    this.borderTopLeftRadius = parse(context, borderTopLeftRadius, declaration.borderTopLeftRadius);
    this.borderTopRightRadius = parse(
      context,
      borderTopRightRadius,
      declaration.borderTopRightRadius,
    );
    this.borderBottomRightRadius = parse(
      context,
      borderBottomRightRadius,
      declaration.borderBottomRightRadius,
    );
    this.borderBottomLeftRadius = parse(
      context,
      borderBottomLeftRadius,
      declaration.borderBottomLeftRadius,
    );
    this.borderTopStyle = parse(context, borderTopStyle, declaration.borderTopStyle);
    this.borderRightStyle = parse(context, borderRightStyle, declaration.borderRightStyle);
    this.borderBottomStyle = parse(context, borderBottomStyle, declaration.borderBottomStyle);
    this.borderLeftStyle = parse(context, borderLeftStyle, declaration.borderLeftStyle);
    this.borderTopWidth = parse(context, borderTopWidth, declaration.borderTopWidth);
    this.borderRightWidth = parse(context, borderRightWidth, declaration.borderRightWidth);
    this.borderBottomWidth = parse(context, borderBottomWidth, declaration.borderBottomWidth);
    this.borderLeftWidth = parse(context, borderLeftWidth, declaration.borderLeftWidth);
    this.boxShadow = parse(context, boxShadow, declaration.boxShadow);
    const clipPath = parseClipPath(
      declaration.clipPath || declaration.getPropertyValue("-webkit-clip-path"),
    );
    this.clipPath =
      clipPath && "type" in clipPath && clipPath.type === "path" && !supportsPathClip()
        ? null
        : clipPath;
    this.color = parse(context, color, declaration.color);
    const fill = declaration.getPropertyValue("-webkit-text-fill-color");
    this.textFillColor = fill && fill !== "currentcolor" ? parse(context, color, fill) : this.color;
    this.filters = parseFilters(context, declaration.filter, this.color);
    this.backdropFilters = parseFilters(
      context,
      declaration.getPropertyValue("backdrop-filter") ||
        declaration.getPropertyValue("-webkit-backdrop-filter"),
      this.color,
    );
    this.direction = parse(context, direction, declaration.direction);
    this.display = parse(context, display, declaration.display);
    this.order = Number(declaration.order) || 0;
    this.float = parse(context, float, declaration.cssFloat);
    this.fontFamily = parse(context, fontFamily, declaration.fontFamily);
    this.fontSize = parse(context, fontSize, declaration.fontSize);
    this.fontStyle = parse(context, fontStyle, declaration.fontStyle);
    this.fontVariant = parse(context, fontVariant, declaration.fontVariant);
    this.fontVariantNumeric = declaration.fontVariantNumeric || "normal";
    this.fontWeight = parse(context, fontWeight, declaration.fontWeight);
    this.isolation = declaration.isolation || "auto";
    this.letterSpacing = parse(context, letterSpacing, declaration.letterSpacing);
    this.lineBreak = parse(context, lineBreak, declaration.lineBreak);
    this.lineClamp =
      declaration.webkitBoxOrient === "vertical"
        ? parseInt(declaration.webkitLineClamp, 10) || 0
        : 0;
    this.lineHeight = parse(context, lineHeight, declaration.lineHeight);
    this.listStyleImage = parse(context, listStyleImage, declaration.listStyleImage);
    this.listStylePosition = parse(context, listStylePosition, declaration.listStylePosition);
    this.listStyleType = parse(context, listStyleType, declaration.listStyleType);
    this.marginTop = parse(context, marginTop, declaration.marginTop);
    this.marginRight = parse(context, marginRight, declaration.marginRight);
    this.marginBottom = parse(context, marginBottom, declaration.marginBottom);
    this.marginLeft = parse(context, marginLeft, declaration.marginLeft);
    this.maskImage = parseMaskImage(
      context,
      declaration.maskImage || declaration.getPropertyValue("-webkit-mask-image"),
    );
    this.maskPosition = this.maskImage.length
      ? parseMaskPosition(
          declaration.maskPosition || declaration.getPropertyValue("-webkit-mask-position"),
        )
      : [];
    this.maskRepeat = this.maskImage.length
      ? parseMaskRepeat(
          context,
          declaration.maskRepeat || declaration.getPropertyValue("-webkit-mask-repeat"),
        )
      : [];
    this.maskSize = this.maskImage.length
      ? parseMaskSize(
          context,
          declaration.maskSize || declaration.getPropertyValue("-webkit-mask-size"),
        )
      : [];
    this.objectFit = parse(context, objectFit, declaration.objectFit || "fill");
    this.objectPosition = declaration.objectPosition || "50% 50%";
    this.opacity = parse(context, opacity, declaration.opacity);
    this.outlineStyle = declaration.outlineStyle || "none";
    this.outlineWidth = parseFloat(declaration.outlineWidth) || 0;
    this.outlineOffset = parseFloat(declaration.outlineOffset) || 0;
    this.outlineColor =
      this.outlineWidth && declaration.outlineColor
        ? parse(context, color, declaration.outlineColor)
        : this.color;
    const overflowTuple = parse(context, overflow, declaration.overflow);
    this.overflowX = overflowTuple[0];
    this.overflowY = overflowTuple[overflowTuple.length > 1 ? 1 : 0];
    this.overflowWrap = parse(context, overflowWrap, declaration.overflowWrap);
    this.paddingTop = parse(context, paddingTop, declaration.paddingTop);
    this.paddingRight = parse(context, paddingRight, declaration.paddingRight);
    this.paddingBottom = parse(context, paddingBottom, declaration.paddingBottom);
    this.paddingLeft = parse(context, paddingLeft, declaration.paddingLeft);
    this.paintOrder = parse(context, paintOrder, declaration.paintOrder);
    this.position = parse(context, position, declaration.position);
    this.textAlign = parse(context, textAlign, declaration.textAlign);
    this.textDecorationColor = parse(
      context,
      textDecorationColor,
      declaration.textDecorationColor ?? declaration.color,
    );
    this.textDecorationLine = parse(
      context,
      textDecorationLine,
      declaration.textDecorationLine ?? declaration.textDecoration,
    );
    this.textDecorationStyle = parse(context, textDecorationStyle, declaration.textDecorationStyle);
    this.textDecorationThickness = parse(
      context,
      textDecorationThickness,
      declaration.textDecorationThickness,
    );
    this.textUnderlineOffset = parse(context, textUnderlineOffset, declaration.textUnderlineOffset);
    this.textUnderlinePosition = parse(
      context,
      textUnderlinePosition,
      declaration.textUnderlinePosition,
    );
    this.textOverflow = declaration.textOverflow || "clip";
    this.textShadow = parse(context, textShadow, declaration.textShadow);
    this.textTransform = parse(context, textTransform, declaration.textTransform);
    this.transform = parse(context, transform, declaration.transform);
    this.imageRendering = parse(context, imageRendering, declaration.imageRendering);
    this.translate = parse(context, translate, declaration.translate);
    this.scale = parse(context, scale, declaration.scale);
    // Translation needs the untransformed border box and is applied at paint time.
    if (this.scale) {
      const scaling: Matrix = [this.scale[0], 0, 0, this.scale[1], 0, 0];
      this.transform = this.transform ? multiplyMatrices(scaling, this.transform) : scaling;
    }
    const rotation = parseRotate(context, declaration.rotate);
    if (rotation)
      this.transform = this.transform ? multiplyMatrices(rotation, this.transform) : rotation;
    this.transformOrigin = parse(context, transformOrigin, declaration.transformOrigin);
    this.visibility = parse(context, visibility, declaration.visibility);
    this.webkitTextStrokeColor = parse(
      context,
      webkitTextStrokeColor,
      declaration.webkitTextStrokeColor,
    );
    this.webkitTextStrokeWidth = parse(
      context,
      webkitTextStrokeWidth,
      declaration.webkitTextStrokeWidth,
    );
    this.wordBreak = parse(context, wordBreak, declaration.wordBreak);
    this.zIndex = parse(context, zIndex, declaration.zIndex);
  }

  isSubtreeVisible(): boolean {
    return this.display > 0 && this.opacity > 0;
  }

  isVisible(): boolean {
    return this.isSubtreeVisible() && this.visibility === VISIBILITY.VISIBLE;
  }

  isTransparent(): boolean {
    return isTransparent(this.backgroundColor);
  }

  hasFilters(): boolean {
    return this.filters.length > 0 || this.backdropFilters.length > 0;
  }

  createsStackingContext(): boolean {
    return (
      this.opacity < 1 ||
      this.isTransformed() ||
      this.clipPath !== null ||
      this.maskImage.length > 0 ||
      this.isolation === "isolate" ||
      this.mixBlendMode !== "source-over" ||
      this.hasFilters()
    );
  }

  isTransformed(): boolean {
    return this.transform !== null || this.translate !== null;
  }

  isPositioned(): boolean {
    return this.position !== POSITION.STATIC;
  }

  isPositionedWithZIndex(): boolean {
    return this.isPositioned() && !this.zIndex.auto;
  }

  isFloating(): boolean {
    return this.float !== FLOAT.NONE;
  }

  isInlineLevel(): boolean {
    return (
      contains(this.display, DISPLAY.INLINE) ||
      contains(this.display, DISPLAY.INLINE_BLOCK) ||
      contains(this.display, DISPLAY.INLINE_FLEX) ||
      contains(this.display, DISPLAY.INLINE_GRID) ||
      contains(this.display, DISPLAY.INLINE_LIST_ITEM) ||
      contains(this.display, DISPLAY.INLINE_TABLE)
    );
  }
}

export class CSSParsedPseudoDeclaration {
  content: ReturnType<typeof content.parse>;
  quotes: ReturnType<typeof quotes.parse>;

  constructor(context: Context, declaration: CSSStyleDeclaration) {
    this.content = parse(context, content, declaration.content);
    this.quotes = parse(context, quotes, declaration.quotes);
  }
}

export class CSSParsedCounterDeclaration {
  counterIncrement: ReturnType<typeof counterIncrement.parse>;
  counterReset: ReturnType<typeof counterReset.parse>;

  constructor(context: Context, declaration: CSSStyleDeclaration) {
    this.counterIncrement = parse(context, counterIncrement, declaration.counterIncrement);
    this.counterReset = parse(context, counterReset, declaration.counterReset);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const parse = (context: Context, descriptor: CSSPropertyDescriptor<any>, style?: string | null) => {
  const tokenizer = new Tokenizer();
  const value =
    style !== null && typeof style !== "undefined" ? style.toString() : descriptor.initialValue;
  tokenizer.write(value);
  const parser = new Parser(tokenizer.read());
  switch (descriptor.type) {
    case PropertyDescriptorParsingType.IDENT_VALUE:
      const token = parser.parseComponentValue();
      return descriptor.parse(context, isIdentToken(token) ? token.value : descriptor.initialValue);
    case PropertyDescriptorParsingType.VALUE:
      return descriptor.parse(context, parser.parseComponentValue());
    case PropertyDescriptorParsingType.LIST:
      return descriptor.parse(context, parser.parseComponentValues());
    case PropertyDescriptorParsingType.TOKEN_VALUE:
      return parser.parseComponentValue();
    case PropertyDescriptorParsingType.TYPE_VALUE:
      switch (descriptor.format) {
        case "angle":
          return angle.parse(context, parser.parseComponentValue());
        case "color":
          return colorType.parse(context, parser.parseComponentValue());
        case "image":
          return image.parse(context, parser.parseComponentValue());
        case "length":
          const length = parser.parseComponentValue();
          return isLength(length) ? length : ZERO_LENGTH;
        case "length-percentage":
          const value = parser.parseComponentValue();
          return isLengthPercentage(value) ? value : ZERO_LENGTH;
        case "time":
          return time.parse(context, parser.parseComponentValue());
      }
      break;
  }
};
