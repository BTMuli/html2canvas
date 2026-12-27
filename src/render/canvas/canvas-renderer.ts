import { ElementPaint, parseStackingContexts, StackingContext } from "../stacking-context";
import { asString, Color, isTransparent } from "../../css/types/color";
import { ElementContainer, FLAGS } from "../../dom/element-container";
import { BORDER_STYLE } from "../../css/property-descriptors/border-style";
import { OVERFLOW } from "../../css/property-descriptors/overflow";
import { CSSParsedDeclaration } from "../../css";
import { TextContainer } from "../../dom/text-container";
import { Path, transformPath } from "../path";
import { BACKGROUND_CLIP } from "../../css/property-descriptors/background-clip";
import {
  BoundCurves,
  calculateBorderBoxPath,
  calculateContentBoxPath,
  calculatePaddingBoxPath,
} from "../bound-curves";
import { BezierCurve, isBezierCurve } from "../bezier-curve";
import { Vector } from "../vector";
import { CSSImageType, CSSURLImage, isGradient } from "../../css/types/image";
import {
  parsePathForBorder,
  parsePathForBorderDoubleInner,
  parsePathForBorderDoubleOuter,
  parsePathForBorderStroke,
} from "../border";
import {
  calculateBackgroundRendering,
  getBackgroundValueForIndex,
  isRenderableSize,
  backgroundRasterSize,
} from "../background";
import { isDimensionToken } from "../../css/syntax/parser";
import { segmentGraphemes, TextBounds } from "../../css/layout/text";
import { ImageElementContainer } from "../../dom/replaced-elements/image-element-container";
import { contentBox } from "../box-sizing";
import { calculateObjectFitBounds } from "../object-fit";
import { CanvasElementContainer } from "../../dom/replaced-elements/canvas-element-container";
import { SVGElementContainer } from "../../dom/replaced-elements/svg-element-container";
import { ReplacedElementContainer } from "../../dom/replaced-elements";
import {
  EffectTarget,
  IElementEffect,
  isClipEffect,
  isOpacityEffect,
  isTransformEffect,
} from "../effects";
import { contains } from "../../core/bitwise";
import { paintGradient } from "./gradient-rasterizer";
import { drawBorderImage } from "./border-image";
import { getAbsoluteValue } from "../../css/types/length-percentage";
import { TEXT_DECORATION_LINE } from "../../css/property-descriptors/text-decoration-line";
import { FontMetrics } from "../font-metrics";
import { DISPLAY } from "../../css/property-descriptors/display";
import { Bounds } from "../../css/layout/bounds";
import { LIST_STYLE_TYPE } from "../../css/property-descriptors/list-style-type";
import { computeLineHeight } from "../../css/property-descriptors/line-height";
import {
  CHECKBOX,
  InputElementContainer,
  RADIO,
} from "../../dom/replaced-elements/input-element-container";
import { TEXT_ALIGN } from "../../css/property-descriptors/text-align";
import { TextareaElementContainer } from "../../dom/elements/textarea-element-container";
import { SelectElementContainer } from "../../dom/elements/select-element-container";
import { IFrameElementContainer } from "../../dom/replaced-elements/iframe-element-container";
import { TextShadow } from "../../css/property-descriptors/text-shadow";
import { PAINT_ORDER_LAYER } from "../../css/property-descriptors/paint-order";
import { Renderer } from "../renderer";
import { Context } from "../../core/context";
import { DIRECTION } from "../../css/property-descriptors/direction";
import { filterCanvas, filterPadding, scaleFilters } from "../filter";
import { applyMaskLayers } from "./gradient-mask";
import { drawOutline } from "./outline";
import { setCanvasFont } from "./font";
import { drawCollapsedBorders } from "../collapsed-borders";
import { decorationLength } from "../text-decoration";
import { TextDecorationStyle } from "../../css/property-descriptors/text-decoration";
import { throwIfAborted, waitWithAbort } from "../../core/abort";
import { IMAGE_RENDERING } from "../../css/property-descriptors/image-rendering";

export type RenderConfigurations = RenderOptions & {
  backgroundColor: Color | null;
};

export interface RenderOptions {
  scale: number;
  canvas?: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
  imageSmoothing?: boolean;
  imageSmoothingQuality?: "low" | "medium" | "high";
}

const MASK_OFFSET = 10000;

/** Apply an element's CSS image-rendering and restore the context afterwards. */
export const configureImageSmoothing = (
  ctx: CanvasRenderingContext2D,
  rendering: IMAGE_RENDERING = IMAGE_RENDERING.AUTO,
  options: Pick<RenderConfigurations, "imageSmoothing" | "imageSmoothingQuality"> = {},
): (() => void) => {
  const previousEnabled = ctx.imageSmoothingEnabled;
  const previousQuality = ctx.imageSmoothingQuality;

  if (rendering === IMAGE_RENDERING.PIXELATED || rendering === IMAGE_RENDERING.CRISP_EDGES) {
    ctx.imageSmoothingEnabled = false;
  } else if (rendering === IMAGE_RENDERING.SMOOTH) {
    ctx.imageSmoothingEnabled = true;
  } else if (options.imageSmoothing !== undefined) {
    ctx.imageSmoothingEnabled = options.imageSmoothing;
  }
  if (previousQuality !== undefined && options.imageSmoothingQuality !== undefined) {
    ctx.imageSmoothingQuality = options.imageSmoothingQuality;
  }

  return () => {
    ctx.imageSmoothingEnabled = previousEnabled;
    if (previousQuality !== undefined) ctx.imageSmoothingQuality = previousQuality;
  };
};

