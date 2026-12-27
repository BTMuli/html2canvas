import { ElementContainer, FLAGS } from "../dom/element-container";
import { contains } from "../core/bitwise";
import { BoundCurves, calculateBorderBoxPath, calculatePaddingBoxPath } from "./bound-curves";
import {
  ClipEffect,
  EffectTarget,
  IElementEffect,
  isClipEffect,
  isOpacityEffect,
  OpacityEffect,
  TransformEffect,
} from "./effects";
import { OVERFLOW } from "../css/property-descriptors/overflow";
import { equalPath } from "./path";
import { FEATURES } from "../core/features";
import { DISPLAY, isFlexOrGrid } from "../css/property-descriptors/display";
import { OLElementContainer } from "../dom/elements/ol-element-container";
import { LIElementContainer } from "../dom/elements/li-element-container";
import { createCounterText } from "../css/types/functions/counter";
import { POSITION } from "../css/property-descriptors/position";
import { contentBox, paddingBox } from "./box-sizing";
import { clipPathToPath } from "./clip-path";
import { Matrix, multiplyMatrices } from "../css/property-descriptors/transform";
import { getAbsoluteValue } from "../css/types/length-percentage";
import { CollapsedBorders, prepareCollapsedBorders } from "./collapsed-borders";

export class StackingContext {
  element: ElementPaint;
  negativeZIndex: StackingContext[];
  zeroOrAutoZIndexOrTransformedOrOpacity: StackingContext[];
  positiveZIndex: StackingContext[];
  nonPositionedFloats: StackingContext[];
  nonPositionedInlineLevel: StackingContext[];
  inlineLevel: ElementPaint[];
  nonInlineLevel: ElementPaint[];

  constructor(container: ElementPaint) {
    this.element = container;
    this.inlineLevel = [];
    this.nonInlineLevel = [];
    this.negativeZIndex = [];
    this.zeroOrAutoZIndexOrTransformedOrOpacity = [];
    this.positiveZIndex = [];
    this.nonPositionedFloats = [];
    this.nonPositionedInlineLevel = [];
  }
}

export class ElementPaint {
  readonly effects: IElementEffect[] = [];
  private readonly clipPath?: ClipEffect;
  readonly curves: BoundCurves;
  readonly collapsedBorders?: CollapsedBorders;
  listValue?: string;

  constructor(
    readonly container: ElementContainer,
    readonly parent: ElementPaint | null,
  ) {
    this.curves = new BoundCurves(this.container);
    if (
      contains(container.styles.display, DISPLAY.TABLE | DISPLAY.INLINE_TABLE) &&
      container.styles.borderCollapse === "collapse"
    ) {
      this.collapsedBorders = prepareCollapsedBorders(container);
    } else if (
      parent?.collapsedBorders &&
      !contains(parent.container.styles.display, DISPLAY.TABLE_CELL)
    ) {
      this.collapsedBorders = parent.collapsedBorders;
    }
    if (this.container.styles.opacity < 1) {
      this.effects.push(new OpacityEffect(this.container.styles.opacity));
    }

    if (container.styles.isTransformed()) {
      const [originX, originY] = this.container.styles.transformOrigin;
      const offsetX = container.bounds.left + getAbsoluteValue(originX, container.bounds.width);
      const offsetY = container.bounds.top + getAbsoluteValue(originY, container.bounds.height);
      const { translate, transform } = container.styles;
      let matrix: Matrix = transform ?? [1, 0, 0, 1, 0, 0];
      if (translate) {
        const x = translate[0].fraction * container.bounds.width + translate[0].px;
        const y = translate[1].fraction * container.bounds.height + translate[1].px;
        matrix = multiplyMatrices([1, 0, 0, 1, x, y], matrix);
      }
      this.effects.push(new TransformEffect(offsetX, offsetY, matrix));
    }

    const { clipPath } = container.styles;
    if (clipPath) {
      const box =
        clipPath.box === "content-box"
          ? contentBox(container)
          : clipPath.box === "padding-box"
            ? paddingBox(container)
            : container.bounds;
      const targets = EffectTarget.BACKGROUND_BORDERS | EffectTarget.CONTENT;
      if ("type" in clipPath && clipPath.type === "path") {
        try {
          this.clipPath = new ClipEffect([], targets, clipPath.fillRule, new Path2D(clipPath.d), [
            box.left,
            box.top,
          ]);
        } catch {
          // Some older engines expose Path2D without the SVG string constructor.
        }
      } else {
        const path = clipPathToPath(clipPath, box);
        if (path) this.clipPath = new ClipEffect(path, targets, clipPath.fillRule);
      }
    }

    if (this.container.styles.overflowX !== OVERFLOW.VISIBLE) {
      const borderBox = calculateBorderBoxPath(this.curves);
      const paddingBox = calculatePaddingBoxPath(this.curves);

      if (equalPath(borderBox, paddingBox)) {
        this.effects.push(
          new ClipEffect(borderBox, EffectTarget.BACKGROUND_BORDERS | EffectTarget.CONTENT),
        );
      } else {
        this.effects.push(new ClipEffect(borderBox, EffectTarget.BACKGROUND_BORDERS));
        this.effects.push(new ClipEffect(paddingBox, EffectTarget.CONTENT));
      }
    }
  }

