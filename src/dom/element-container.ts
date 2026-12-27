import { CSSParsedDeclaration } from "../css/index";
import { TextContainer } from "./text-container";
import { Bounds, parseBounds, parseInlineFragments } from "../css/layout/bounds";
import { DISPLAY } from "../css/property-descriptors/display";
import { isHTMLElementNode } from "./node-parser";
import { Context } from "../core/context";
import { DebuggerType, isDebugging } from "../core/debugger";

export const enum FLAGS {
  CREATES_STACKING_CONTEXT = 1 << 1,
  CREATES_REAL_STACKING_CONTEXT = 1 << 2,
  IS_LIST_OWNER = 1 << 3,
  DEBUG_RENDER = 1 << 4,
}

export class ElementContainer {
  readonly styles: CSSParsedDeclaration;
  readonly textNodes: TextContainer[] = [];
  readonly elements: ElementContainer[] = [];
  bounds: Bounds;
  readonly inlineFragments: Bounds[];
  flags = 0;

  constructor(
    protected readonly context: Context,
    element: Element,
  ) {
    if (isDebugging(element, DebuggerType.PARSE)) {
      debugger;
    }

    const declaration = window.getComputedStyle(element, null);
    this.styles = new CSSParsedDeclaration(context, declaration);

    if (isHTMLElementNode(element)) {
      if (this.styles.animationDuration.some((duration) => duration > 0)) {
        element.style.animationDuration = "0s";
      }

      // getBoundingClientRect takes transforms into account. The renderer
      // reapplies the individual properties at paint time, so remove every
      // 2D contribution while reading layout bounds.
      if (this.styles.isTransformed()) {
        for (const property of ["transform", "translate", "rotate", "scale"]) {
          element.style.setProperty(property, "none", "important");
        }
      }
    }

    this.bounds = parseBounds(this.context, element);
    this.inlineFragments =
      this.styles.display === DISPLAY.INLINE ? parseInlineFragments(this.context, element) : [];

    if (isDebugging(element, DebuggerType.RENDER)) {
      this.flags |= FLAGS.DEBUG_RENDER;
    }
  }
}