export class CanvasRenderer extends Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  private readonly _activeEffects: IElementEffect[] = [];
  private readonly fontMetrics: FontMetrics;
  private isolationRoot: ElementPaint | null = null;
  private backdropSource: { canvas: HTMLCanvasElement; offset: number } | null = null;

  constructor(context: Context, options: RenderConfigurations) {
    super(context, options);
    this.canvas = options.canvas ? options.canvas : document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d") as CanvasRenderingContext2D;
    if (!options.canvas) {
      this.canvas.width = Math.floor(options.width * options.scale);
      this.canvas.height = Math.floor(options.height * options.scale);
      this.canvas.style.width = `${options.width}px`;
      this.canvas.style.height = `${options.height}px`;
    }
    this.fontMetrics = new FontMetrics(document);
    this.ctx.scale(this.options.scale, this.options.scale);
    this.ctx.translate(-options.x, -options.y);
    this.ctx.textBaseline = "bottom";
    this._activeEffects = [];
    this.context.logger.debug(
      `Canvas renderer initialized (${options.width}x${options.height}) with scale ${options.scale}`,
    );
  }

  applyEffects(effects: IElementEffect[]): void {
    while (this._activeEffects.length) {
      this.popEffect();
    }

    effects.forEach((effect) => this.applyEffect(effect));
  }

  applyEffect(effect: IElementEffect): void {
    this.ctx.save();
    if (isOpacityEffect(effect)) {
      this.ctx.globalAlpha = effect.opacity;
    }

    if (isTransformEffect(effect)) {
      this.ctx.translate(effect.offsetX, effect.offsetY);
      this.ctx.transform(
        effect.matrix[0],
        effect.matrix[1],
        effect.matrix[2],
        effect.matrix[3],
        effect.matrix[4],
        effect.matrix[5],
      );
      this.ctx.translate(-effect.offsetX, -effect.offsetY);
    }

    if (isClipEffect(effect)) {
      if (effect.nativePath && effect.nativePathOffset) {
        const matrix = this.ctx.getTransform();
        this.ctx.translate(...effect.nativePathOffset);
        this.ctx.clip(effect.nativePath, effect.fillRule);
        this.ctx.setTransform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
      } else {
        this.path(effect.path);
        this.ctx.clip(effect.fillRule);
      }
    }

    this._activeEffects.push(effect);
  }

  popEffect(): void {
    this._activeEffects.pop();
    this.ctx.restore();
  }

  private lastYield = Date.now();

  // Promise continuations alone can starve an abort dispatched by a timer or UI event.
  private async checkpoint(): Promise<void> {
    const { signal } = this.context;
    throwIfAborted(signal);
    if (Date.now() - this.lastYield >= 16) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      this.lastYield = Date.now();
      throwIfAborted(signal);
    }
  }

  async renderStack(stack: StackingContext): Promise<void> {
    if (this.context.signal) await this.checkpoint();
    const styles = stack.element.container.styles;
    if (styles.isSubtreeVisible()) {
      if (
        (styles.filters.length ||
          styles.maskImage.length ||
          styles.mixBlendMode !== "source-over" ||
          styles.isolation === "isolate" ||
          styles.opacity < 1) &&
        this.canvas.width &&
        this.canvas.height
      ) {
        await this.renderCompositedStack(stack);
      } else {
        await this.renderStackContent(stack);
      }
    }
  }

  private async renderCompositedStack(stack: StackingContext): Promise<void> {
    const { container } = stack.element;
    const { maskImage } = container.styles;
    if (maskImage.length && !isRenderableSize(container.bounds.width, container.bounds.height))
      return;
    this.applyEffects(
      stack.element.getEffects(EffectTarget.BACKGROUND_BORDERS, this.isolationRoot, true),
    );
    const matrix = typeof this.ctx.getTransform === "function" ? this.ctx.getTransform() : null;
    const filters = scaleFilters(container.styles.filters, matrix, this.options.scale);
    const padding = Math.min(
      filterPadding(filters),
      Math.max(this.canvas.width, this.canvas.height),
    );
    let left = -padding,
      top = -padding;
    let right = this.canvas.width + padding,
      bottom = this.canvas.height + padding;
    // A border-box mask limits the output even when descendants overflow.
    // Keep filter padding available for pixels that can bleed back into the box.
    if (
      matrix &&
      !container.styles.backdropFilters.length &&
      (maskImage.length ||
        (!container.styles.boxShadow.length &&
          !container.styles.outlineWidth &&
          (container instanceof ImageElementContainer ||
            container instanceof CanvasElementContainer ||
            container instanceof SVGElementContainer)))
    ) {
      const box = this.bitmapBounds(
        container.bounds,
        matrix,
        this.canvas.width,
        this.canvas.height,
        0,
        padding,
      );
      if (box.right <= box.left || box.bottom <= box.top) return;
      left = box.left - padding;
      top = box.top - padding;
      right = box.right + padding;
      bottom = box.bottom + padding;
    }
    const layer = document.createElement("canvas");
    layer.width = right - left;
    layer.height = bottom - top;
    const renderer = new CanvasRenderer(this.context, {
      ...this.options,
      x: this.options.x + left / this.options.scale,
      y: this.options.y + top / this.options.scale,
      canvas: layer,
    });
    renderer.isolationRoot = stack.element;
    renderer.backdropSource = { canvas: this.canvas, offset: padding };
    await renderer.renderStackContent(stack);
    renderer.applyEffects([]);

    const filtered = filterCanvas(layer, filters);
    if (maskImage.length && matrix) {
      await applyMaskLayers(
        filtered,
        container.styles,
        container.bounds,
        matrix,
        left,
        top,
        this.options.scale,
        async (url) => {
          try {
            return await this.loadImage(url);
          } catch {
            throwIfAborted(this.context.signal);
            this.context.logger.error("Error loading mask image");
            return undefined;
          }
        },
      );
    }
    this.ctx.save();
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.globalCompositeOperation = container.styles.mixBlendMode;
    this.ctx.drawImage(filtered, left, top);
    this.ctx.restore();
  }

  private bitmapBounds(
    bounds: Bounds,
    matrix: DOMMatrix | null,
    width: number,
    height: number,
    offset: number,
    margin = 0,
  ) {
    let left = 0,
      top = 0,
      right = width,
      bottom = height;
    if (matrix) {
      const xs = [bounds.left, bounds.left + bounds.width];
      const ys = [bounds.top, bounds.top + bounds.height];
      const corners = xs.reduce<{ x: number; y: number }[]>(
        (points, x) =>
          points.concat(
            ys.map((y) => ({
              x: matrix.a * x + matrix.c * y + matrix.e - offset,
              y: matrix.b * x + matrix.d * y + matrix.f - offset,
            })),
          ),
        [],
      );
      left = Math.max(-margin, Math.floor(Math.min(...corners.map((p) => p.x))));
      top = Math.max(-margin, Math.floor(Math.min(...corners.map((p) => p.y))));
      right = Math.min(width + margin, Math.ceil(Math.max(...corners.map((p) => p.x))));
      bottom = Math.min(height + margin, Math.ceil(Math.max(...corners.map((p) => p.y))));
    }
    return { left, top, right, bottom };
  }

  private renderBackdropFilters(paint: ElementPaint): void {
    if (!this.canvas.width || !this.canvas.height) return;
    const backdrop = paint === this.isolationRoot ? this.backdropSource : null;
    const source = backdrop ? backdrop.canvas : this.canvas;
    const offset = backdrop ? backdrop.offset : 0;
    const matrix = typeof this.ctx.getTransform === "function" ? this.ctx.getTransform() : null;
    const { left, top, right, bottom } = this.bitmapBounds(
      paint.container.bounds,
      matrix,
      source.width,
      source.height,
      offset,
    );
    const width = right - left;
    const height = bottom - top;
    if (width <= 0 || height <= 0) return;
    const crop = document.createElement("canvas");
    crop.width = width;
    crop.height = height;
    const cropContext = crop.getContext("2d");
    if (!cropContext) return;
    cropContext.drawImage(source, left, top, width, height, 0, 0, width, height);
    const filters = scaleFilters(
      paint.container.styles.backdropFilters,
      matrix,
      this.options.scale,
    );
    const filtered = filterCanvas(crop, filters, true);
    if (filtered === crop) return;
    this.ctx.save();
    this.path(calculateBorderBoxPath(paint.curves));
    this.ctx.clip();
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Replace the backdrop instead of drawing its alpha over itself.
    if (this.ctx.globalAlpha === 1) this.ctx.globalCompositeOperation = "copy";
    this.ctx.drawImage(filtered, left + offset, top + offset);
    this.ctx.restore();
  }

  async renderNode(paint: ElementPaint): Promise<void> {
    if (this.context.signal) await this.checkpoint();
    if (contains(paint.container.flags, FLAGS.DEBUG_RENDER)) {
      debugger;
    }

    if (paint.container.styles.isVisible()) {
      await this.renderNodeBackgroundAndBorders(paint);
      await this.renderNodeContent(paint);
    }
  }

  renderTextWithLetterSpacing(text: TextBounds, letterSpacing: number, baseline: number): void {
    if (letterSpacing === 0) {
      this.ctx.fillText(text.text, text.bounds.left, text.bounds.top + baseline);
    } else {
      const letters = segmentGraphemes(text.text);
      letters.reduce((left, letter) => {
        this.ctx.fillText(letter, left, text.bounds.top + baseline);

        return left + this.ctx.measureText(letter).width;
      }, text.bounds.left);
    }
  }

  private createFontStyle(styles: CSSParsedDeclaration): string[] {
    const fontVariant = styles.fontVariant
      .filter((variant) => variant === "normal" || variant === "small-caps")
      .join("");
    const fontFamily = fixIOSSystemFonts(styles.fontFamily).join(", ");
    const fontSize = isDimensionToken(styles.fontSize)
      ? `${styles.fontSize.number}${styles.fontSize.unit}`
      : `${styles.fontSize.number}px`;

    return [
      [styles.fontStyle, fontVariant, styles.fontWeight, fontSize, fontFamily].join(" "),
      fontFamily,
      fontSize,
    ];
  }

  async renderTextNode(
    text: TextContainer,
    styles: CSSParsedDeclaration,
    mask = false,
  ): Promise<void> {
    const [font] = this.createFontStyle(styles);

    this.ctx.save();
    setCanvasFont(this.ctx, font, styles.fontVariantNumeric);

    this.ctx.direction = styles.direction === DIRECTION.RTL ? "rtl" : "ltr";
    this.ctx.textAlign = "left";
    this.ctx.textBaseline = "alphabetic";
    const { baseline, middle } = this.fontMetrics.getMetrics(font);
    const paintOrder = mask ? [PAINT_ORDER_LAYER.FILL] : styles.paintOrder;

    text.textBounds.forEach((text) => {
      paintOrder.forEach((paintOrderLayer) => {
        switch (paintOrderLayer) {
          case PAINT_ORDER_LAYER.FILL:
            const fill = styles.textFillColor;
            const textShadows: TextShadow = mask ? [] : styles.textShadow;

            if (textShadows.length && text.text.trim().length) {
              textShadows
                .slice(0)
                .reverse()
                .forEach((textShadow) => {
                  this.ctx.save();
                  // Draw the opaque shadow source outside the bitmap. Transparent text
                  // still casts a shadow over a glyph-clipped background.
                  const distance =
                    (this.canvas.width + Math.abs(text.bounds.left) * this.options.scale + 2) * 2;
                  const matrix = this.ctx.getTransform?.();
                  this.ctx.fillStyle = "#000";
                  this.ctx.translate(-distance, 0);
                  this.ctx.shadowColor = asString(textShadow.color);
                  this.ctx.shadowOffsetX =
                    textShadow.offsetX.number * this.options.scale +
                    distance * (matrix?.a ?? this.options.scale);
                  this.ctx.shadowOffsetY =
                    textShadow.offsetY.number * this.options.scale + distance * (matrix?.b ?? 0);
                  this.ctx.shadowBlur = textShadow.blur.number * this.options.scale;

                  this.renderTextWithLetterSpacing(text, styles.letterSpacing, baseline);
                  this.ctx.restore();
                });
            }
            this.ctx.fillStyle = mask ? "#000" : asString(fill);
            this.renderTextWithLetterSpacing(text, styles.letterSpacing, baseline);

            break;
          case PAINT_ORDER_LAYER.STROKE:
            if (styles.webkitTextStrokeWidth && text.text.trim().length) {
              this.ctx.strokeStyle = asString(styles.webkitTextStrokeColor);
              this.ctx.lineWidth = styles.webkitTextStrokeWidth;
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              this.ctx.lineJoin = !!(window as any).chrome ? "miter" : "round";
              this.ctx.strokeText(text.text, text.bounds.left, text.bounds.top + baseline);
            }
            this.ctx.strokeStyle = "";
            this.ctx.lineWidth = 0;
            this.ctx.lineJoin = "miter";
            break;
        }
      });
    });
    if (!mask) this.renderTextDecorations(text, styles, baseline, middle);
    this.ctx.restore();
  }

  private renderTextDecorations(
    text: TextContainer,
    styles: CSSParsedDeclaration,
    baseline: number,
    middle: number,
  ): void {
    if (!styles.textDecorationLine.length) return;
    const fontSize = styles.fontSize.number;
    // Auto follows the font size rather than drawing a fixed one-pixel line.
    const requestedThickness = decorationLength(
      styles.textDecorationThickness,
      fontSize,
      Math.max(1, fontSize / 10),
    );
    const thickness = Math.max(
      1,
      styles.textDecorationThickness === null
        ? Math.floor(requestedThickness)
        : Math.round(requestedThickness),
    );
    const offset = Math.round(
      decorationLength(styles.textUnderlineOffset, fontSize, Math.ceil(requestedThickness / 2)),
    );
    const metrics = this.ctx.measureText("Hg");
    const descent = Number.isFinite(metrics.fontBoundingBoxDescent)
      ? metrics.fontBoundingBoxDescent
      : Math.max(0, fontSize / 5);

    // Join adjacent word/space fragments so dashes and waves do not restart per word.
    const fragments: Bounds[] = [];
    text.textBounds.forEach(({ bounds }) => {
      if (bounds.width <= 0 || bounds.height <= 0) return;
      const previous = fragments[fragments.length - 1];
      if (
        previous &&
        Math.abs(previous.top - bounds.top) < 0.5 &&
        Math.abs(previous.height - bounds.height) < 0.5 &&
        Math.abs(previous.left + previous.width - bounds.left) < 0.5
      ) {
        fragments[fragments.length - 1] = new Bounds(
          previous.left,
          previous.top,
          bounds.left + bounds.width - previous.left,
          previous.height,
        );
      } else {
        fragments.push(bounds);
      }
    });

    this.ctx.save();
    this.ctx.fillStyle = this.ctx.strokeStyle = asString(styles.textDecorationColor);
    fragments.forEach((bounds) => {
      styles.textDecorationLine.forEach((line) => {
        let top: number;
        switch (line) {
          case TEXT_DECORATION_LINE.UNDERLINE:
            // FontMetrics includes a one-pixel baseline marker. Under-positioned
            // lines instead start below the font's descent box.
            top = bounds.top + baseline + (styles.textUnderlinePosition ? descent : -1) + offset;
            break;
          case TEXT_DECORATION_LINE.OVERLINE:
            top = bounds.top - thickness;
            break;
          case TEXT_DECORATION_LINE.LINE_THROUGH:
            top = bounds.top + middle;
            break;
          default:
            return;
        }
        this.renderDecorationLine(bounds, top, thickness, styles.textDecorationStyle);
      });
    });
    this.ctx.restore();
  }

  private renderDecorationLine(
    bounds: Bounds,
    top: number,
    thickness: number,
    style: TextDecorationStyle,
  ): void {
    const { left, width } = bounds;
    if (style === "solid" || style === "double") {
      this.ctx.fillRect(left, top, width, thickness);
      if (style === "double") {
        this.ctx.fillRect(left, top + thickness + Math.max(1, thickness / 3), width, thickness);
      }
      return;
    }
    this.ctx.save();
    this.ctx.lineWidth = thickness;
    this.ctx.beginPath();
    const center = top + (style === "wavy" ? thickness * 1.5 : thickness / 2);
    if (style === "wavy") {
      const amplitude = (thickness * 4) / 3;
      const halfWave = Math.max(2, thickness * 2);
      this.ctx.rect(left, top, width, thickness * 3);
      this.ctx.clip();
      this.ctx.beginPath();
      this.ctx.moveTo(left, center);
      for (let x = left, sign = -1; x < left + width; x += halfWave, sign *= -1) {
        this.ctx.bezierCurveTo(
          x + halfWave / 3,
          center + sign * amplitude,
          x + (halfWave * 2) / 3,
          center + sign * amplitude,
          x + halfWave,
          center,
        );
      }
    } else {
      const roundDots = style === "dotted" && thickness > 3;
      this.ctx.setLineDash(
        style === "dotted"
          ? roundDots
            ? [0, thickness * 2]
            : [thickness, thickness]
          : [thickness * 3, thickness * 2],
      );
      this.ctx.lineCap = roundDots ? "round" : "butt";
      this.ctx.moveTo(left + (roundDots ? thickness / 2 : 0), center);
      this.ctx.lineTo(left + width - (roundDots ? thickness / 2 : 0), center);
    }
    this.ctx.stroke();
    this.ctx.restore();
  }

  renderReplacedElement(
    container: ReplacedElementContainer,
    curves: BoundCurves,
    image: HTMLImageElement | HTMLCanvasElement,
  ): void {
    if (image && container.intrinsicWidth > 0 && container.intrinsicHeight > 0) {
      const box = contentBox(container);
      const dest = calculateObjectFitBounds(
        container.styles.objectFit,
        container.styles.objectPosition,
        container.intrinsicWidth,
        container.intrinsicHeight,
        box.width,
        box.height,
      );
      if (!dest) return;
      const path = calculatePaddingBoxPath(curves);
      this.path(path);
      this.ctx.save();
      const restoreSmoothing = configureImageSmoothing(
        this.ctx,
        container.styles.imageRendering,
        this.options,
      );
      try {
        this.ctx.clip();
        this.ctx.beginPath();
        this.ctx.rect(box.left, box.top, box.width, box.height);
        this.ctx.clip();
        this.ctx.drawImage(
          image,
          0,
          0,
          container.intrinsicWidth,
          container.intrinsicHeight,
          box.left + dest.left,
          box.top + dest.top,
          dest.width,
          dest.height,
        );
      } finally {
        restoreSmoothing();
        this.ctx.restore();
      }
    }
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    // A supplied cache may outlive this screenshot and cannot be cancelled here.
    return waitWithAbort(Promise.resolve(this.context.cache.match(url)), this.context.signal);
  }

  async renderNodeContent(paint: ElementPaint): Promise<void> {
    this.applyEffects(paint.getEffects(EffectTarget.CONTENT, this.isolationRoot));
    const container = paint.container;
    const curves = paint.curves;
    const styles = container.styles;
    for (const child of container.textNodes) {
      await this.renderTextNode(child, styles);
    }

    if (container instanceof ImageElementContainer) {
      try {
        const image = await this.loadImage(container.src);
        this.renderReplacedElement(container, curves, image);
      } catch (e) {
        throwIfAborted(this.context.signal);
        this.context.logger.error(`Error loading image ${container.src}`);
      }
    }

    if (container instanceof CanvasElementContainer) {
      this.renderReplacedElement(container, curves, container.canvas);
    }

    if (container instanceof SVGElementContainer) {
      try {
        const image = await this.loadImage(container.svg);
        this.renderReplacedElement(container, curves, image);
      } catch (e) {
        throwIfAborted(this.context.signal);
        this.context.logger.error(`Error loading svg ${container.svg.substring(0, 255)}`);
      }
    }

    if (container instanceof IFrameElementContainer && container.tree) {
      const iframeRenderer = new CanvasRenderer(this.context, {
        scale: this.options.scale,
        backgroundColor: container.backgroundColor,
        imageSmoothing: this.options.imageSmoothing,
        imageSmoothingQuality: this.options.imageSmoothingQuality,
        x: 0,
        y: 0,
        width: container.width,
        height: container.height,
      });

      const canvas = await iframeRenderer.render(container.tree);
      if (container.width && container.height) {
        this.ctx.save();
        const restoreSmoothing = configureImageSmoothing(
          this.ctx,
          container.styles.imageRendering,
          this.options,
        );
        try {
          this.ctx.drawImage(
            canvas,
            0,
            0,
            canvas.width,
            canvas.height,
            container.bounds.left,
            container.bounds.top,
            container.bounds.width,
            container.bounds.height,
          );
        } finally {
          restoreSmoothing();
          this.ctx.restore();
        }
      }
    }

    if (container instanceof InputElementContainer) {
      const size = Math.min(container.bounds.width, container.bounds.height);

      if (container.type === CHECKBOX) {
        if (container.checked) {
          this.ctx.save();
          this.path([
            new Vector(container.bounds.left + size * 0.39363, container.bounds.top + size * 0.79),
            new Vector(container.bounds.left + size * 0.16, container.bounds.top + size * 0.5549),
            new Vector(
              container.bounds.left + size * 0.27347,
              container.bounds.top + size * 0.44071,
            ),
            new Vector(
              container.bounds.left + size * 0.39694,
              container.bounds.top + size * 0.5649,
            ),
            new Vector(container.bounds.left + size * 0.72983, container.bounds.top + size * 0.23),
            new Vector(container.bounds.left + size * 0.84, container.bounds.top + size * 0.34085),
            new Vector(container.bounds.left + size * 0.39363, container.bounds.top + size * 0.79),
          ]);

          this.ctx.fillStyle = asString(container.markColor);
          this.ctx.fill();
          this.ctx.restore();
        }
      } else if (container.type === RADIO) {
        if (container.checked) {
          this.ctx.save();
          this.ctx.beginPath();
          this.ctx.arc(
            container.bounds.left + size / 2,
            container.bounds.top + size / 2,
            size / 4,
            0,
            Math.PI * 2,
            true,
          );
          this.ctx.fillStyle = asString(container.markColor);
          this.ctx.fill();
          this.ctx.restore();
        }
      }
    }

    if (isTextInputElement(container) && container.value.length) {
      const [font] = this.createFontStyle(styles);
      const { baseline } = this.fontMetrics.getMetrics(font);

      this.ctx.save();
      setCanvasFont(this.ctx, font, styles.fontVariantNumeric);
      this.ctx.fillStyle = asString(styles.color);

      this.ctx.textBaseline = "alphabetic";
      this.ctx.textAlign = canvasTextAlign(container.styles.textAlign);

      const bounds = contentBox(container);

      let x = 0;

      switch (container.styles.textAlign) {
        case TEXT_ALIGN.CENTER:
          x += bounds.width / 2;
          break;
        case TEXT_ALIGN.RIGHT:
          x += bounds.width;
          break;
      }

      const textBounds = bounds.add(x, 0, 0, -bounds.height / 2 + 1);

      this.path([
        new Vector(bounds.left, bounds.top),
        new Vector(bounds.left + bounds.width, bounds.top),
        new Vector(bounds.left + bounds.width, bounds.top + bounds.height),
        new Vector(bounds.left, bounds.top + bounds.height),
      ]);

      this.ctx.clip();
      this.renderTextWithLetterSpacing(
        new TextBounds(container.value, textBounds),
        styles.letterSpacing,
        baseline,
      );
      this.ctx.restore();
    }

    if (contains(container.styles.display, DISPLAY.LIST_ITEM)) {
      if (container.styles.listStyleImage !== null) {
        const img = container.styles.listStyleImage;
        if (img.type === CSSImageType.URL) {
          let image;
          const url = (img as CSSURLImage).url;
          try {
            image = await this.loadImage(url);
            this.ctx.save();
            const restoreSmoothing = configureImageSmoothing(
              this.ctx,
              container.styles.imageRendering,
              this.options,
            );
            try {
              this.ctx.drawImage(
                image,
                container.bounds.left - (image.width + 10),
                container.bounds.top,
              );
            } finally {
              restoreSmoothing();
              this.ctx.restore();
            }
          } catch (e) {
            throwIfAborted(this.context.signal);
            this.context.logger.error(`Error loading list-style-image ${url}`);
          }
        }
      } else if (paint.listValue && container.styles.listStyleType !== LIST_STYLE_TYPE.NONE) {
        const [font] = this.createFontStyle(styles);

        this.ctx.save();
        setCanvasFont(this.ctx, font, styles.fontVariantNumeric);
        this.ctx.fillStyle = asString(styles.color);

        this.ctx.textBaseline = "middle";
        this.ctx.textAlign = "right";
        const bounds = new Bounds(
          container.bounds.left,
          container.bounds.top +
            getAbsoluteValue(container.styles.paddingTop, container.bounds.width),
          container.bounds.width,
          computeLineHeight(styles.lineHeight, styles.fontSize.number) / 2 + 1,
        );

        this.renderTextWithLetterSpacing(
          new TextBounds(paint.listValue, bounds),
          styles.letterSpacing,
          computeLineHeight(styles.lineHeight, styles.fontSize.number) / 2 + 2,
        );
        this.ctx.restore();
      }
    }
  }

  async renderStackContent(stack: StackingContext): Promise<void> {
    if (contains(stack.element.container.flags, FLAGS.DEBUG_RENDER)) {
      debugger;
    }
    // https://www.w3.org/TR/css-position-3/#painting-order
    // 1. the background and borders of the element forming the stacking context.
    if (stack.element.container.styles.isVisible()) {
      await this.renderNodeBackgroundAndBorders(stack.element);
    }
    // 2. the child stacking contexts with negative stack levels (most negative first).
    for (const child of stack.negativeZIndex) {
      await this.renderStack(child);
    }
    // 3. For all its in-flow, non-positioned, block-level descendants in tree order:
    if (stack.element.container.styles.isVisible()) {
      await this.renderNodeContent(stack.element);
    }

    for (const child of stack.nonInlineLevel) {
      await this.renderNode(child);
    }
    // Shared edges straddle adjoining cells. Both backgrounds must be down
    // before we draw a single border in the table's coordinate system.
    this.renderTableBorders(stack.element);
    for (const child of stack.nonInlineLevel) this.renderTableBorders(child);
    // 4. All non-positioned floating descendants, in tree order. For each one of these,
    // treat the element as if it created a new stacking context, but any positioned descendants and descendants
    // which actually create a new stacking context should be considered part of the parent stacking context,
    // not this new one.
    for (const child of stack.nonPositionedFloats) {
      await this.renderStack(child);
    }
    // 5. the in-flow, inline-level, non-positioned descendants, including inline tables and inline blocks.
    for (const child of stack.nonPositionedInlineLevel) {
      await this.renderStack(child);
    }
    for (const child of stack.inlineLevel) {
      await this.renderNode(child);
    }
    // 6. All positioned, opacity or transform descendants, in tree order that fall into the following categories:
    //  All positioned descendants with 'z-index: auto' or 'z-index: 0', in tree order.
    //  For those with 'z-index: auto', treat the element as if it created a new stacking context,
    //  but any positioned descendants and descendants which actually create a new stacking context should be
    //  considered part of the parent stacking context, not this new one. For those with 'z-index: 0',
    //  treat the stacking context generated atomically.
    //
    //  All opacity descendants with opacity less than 1
    //
    //  All transform descendants with transform other than none
    for (const child of stack.zeroOrAutoZIndexOrTransformedOrOpacity) {
      await this.renderStack(child);
    }
    // 7. Stacking contexts formed by positioned descendants with z-indices greater than or equal to 1 in z-index
    // order (smallest first) then tree order.
    for (const child of stack.positiveZIndex) {
      await this.renderStack(child);
    }

    // Paint outlines over descendant backgrounds, retaining ancestor clips
    // and the element's clip-path but not its own overflow clip.
    for (const child of stack.nonInlineLevel) this.renderOutline(child);
    for (const child of stack.inlineLevel) this.renderOutline(child);
    this.renderOutline(stack.element);
  }

  private renderOutline(paint: ElementPaint): void {
    const { styles } = paint.container;
    if (
      styles.outlineWidth > 0 &&
      styles.outlineStyle !== "none" &&
      styles.outlineStyle !== "hidden" &&
      !isTransparent(styles.outlineColor) &&
      styles.isVisible()
    ) {
      this.applyEffects(
        paint.getEffects(EffectTarget.BACKGROUND_BORDERS, this.isolationRoot, true),
      );
      drawOutline(this.ctx, paint.container);
    }
  }

  private renderTableBorders(paint: ElementPaint): void {
    if (
      paint.collapsedBorders?.segments.length &&
      contains(paint.container.styles.display, DISPLAY.TABLE | DISPLAY.INLINE_TABLE)
    ) {
      this.applyEffects(paint.getEffects(EffectTarget.BACKGROUND_BORDERS, this.isolationRoot));
      drawCollapsedBorders(this.ctx, paint.collapsedBorders);
    }
  }

  mask(paths: Path[], padding = 0): void {
    this.ctx.beginPath();
    // The enclosing rectangle is in bitmap coordinates, while paths are in
    // document coordinates. Do not apply the screenshot crop or CSS transform
    // to the rectangle.
    this.ctx.save();
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.rect(
      -padding,
      -padding,
      this.canvas.width + padding * 2,
      this.canvas.height + padding * 2,
    );
    this.ctx.restore();
    // Reverse each Bézier corner as well as the point order. Reversing only
    // the array connects the wrong endpoints and creates diagonal cutouts.
    this.formatPath(
      paths
        .slice(0)
        .reverse()
        .map((point) => (isBezierCurve(point) ? point.reverse() : point)),
    );
    this.ctx.closePath();
  }

  path(paths: Path[]): void {
    this.ctx.beginPath();
    this.formatPath(paths);
    this.ctx.closePath();
  }

  formatPath(paths: Path[]): void {
    paths.forEach((point, index) => {
      const start: Vector = isBezierCurve(point) ? point.start : point;
      if (index === 0) {
        this.ctx.moveTo(start.x, start.y);
      } else {
        this.ctx.lineTo(start.x, start.y);
      }

      if (isBezierCurve(point)) {
        this.ctx.bezierCurveTo(
          point.startControl.x,
          point.startControl.y,
          point.endControl.x,
          point.endControl.y,
          point.end.x,
          point.end.y,
        );
      }
    });
  }

  renderRepeat(
    path: Path[],
    pattern: CanvasPattern | CanvasGradient,
    offsetX: number,
    offsetY: number,
  ): void {
    this.path(path);
    this.ctx.fillStyle = pattern;
    this.ctx.translate(offsetX, offsetY);
    this.ctx.fill();
    this.ctx.translate(-offsetX, -offsetY);
  }

  resizeImage(
    image: HTMLImageElement,
    width: number,
    height: number,
    rendering: IMAGE_RENDERING = IMAGE_RENDERING.AUTO,
  ): HTMLCanvasElement | HTMLImageElement {
    const sourceWidth = image.naturalWidth || image.width;
    const sourceHeight = image.naturalHeight || image.height;
    if (sourceWidth === width && sourceHeight === height) {
      return image;
    }

    const ownerDocument = this.canvas.ownerDocument ?? document;
    const canvas = ownerDocument.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(width));
    canvas.height = Math.max(1, Math.ceil(height));
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    const restoreSmoothing = configureImageSmoothing(ctx, rendering, this.options);
    try {
      ctx.drawImage(image, 0, 0, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
    } finally {
      restoreSmoothing();
    }
    return canvas;
  }

  private createScaledPattern(
    source: HTMLImageElement | HTMLCanvasElement,
    sourceWidth: number,
    sourceHeight: number,
    width: number,
    height: number,
  ): CanvasPattern | null {
    const pattern = this.ctx.createPattern(source, "repeat");
    if (!pattern) return null;
    if (sourceWidth === width && sourceHeight === height) return pattern;
    if (typeof pattern.setTransform !== "function") return null;
    try {
      pattern.setTransform({ a: width / sourceWidth, d: height / sourceHeight });
      return pattern;
    } catch {
      return null;
    }
  }

  async renderBackgroundImage(container: ElementContainer, onlyIndex?: number): Promise<void> {
    this.ctx.save();
    const restoreSmoothing = configureImageSmoothing(
      this.ctx,
      container.styles.imageRendering,
      this.options,
    );
    try {
      let index = container.styles.backgroundImage.length;
      for (const backgroundImage of container.styles.backgroundImage.slice(0).reverse()) {
        index--;
        if (onlyIndex !== undefined && index !== onlyIndex) continue;
        if (backgroundImage.type === CSSImageType.URL) {
          let image;
          const url = (backgroundImage as CSSURLImage).url;
          try {
            image = await this.loadImage(url);
          } catch (e) {
            throwIfAborted(this.context.signal);
            this.context.logger.error(`Error loading background-image ${url}`);
          }

          const imageWidth = image?.naturalWidth || image?.width || 0;
          const imageHeight = image?.naturalHeight || image?.height || 0;
          if (image && isRenderableSize(imageWidth, imageHeight)) {
            const [path, x, y, width, height] = calculateBackgroundRendering(container, index, [
              imageWidth,
              imageHeight,
              imageWidth / imageHeight,
            ]);
            if (!isRenderableSize(width, height)) continue;
            // Scale the pattern instead of first rasterizing it at CSS-pixel resolution.
            const pattern =
              this.createScaledPattern(image, imageWidth, imageHeight, width, height) ||
              this.ctx.createPattern(
                this.resizeImage(image, width, height, container.styles.imageRendering),
                "repeat",
              );
            if (pattern) this.renderRepeat(path, pattern, x, y);
          }
        } else if (isGradient(backgroundImage)) {
          const [path, x, y, width, height] = calculateBackgroundRendering(container, index, [
            null,
            null,
            null,
          ]);
          if (!isRenderableSize(width, height)) continue;
          const makeTile = (scale: number): HTMLCanvasElement => {
            const canvas = document.createElement("canvas");
            [canvas.width, canvas.height] = backgroundRasterSize(width, height, scale);
            const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
            ctx.scale(canvas.width / width, canvas.height / height);
            paintGradient(ctx, backgroundImage, { left: 0, top: 0, width, height });
            return canvas;
          };
          const canScale =
            typeof CanvasPattern !== "undefined" &&
            typeof CanvasPattern.prototype.setTransform === "function";
          const tile = makeTile(canScale ? this.options.scale : 1);
          const pattern =
            this.createScaledPattern(tile, tile.width, tile.height, width, height) ||
            this.ctx.createPattern(canScale ? makeTile(1) : tile, "repeat");
          if (pattern) this.renderRepeat(path, pattern, x, y);
        }
      }
    } finally {
      restoreSmoothing();
      this.ctx.restore();
    }
  }

  async renderSolidBorder(color: Color, side: number, curvePoints: BoundCurves): Promise<void> {
    this.path(parsePathForBorder(curvePoints, side));
    this.ctx.fillStyle = asString(color);
    this.ctx.fill();
  }

  async renderDoubleBorder(
    color: Color,
    width: number,
    side: number,
    curvePoints: BoundCurves,
  ): Promise<void> {
    if (width < 3) {
      await this.renderSolidBorder(color, side, curvePoints);
      return;
    }

    const outerPaths = parsePathForBorderDoubleOuter(curvePoints, side);
    this.path(outerPaths);
    this.ctx.fillStyle = asString(color);
    this.ctx.fill();
    const innerPaths = parsePathForBorderDoubleInner(curvePoints, side);
    this.path(innerPaths);
    this.ctx.fill();
  }

  private async paintGlyphs(container: ElementContainer): Promise<void> {
    if (container.styles.isVisible()) {
      for (const node of container.textNodes)
        await this.renderTextNode(node, container.styles, true);
    }
    for (const child of container.elements) {
      if (!child.styles.isPositioned() && !child.styles.isTransformed())
        await this.paintGlyphs(child);
    }
  }

  // Isolate CSS background layers from the page backdrop. A text clip is an
  // alpha mask over the complete layer, including all in-flow glyph runs.
  private async paintLayeredBackground(paint: ElementPaint): Promise<void> {
    const { container, curves } = paint;
    const { styles, bounds } = container;
    if (!isRenderableSize(bounds.width, bounds.height)) return;
    const { scale } = this.options;
    const [width, height] = backgroundRasterSize(bounds.width, bounds.height, scale);
    const layer = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      return new CanvasRenderer(this.context, {
        ...this.options,
        canvas,
        x: bounds.left,
        y: bounds.top,
        width: bounds.width,
        height: bounds.height,
        backgroundColor: null,
      });
    };
    const group = layer();
    const tile = layer();
    const clips = styles.backgroundClip;
    const modes = styles.backgroundBlendMode;
    const count = styles.backgroundImage.length;
    let glyphs: CanvasRenderer | undefined;
    if (clips.indexOf(BACKGROUND_CLIP.TEXT) !== -1) {
      glyphs = layer();
      await glyphs.paintGlyphs(container);
    }
    for (let i = count; i >= 0; i--) {
      const color = i === count;
      if (color && isTransparent(styles.backgroundColor)) continue;
      const index = color ? Math.max(0, count - 1) : i;
      const clip = clips[index % clips.length];
      const ctx = tile.ctx;
      ctx.save();
      tile.path(calculateBackgroundCurvedPaintingArea(clip, curves));
      ctx.clip();
      if (color) {
        ctx.fillStyle = asString(styles.backgroundColor);
        ctx.fillRect(bounds.left, bounds.top, bounds.width, bounds.height);
      } else await tile.renderBackgroundImage(container, index);
      ctx.restore();
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (clip === BACKGROUND_CLIP.TEXT && glyphs) {
        ctx.globalCompositeOperation = "destination-in";
        ctx.drawImage(glyphs.canvas, 0, 0);
      }
      group.ctx.save();
      group.ctx.setTransform(1, 0, 0, 1, 0, 0);
      group.ctx.globalCompositeOperation = color ? "source-over" : modes[index % modes.length];
      group.ctx.drawImage(tile.canvas, 0, 0);
      group.ctx.restore();
      ctx.clearRect(0, 0, width, height);
      ctx.restore();
    }
    this.ctx.drawImage(group.canvas, bounds.left, bounds.top, width / scale, height / scale);
  }

  private async paintSimpleBackground(
    paint: ElementPaint,
    backgroundPaintingArea: Path[],
  ): Promise<void> {
    const styles = paint.container.styles;
    this.ctx.save();
    this.path(backgroundPaintingArea);
    this.ctx.clip();

    if (!isTransparent(styles.backgroundColor)) {
      this.ctx.fillStyle = asString(styles.backgroundColor);
      const fragments = paint.container.inlineFragments;
      if (
        fragments.length > 1 &&
        getBackgroundValueForIndex(styles.backgroundClip, 0) === BACKGROUND_CLIP.BORDER_BOX
      ) {
        // Element client rects include nested inline descendants and line wrapping.
        // Fill a single path so overlapping fragments do not composite translucent color twice.
        this.ctx.beginPath();
        fragments.forEach((rect) => this.ctx.rect(rect.left, rect.top, rect.width, rect.height));
      }
      this.ctx.fill();
    }

    try {
      if (styles.backgroundImage.length) await this.renderBackgroundImage(paint.container);
    } finally {
      this.ctx.restore();
    }
  }

  async renderNodeBackgroundAndBorders(paint: ElementPaint): Promise<void> {
    const effects = paint.getEffects(EffectTarget.BACKGROUND_BORDERS, this.isolationRoot);
    this.applyEffects(effects);
    const styles = paint.container.styles;
    if (styles.backdropFilters.length) {
      this.renderBackdropFilters(paint);
    }
    const hasBackground = !isTransparent(styles.backgroundColor) || styles.backgroundImage.length;

    const borders = [
      { style: styles.borderTopStyle, color: styles.borderTopColor, width: styles.borderTopWidth },
      {
        style: styles.borderRightStyle,
        color: styles.borderRightColor,
        width: styles.borderRightWidth,
      },
      {
        style: styles.borderBottomStyle,
        color: styles.borderBottomColor,
        width: styles.borderBottomWidth,
      },
      {
        style: styles.borderLeftStyle,
        color: styles.borderLeftColor,
        width: styles.borderLeftWidth,
      },
    ];

    const backgroundPaintingArea = calculateBackgroundCurvedPaintingArea(
      getBackgroundValueForIndex(styles.backgroundClip, 0),
      paint.curves,
    );

    if (hasBackground || styles.boxShadow.length) {
      if (hasBackground) {
        if (
          styles.backgroundClip.indexOf(BACKGROUND_CLIP.TEXT) !== -1 ||
          styles.backgroundBlendMode.some((mode) => mode !== "source-over")
        ) {
          await this.paintLayeredBackground(paint);
        } else await this.paintSimpleBackground(paint, backgroundPaintingArea);
      }

      // Own overflow clips descendants, not the element's outer shadow.
      // Keep ancestor overflow and clip-path effects in place.
      const releaseOwnOverflow =
        styles.overflowX !== OVERFLOW.VISIBLE && styles.boxShadow.some((shadow) => !shadow.inset);
      if (releaseOwnOverflow) {
        this.applyEffects(
          paint.getEffects(EffectTarget.BACKGROUND_BORDERS, this.isolationRoot, true),
        );
      }
      styles.boxShadow
        .slice(0)
        .reverse()
        .forEach((shadow) => {
          this.ctx.save();
          const borderBoxArea = calculateBorderBoxPath(paint.curves);
          const maskOffset = shadow.inset ? 0 : MASK_OFFSET;
          const shadowPaintingArea = transformPath(
            borderBoxArea,
            -maskOffset + (shadow.inset ? 1 : -1) * shadow.spread.number,
            (shadow.inset ? 1 : -1) * shadow.spread.number,
            shadow.spread.number * (shadow.inset ? -2 : 2),
            shadow.spread.number * (shadow.inset ? -2 : 2),
          );

          // Canvas shadow parameters are device-space values; the path
          // (including its offscreen mask displacement) is transformed.
          const scale = this.options.scale;
          const matrix =
            typeof this.ctx.getTransform === "function" ? this.ctx.getTransform() : null;
          const { a, b, c, d } = matrix ?? { a: scale, b: 0, c: 0, d: scale };
          const x = shadow.offsetX.number + maskOffset;
          const y = shadow.offsetY.number;
          const offsetX = a * x + c * y;
          const offsetY = b * x + d * y;
          const blur = shadow.blur.number * Math.sqrt((a * a + b * b + c * c + d * d) / 2);

          if (shadow.inset) {
            this.path(borderBoxArea);
            this.ctx.clip();
            // Retain enough of the mask outside the output for a cropped inset shadow.
            this.mask(
              shadowPaintingArea,
              Math.ceil(Math.max(Math.abs(offsetX), Math.abs(offsetY)) + 3 * blur),
            );
          } else {
            this.mask(borderBoxArea);
            this.ctx.clip("evenodd");
            this.path(shadowPaintingArea);
          }

          this.ctx.shadowOffsetX = offsetX;
          this.ctx.shadowOffsetY = offsetY;
          this.ctx.shadowColor = asString(shadow.color);
          this.ctx.shadowBlur = blur;
          this.ctx.fillStyle = shadow.inset ? asString(shadow.color) : "rgba(0,0,0,1)";

          this.ctx.fill(shadow.inset ? "evenodd" : "nonzero");
          this.ctx.restore();
        });
      if (releaseOwnOverflow) this.applyEffects(effects);
    }

    if (paint.collapsedBorders?.suppressed.has(paint.container)) return;
    if (styles.borderImage) {
      const border = styles.borderImage;
      const bitmap =
        border.source.type === CSSImageType.URL
          ? await this.loadImage(border.source.url).catch(() => {
              throwIfAborted(this.context.signal);
              this.context.logger.error("Error loading border image");
              return undefined;
            })
          : undefined;
      if (
        drawBorderImage(
          this.ctx,
          border,
          paint.container.bounds,
          borders.map((edge) => edge.width),
          this.options.scale,
          bitmap,
        )
      )
        return;
    }
    let side = 0;
    for (const border of borders) {
      if (
        border.style !== BORDER_STYLE.NONE &&
        border.style !== BORDER_STYLE.HIDDEN &&
        !isTransparent(border.color) &&
        border.width > 0
      ) {
        if (border.style === BORDER_STYLE.DASHED) {
          await this.renderDashedDottedBorder(
            border.color,
            border.width,
            side,
            paint.curves,
            BORDER_STYLE.DASHED,
          );
        } else if (border.style === BORDER_STYLE.DOTTED) {
          await this.renderDashedDottedBorder(
            border.color,
            border.width,
            side,
            paint.curves,
            BORDER_STYLE.DOTTED,
          );
        } else if (border.style === BORDER_STYLE.DOUBLE) {
          await this.renderDoubleBorder(border.color, border.width, side, paint.curves);
        } else {
          await this.renderSolidBorder(border.color, side, paint.curves);
        }
      }
      side++;
    }
  }

  async renderDashedDottedBorder(
    color: Color,
    width: number,
    side: number,
    curvePoints: BoundCurves,
    style: BORDER_STYLE,
  ): Promise<void> {
    this.ctx.save();

    const strokePaths = parsePathForBorderStroke(curvePoints, side);
    const boxPaths = parsePathForBorder(curvePoints, side);

    if (style === BORDER_STYLE.DASHED) {
      this.path(boxPaths);
      this.ctx.clip();
    }

    let startX, startY, endX, endY;
    if (isBezierCurve(boxPaths[0])) {
      startX = (boxPaths[0] as BezierCurve).start.x;
      startY = (boxPaths[0] as BezierCurve).start.y;
    } else {
      startX = (boxPaths[0] as Vector).x;
      startY = (boxPaths[0] as Vector).y;
    }
    if (isBezierCurve(boxPaths[1])) {
      endX = (boxPaths[1] as BezierCurve).end.x;
      endY = (boxPaths[1] as BezierCurve).end.y;
    } else {
      endX = (boxPaths[1] as Vector).x;
      endY = (boxPaths[1] as Vector).y;
    }

    let length;
    if (side === 0 || side === 2) {
      length = Math.abs(startX - endX);
    } else {
      length = Math.abs(startY - endY);
    }

    this.ctx.beginPath();
    if (style === BORDER_STYLE.DOTTED) {
      this.formatPath(strokePaths);
    } else {
      this.formatPath(boxPaths.slice(0, 2));
    }

    let dashLength = width < 3 ? width * 3 : width * 2;
    let spaceLength = width < 3 ? width * 2 : width;
    if (style === BORDER_STYLE.DOTTED) {
      dashLength = width;
      spaceLength = width;
    }

    let useLineDash = true;
    if (length <= dashLength * 2) {
      useLineDash = false;
    } else if (length <= dashLength * 2 + spaceLength) {
      const multiplier = length / (2 * dashLength + spaceLength);
      dashLength *= multiplier;
      spaceLength *= multiplier;
    } else {
      const numberOfDashes = Math.floor((length + spaceLength) / (dashLength + spaceLength));
      const minSpace = (length - numberOfDashes * dashLength) / (numberOfDashes - 1);
      const maxSpace = (length - (numberOfDashes + 1) * dashLength) / numberOfDashes;
      spaceLength =
        maxSpace <= 0 || Math.abs(spaceLength - minSpace) < Math.abs(spaceLength - maxSpace)
          ? minSpace
          : maxSpace;
    }

    if (useLineDash) {
      if (style === BORDER_STYLE.DOTTED) {
        this.ctx.setLineDash([0, dashLength + spaceLength]);
      } else {
        this.ctx.setLineDash([dashLength, spaceLength]);
      }
    }

    if (style === BORDER_STYLE.DOTTED) {
      this.ctx.lineCap = "round";
      this.ctx.lineWidth = width;
    } else {
      this.ctx.lineWidth = width * 2 + 1.1;
    }
    this.ctx.strokeStyle = asString(color);
    this.ctx.stroke();
    this.ctx.setLineDash([]);

    // dashed round edge gap
    if (style === BORDER_STYLE.DASHED) {
      if (isBezierCurve(boxPaths[0])) {
        const path1 = boxPaths[3] as BezierCurve;
        const path2 = boxPaths[0] as BezierCurve;
        this.ctx.beginPath();
        this.formatPath([
          new Vector(path1.end.x, path1.end.y),
          new Vector(path2.start.x, path2.start.y),
        ]);
        this.ctx.stroke();
      }
      if (isBezierCurve(boxPaths[1])) {
        const path1 = boxPaths[1] as BezierCurve;
        const path2 = boxPaths[2] as BezierCurve;
        this.ctx.beginPath();
        this.formatPath([
          new Vector(path1.end.x, path1.end.y),
          new Vector(path2.start.x, path2.start.y),
        ]);
        this.ctx.stroke();
      }
    }

    this.ctx.restore();
  }

  async render(element: ElementContainer): Promise<HTMLCanvasElement> {
    if (this.options.backgroundColor) {
      this.ctx.fillStyle = asString(this.options.backgroundColor);
      this.ctx.fillRect(this.options.x, this.options.y, this.options.width, this.options.height);
    }

    const stack = parseStackingContexts(element);

    try {
      await this.renderStack(stack);
      throwIfAborted(this.context.signal);
      return this.canvas;
    } finally {
      this.applyEffects([]);
      this.ctx.translate(this.options.x, this.options.y);
    }
  }
}