  getEffects(
    target: EffectTarget,
    isolationRoot: ElementPaint | null = null,
    omitOwnOverflow = false,
  ): IElementEffect[] {
    let inFlow = [POSITION.ABSOLUTE, POSITION.FIXED].indexOf(this.container.styles.position) === -1;
    let parent = this.parent;
    let outsideIsolation = this === isolationRoot;
    const effects = this.effects.filter(
      (effect) =>
        !(omitOwnOverflow && isClipEffect(effect)) &&
        !(outsideIsolation && isOpacityEffect(effect)),
    );
    // Apply clip-path to the filtered result, not to the filter's input bitmap.
    if (this.clipPath && !outsideIsolation) effects.push(this.clipPath);
    while (parent) {
      const isIsolationRoot = parent === isolationRoot;
      const croplessEffects = parent.effects.filter(
        (effect) =>
          !isClipEffect(effect) &&
          !((outsideIsolation || isIsolationRoot) && isOpacityEffect(effect)),
      );
      // Unlike overflow, clip-path also clips out-of-flow descendants.
      if (parent.clipPath && !outsideIsolation && !isIsolationRoot) {
        effects.unshift(parent.clipPath);
      }
      if (inFlow || parent.container.styles.position !== POSITION.STATIC || !parent.parent) {
        inFlow =
          [POSITION.ABSOLUTE, POSITION.FIXED].indexOf(parent.container.styles.position) === -1;
        if (!outsideIsolation && parent.container.styles.overflowX !== OVERFLOW.VISIBLE) {
          const paddingBox = calculatePaddingBoxPath(parent.curves);
          effects.unshift(
            new ClipEffect(paddingBox, EffectTarget.BACKGROUND_BORDERS | EffectTarget.CONTENT),
          );
        }
      }
      effects.unshift(...croplessEffects);

      outsideIsolation = outsideIsolation || isIsolationRoot;
      parent = parent.parent;
    }

    return effects.filter((effect) => contains(effect.target, target));
  }
}

const paintOrder = (child: ElementContainer): number => {
  const { position, order } = child.styles;
  if (!order || position === POSITION.ABSOLUTE || position === POSITION.FIXED) return 0;
  const layer =
    contains(child.flags, FLAGS.CREATES_REAL_STACKING_CONTEXT) || child.styles.isPositioned();
  return layer && !FEATURES.SUPPORT_LAYER_ORDER ? 0 : order;
};

const paintChildren = (parent: ElementContainer): ElementContainer[] => {
  const children = parent.elements;
  if (
    children.length < 2 ||
    !isFlexOrGrid(parent.styles.display) ||
    !children.some((child) => child.styles.order)
  )
    return children;
  // Keep the parsed tree intact and make ties stable on older engines.
  return children
    .map((child, index) => ({ child, index, order: paintOrder(child) }))
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map(({ child }) => child);
};