const isTextInputElement = (
  container: ElementContainer,
): container is InputElementContainer | TextareaElementContainer | SelectElementContainer => {
  if (container instanceof TextareaElementContainer) {
    return true;
  } else if (container instanceof SelectElementContainer) {
    return true;
  } else if (
    container instanceof InputElementContainer &&
    container.type !== RADIO &&
    container.type !== CHECKBOX
  ) {
    return true;
  }
  return false;
};

const calculateBackgroundCurvedPaintingArea = (
  clip: BACKGROUND_CLIP,
  curves: BoundCurves,
): Path[] => {
  switch (clip) {
    case BACKGROUND_CLIP.TEXT:
    case BACKGROUND_CLIP.BORDER_BOX:
      return calculateBorderBoxPath(curves);
    case BACKGROUND_CLIP.CONTENT_BOX:
      return calculateContentBoxPath(curves);
    case BACKGROUND_CLIP.PADDING_BOX:
    default:
      return calculatePaddingBoxPath(curves);
  }
};

const canvasTextAlign = (textAlign: TEXT_ALIGN): CanvasTextAlign => {
  switch (textAlign) {
    case TEXT_ALIGN.CENTER:
      return "center";
    case TEXT_ALIGN.RIGHT:
      return "right";
    case TEXT_ALIGN.LEFT:
    default:
      return "left";
  }
};

// see https://github.com/niklasvh/html2canvas/pull/2645
const iOSBrokenFonts = ["-apple-system", "system-ui"];

const fixIOSSystemFonts = (fontFamilies: string[]): string[] => {
  return /iPhone OS 15_(0|1)/.test(window.navigator.userAgent)
    ? fontFamilies.filter((fontFamily) => iOSBrokenFonts.indexOf(fontFamily) === -1)
    : fontFamilies;
};