const parseStackTree = (
  parent: ElementPaint,
  stackingContext: StackingContext,
  realStackingContext: StackingContext,
  listItems: ElementPaint[],
) => {
  const children = paintChildren(parent.container);
  // CSS order affects painting only. Resolve list counters in document order.
  const reorderedItems =
    children === parent.container.elements ? null : new Map<ElementContainer, ElementPaint[]>();
  children.forEach((child) => {
    const items = reorderedItems ? [] : listItems;
    reorderedItems?.set(child, items);
    const treatAsRealStackingContext = contains(child.flags, FLAGS.CREATES_REAL_STACKING_CONTEXT);
    const createsStackingContext = contains(child.flags, FLAGS.CREATES_STACKING_CONTEXT);
    const paintContainer = new ElementPaint(child, parent);
    if (contains(child.styles.display, DISPLAY.LIST_ITEM)) {
      items.push(paintContainer);
    }

    const listOwnerItems = contains(child.flags, FLAGS.IS_LIST_OWNER) ? [] : items;

    if (treatAsRealStackingContext || createsStackingContext) {
      const parentStack =
        treatAsRealStackingContext || child.styles.isPositioned()
          ? realStackingContext
          : stackingContext;

      const stack = new StackingContext(paintContainer);

      if (treatAsRealStackingContext || child.styles.isPositioned()) {
        const order =
          child.styles.isPositioned() || isFlexOrGrid(parent.container.styles.display)
            ? child.styles.zIndex.order
            : 0;
        if (order !== 0) {
          const siblings = order < 0 ? parentStack.negativeZIndex : parentStack.positiveZIndex;
          // Keep equal stack levels in paint order, including isolated negative layers.
          const index = siblings.findIndex(
            (current) => current.element.container.styles.zIndex.order > order,
          );
          siblings.splice(index < 0 ? siblings.length : index, 0, stack);
        } else {
          parentStack.zeroOrAutoZIndexOrTransformedOrOpacity.push(stack);
        }
      } else {
        if (child.styles.isFloating()) {
          parentStack.nonPositionedFloats.push(stack);
        } else {
          parentStack.nonPositionedInlineLevel.push(stack);
        }
      }

      parseStackTree(
        paintContainer,
        stack,
        treatAsRealStackingContext ? stack : realStackingContext,
        listOwnerItems,
      );
    } else {
      if (child.styles.isInlineLevel() && !paintContainer.collapsedBorders) {
        stackingContext.inlineLevel.push(paintContainer);
      } else {
        stackingContext.nonInlineLevel.push(paintContainer);
      }

      parseStackTree(paintContainer, stackingContext, realStackingContext, listOwnerItems);
    }

    if (contains(child.flags, FLAGS.IS_LIST_OWNER)) {
      processListItems(child, listOwnerItems);
    }
  });
  if (reorderedItems) {
    parent.container.elements.forEach((child) => {
      const items = reorderedItems.get(child);
      if (items) items.forEach((item) => listItems.push(item));
    });
  }
};

const processListItems = (owner: ElementContainer, elements: ElementPaint[]) => {
  let numbering = owner instanceof OLElementContainer ? owner.start : 1;
  const reversed = owner instanceof OLElementContainer ? owner.reversed : false;
  for (let i = 0; i < elements.length; i++) {
    const item = elements[i];
    if (
      item.container instanceof LIElementContainer &&
      typeof item.container.value === "number" &&
      item.container.value !== 0
    ) {
      numbering = item.container.value;
    }

    item.listValue = createCounterText(numbering, item.container.styles.listStyleType, true);

    numbering += reversed ? -1 : 1;
  }
};

export const parseStackingContexts = (container: ElementContainer): StackingContext => {
  const paintContainer = new ElementPaint(container, null);
  const root = new StackingContext(paintContainer);
  const listItems: ElementPaint[] = [];
  parseStackTree(paintContainer, root, root, listItems);
  processListItems(paintContainer.container, listItems);
  return root;
};
