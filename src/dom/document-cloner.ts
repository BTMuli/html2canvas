import { Bounds } from "../css/layout/bounds";
import {
  isBodyElement,
  isCanvasElement,
  isCustomElement,
  isElementNode,
  isHTMLElementNode,
  isIFrameElement,
  isImageElement,
  isScriptElement,
  isSelectElement,
  isSlotElement,
  isStyleElement,
  isSVGElementNode,
  isTextareaElement,
  isTextNode,
  isVideoElement,
} from "./node-parser";
import { isIdentToken, nonFunctionArgSeparator } from "../css/syntax/parser";
import { TokenType } from "../css/syntax/tokenizer";
import { CounterState, createCounterText } from "../css/types/functions/counter";
import { LIST_STYLE_TYPE, listStyleType } from "../css/property-descriptors/list-style-type";
import { CSSParsedCounterDeclaration, CSSParsedPseudoDeclaration } from "../css/index";
import { getQuote } from "../css/property-descriptors/quotes";
import { Context } from "../core/context";
import { DebuggerType, isDebugging } from "../core/debugger";
import { copySVGStyles } from "./svg-styles";

export interface CloneOptions {
  ignoreElements?: (element: Element) => boolean;
  onclone?: (document: Document, element: HTMLElement) => void | Promise<void>;
  allowTaint?: boolean;
}

export interface WindowOptions {
  scrollX: number;
  scrollY: number;
  windowWidth: number;
  windowHeight: number;
}

export type CloneConfigurations = CloneOptions & {
  inlineImages: boolean;
  copyStyles: boolean;
  removeContainer?: boolean;
};

const IGNORE_ATTRIBUTE = "data-html2canvas-ignore";

export class DocumentCloner {
  private readonly svgUseTargets = new Set<Element>();
  private readonly scrolledElements: [Element, number, number][];
  private readonly referenceElement: HTMLElement;
  clonedReferenceElement?: HTMLElement;
  private readonly documentElement: HTMLElement;
  private readonly counters: CounterState;
  private quoteDepth: number;

  constructor(
    private readonly context: Context,
    element: HTMLElement,
    private readonly options: CloneConfigurations,
  ) {
    this.scrolledElements = [];
    this.referenceElement = element;
    this.counters = new CounterState();
    this.quoteDepth = 0;
    if (!element.ownerDocument) {
      throw new Error("Cloned element does not have an owner document");
    }

    // A referenced symbol may precede its first use, even in a separate sprite.
    this.collectSVGUses(element.ownerDocument);
    this.documentElement = this.cloneNode(
      element.ownerDocument.documentElement,
      false,
    ) as HTMLElement;
  }

  private collectSVGUses(root: Document | ShadowRoot): void {
    const uses = root.querySelectorAll("use");
    for (let i = 0; i < uses.length; i++) {
      const href = uses[i].getAttribute("href") ?? uses[i].getAttribute("xlink:href");
      if (!href || href[0] !== "#") continue;
      const target = root.getElementById(href.slice(1));
      if (target) this.svgUseTargets.add(target);
    }
  }

  async toIFrame(ownerDocument: Document, windowSize: Bounds): Promise<HTMLIFrameElement> {
    const iframe = createIFrameContainer(ownerDocument, windowSize);
    let loader: ReturnType<typeof iframeLoader> | undefined;
    try {
      const cloneWindow = iframe.contentWindow;
      if (!cloneWindow) throw new Error("Unable to find iframe window");
      const scrollX = (ownerDocument.defaultView as Window).pageXOffset;
      const scrollY = (ownerDocument.defaultView as Window).pageYOffset;
      let documentClone = cloneWindow.document;
      const skeleton =
        ownerDocument.compatMode === "CSS1Compat"
          ? "<!DOCTYPE html><html data-html2canvas-bootstrap><head></head><body></body></html>"
          : "<html data-html2canvas-bootstrap><head></head><body></body></html>";

      loader = iframeLoader(iframe);
      try {
        documentClone.open();
        // Only constant markup is passed to the parser. This preserves the original parsing mode.
        documentClone.write(skeleton);
      } catch (error) {
        if ((error as Error)?.name !== "TypeError") throw error;
        // A Trusted Types policy can prohibit the parser sink. Navigate to a same-origin Blob
        // containing the constant skeleton instead, without creating a permissive TT policy.
        loader.cancel();
        loader = undefined;
        documentClone = await bootstrapCloneDocument(iframe, skeleton);
      }
      setClonedBase(this.documentElement, ownerDocument.baseURI);
      const stylesReady = loader ? Promise.resolve() : waitForClonedStyles(this.documentElement);
      const originalDoctype = ownerDocument.doctype;
      if (documentClone.doctype) documentClone.removeChild(documentClone.doctype);
      if (originalDoctype)
        documentClone.insertBefore(
          documentClone.importNode(originalDoctype, false),
          documentClone.documentElement,
        );
      documentClone.replaceChild(
        documentClone.adoptNode(this.documentElement),
        documentClone.documentElement,
      );
      restoreOwnerScroll(this.referenceElement.ownerDocument, scrollX, scrollY);
      if (loader) {
        documentClone.close();
        await loader.promise;
      } else {
        await stylesReady;
      }

      this.scrolledElements.forEach(restoreNodeScroll);
      cloneWindow.scrollTo(windowSize.left, windowSize.top);
      if (
        /(iPad|iPhone|iPod)/g.test(navigator.userAgent) &&
        (cloneWindow.scrollY !== windowSize.top || cloneWindow.scrollX !== windowSize.left)
      ) {
        this.context.logger.warn("Unable to restore scroll position for cloned document");
        this.context.windowBounds = this.context.windowBounds.add(
          cloneWindow.scrollX - windowSize.left,
          cloneWindow.scrollY - windowSize.top,
          0,
          0,
        );
      }
      const referenceElement = this.clonedReferenceElement;
      if (typeof referenceElement === "undefined") {
        throw new Error(
          `Error finding the ${this.referenceElement.nodeName} in the cloned document`,
        );
      }
      if (documentClone.fonts && documentClone.fonts.ready) await documentClone.fonts.ready;
      if (/(AppleWebKit)/g.test(navigator.userAgent)) await imagesReady(documentClone);
      if (typeof this.options.onclone === "function")
        await this.options.onclone(documentClone, referenceElement);
      return iframe;
    } catch (error) {
      loader?.cancel();
      if (this.options.removeContainer ?? true) DocumentCloner.destroy(iframe);
      throw error;
    }
  }

  createElementClone<T extends HTMLElement | SVGElement>(node: T): HTMLElement | SVGElement {
    if (isDebugging(node, DebuggerType.CLONE)) {
      debugger;
    }
    if (isCanvasElement(node)) {
      return this.createCanvasClone(node);
    }
    if (isVideoElement(node)) {
      return this.createVideoClone(node);
    }
    if (isStyleElement(node)) {
      return this.createStyleClone(node);
    }

    const clone = node.cloneNode(false) as T;
    if (isImageElement(clone)) {
      if (isImageElement(node) && node.currentSrc && node.currentSrc !== node.src) {
        clone.src = node.currentSrc;
        clone.srcset = "";
      }

      if (clone.loading === "lazy") {
        clone.loading = "eager";
      }
    }

    if (isCustomElement(clone)) {
      return this.createCustomElementClone(clone);
    }

    return clone;
  }

  createCustomElementClone(node: HTMLElement): HTMLElement {
    const clone = document.createElement("html2canvascustomelement");
    copyCSSStyles(node.style, clone);

    return clone;
  }

  createStyleClone(node: HTMLStyleElement): HTMLStyleElement {
    try {
      const sheet = node.sheet as CSSStyleSheet | undefined;
      if (sheet && sheet.cssRules) {
        const css: string = [].slice
          .call(sheet.cssRules, 0)
          .reduce((css: string, rule: CSSRule) => {
            if (rule && typeof rule.cssText === "string") {
              return css + rule.cssText;
            }
            return css;
          }, "");
        const style = node.cloneNode(false) as HTMLStyleElement;
        style.textContent = css;
        return style;
      }
    } catch (e) {
      // accessing node.sheet.cssRules throws a DOMException
      this.context.logger.error("Unable to access cssRules property", e);
      if (!(typeof e === "object" && e !== null && "name" in e && e.name === "SecurityError")) {
        throw e;
      }
    }
    return node.cloneNode(false) as HTMLStyleElement;
  }

  createCanvasClone(canvas: HTMLCanvasElement): HTMLImageElement | HTMLCanvasElement {
    if (this.options.inlineImages && canvas.ownerDocument) {
      const img = canvas.ownerDocument.createElement("img");
      try {
        img.src = canvas.toDataURL();
        return img;
      } catch (e) {
        this.context.logger.info(`Unable to inline canvas contents, canvas is tainted`, canvas);
      }
    }

    const clonedCanvas = canvas.cloneNode(false) as HTMLCanvasElement;

    try {
      clonedCanvas.width = canvas.width;
      clonedCanvas.height = canvas.height;
      const ctx = canvas.getContext("2d");
      const clonedCtx = clonedCanvas.getContext("2d");
      if (clonedCtx) {
        if (!this.options.allowTaint && ctx) {
          clonedCtx.putImageData(ctx.getImageData(0, 0, canvas.width, canvas.height), 0, 0);
        } else {
          const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
          if (gl) {
            const attribs = gl.getContextAttributes();
            if (attribs?.preserveDrawingBuffer === false) {
              this.context.logger.warn(
                "Unable to clone WebGL context as it has preserveDrawingBuffer=false",
                canvas,
              );
            }
          }

          clonedCtx.drawImage(canvas, 0, 0);
        }
      }
      return clonedCanvas;
    } catch (e) {
      this.context.logger.info(`Unable to clone canvas as it is tainted`, canvas);
    }

    return clonedCanvas;
  }

  createVideoClone(video: HTMLVideoElement): HTMLCanvasElement {
    const canvas = video.ownerDocument.createElement("canvas");

    canvas.width = video.videoWidth || video.offsetWidth;
    canvas.height = video.videoHeight || video.offsetHeight;
    const ctx = canvas.getContext("2d");

    try {
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        if (!this.options.allowTaint) {
          ctx.getImageData(0, 0, canvas.width, canvas.height);
        }
      }
      return canvas;
    } catch (e) {
      this.context.logger.info(`Unable to clone video as it is tainted`, video);
    }

    const blankCanvas = video.ownerDocument.createElement("canvas");

    blankCanvas.width = video.offsetWidth;
    blankCanvas.height = video.offsetHeight;
    return blankCanvas;
  }

  appendChildNode(clone: HTMLElement | SVGElement, child: Node, copyStyles: boolean): void {
    if (
      !isElementNode(child) ||
      (!isScriptElement(child) &&
        !child.hasAttribute(IGNORE_ATTRIBUTE) &&
        (typeof this.options.ignoreElements !== "function" || !this.options.ignoreElements(child)))
    ) {
      if (!this.options.copyStyles || !isElementNode(child) || !isStyleElement(child)) {
        clone.appendChild(this.cloneNode(child, copyStyles));
      }
    }
  }

  cloneChildNodes(node: Element, clone: HTMLElement | SVGElement, copyStyles: boolean): void {
    for (
      let child = node.shadowRoot ? node.shadowRoot.firstChild : node.firstChild;
      child;
      child = child.nextSibling
    ) {
      if (
        isElementNode(child) &&
        isSlotElement(child) &&
        typeof child.assignedNodes === "function"
      ) {
        const assignedNodes = child.assignedNodes() as ChildNode[];
        if (assignedNodes.length) {
          assignedNodes.forEach((assignedNode) =>
            this.appendChildNode(clone, assignedNode, copyStyles),
          );
        }
      } else {
        this.appendChildNode(clone, child, copyStyles);
      }
    }
  }

  cloneNode(node: Node, copyStyles: boolean): Node {
    if (isTextNode(node)) {
      return document.createTextNode(node.data);
    }

    if (!node.ownerDocument) {
      return node.cloneNode(false);
    }

    const window = node.ownerDocument.defaultView;

    if (window && isElementNode(node) && (isHTMLElementNode(node) || isSVGElementNode(node))) {
      if (node.shadowRoot) this.collectSVGUses(node.shadowRoot);
      if (node.parentElement && this.svgUseTargets.has(node.parentElement)) {
        this.svgUseTargets.add(node);
      }
      const clone = this.createElementClone(node);
      clone.style.transitionProperty = "none";

      const style = window.getComputedStyle(node);
      const styleBefore = window.getComputedStyle(node, ":before");
      const styleAfter = window.getComputedStyle(node, ":after");

      if (this.referenceElement === node && isHTMLElementNode(clone)) {
        this.clonedReferenceElement = clone;
      }
      if (isBodyElement(clone)) {
        createPseudoHideStyles(clone);
      }

      const counters = this.counters.parse(new CSSParsedCounterDeclaration(this.context, style));
      const before = this.resolvePseudoContent(node, clone, styleBefore, PseudoElementType.BEFORE);

      if (isCustomElement(node) || isVideoElement(node)) {
        copyStyles = true;
      }

      if (!isVideoElement(node)) {
        this.cloneChildNodes(node, clone, copyStyles);
      }

      if (before) {
        clone.insertBefore(before, clone.firstChild);
      }

      const after = this.resolvePseudoContent(node, clone, styleAfter, PseudoElementType.AFTER);
      if (after) {
        clone.appendChild(after);
      }

      this.counters.pop(counters);

      if ((this.options.copyStyles && !isIFrameElement(node)) || copyStyles) {
        copyCSSStyles(style, clone);
      } else if (isSVGElementNode(node) && isSVGElementNode(clone)) {
        const parent =
          node.parentElement && this.svgUseTargets.has(node)
            ? window.getComputedStyle(node.parentElement)
            : undefined;
        copySVGStyles(style, clone, parent);
      }

      if (node.scrollTop !== 0 || node.scrollLeft !== 0) {
        this.scrolledElements.push([clone, node.scrollLeft, node.scrollTop]);
      }

      if (
        (isTextareaElement(node) || isSelectElement(node)) &&
        (isTextareaElement(clone) || isSelectElement(clone))
      ) {
        clone.value = node.value;
      }

      return clone;
    }

    return node.cloneNode(false);
  }

  resolvePseudoContent(
    node: Element,
    clone: Element,
    style: CSSStyleDeclaration,
    pseudoElt: PseudoElementType,
  ): HTMLElement | void {
    if (!style) {
      return;
    }

    const value = style.content;
    const document = clone.ownerDocument;
    if (
      !document ||
      !value ||
      value === "normal" ||
      value === "none" ||
      value === "-moz-alt-content" ||
      style.display === "none"
    ) {
      return;
    }

    this.counters.parse(new CSSParsedCounterDeclaration(this.context, style));
    const declaration = new CSSParsedPseudoDeclaration(this.context, style);

    const anonymousReplacedElement = document.createElement("html2canvaspseudoelement");
    copyCSSStyles(style, anonymousReplacedElement);

    declaration.content.forEach((token) => {
      if (token.type === TokenType.STRING_TOKEN) {
        anonymousReplacedElement.appendChild(document.createTextNode(token.value));
      } else if (token.type === TokenType.URL_TOKEN) {
        const img = document.createElement("img");
        img.src = token.value;
        img.style.opacity = "1";
        anonymousReplacedElement.appendChild(img);
      } else if (token.type === TokenType.FUNCTION) {
        if (token.name === "attr") {
          const attr = token.values.filter(isIdentToken);
          if (attr.length) {
            anonymousReplacedElement.appendChild(
              document.createTextNode(node.getAttribute(attr[0].value) || ""),
            );
          }
        } else if (token.name === "counter") {
          const [counter, counterStyle] = token.values.filter(nonFunctionArgSeparator);
          if (counter && isIdentToken(counter)) {
            const counterState = this.counters.getCounterValue(counter.value);
            const counterType =
              counterStyle && isIdentToken(counterStyle)
                ? listStyleType.parse(this.context, counterStyle.value)
                : LIST_STYLE_TYPE.DECIMAL;

            anonymousReplacedElement.appendChild(
              document.createTextNode(createCounterText(counterState, counterType, false)),
            );
          }
        } else if (token.name === "counters") {
          const [counter, delim, counterStyle] = token.values.filter(nonFunctionArgSeparator);
          if (counter && isIdentToken(counter)) {
            const counterStates = this.counters.getCounterValues(counter.value);
            const counterType =
              counterStyle && isIdentToken(counterStyle)
                ? listStyleType.parse(this.context, counterStyle.value)
                : LIST_STYLE_TYPE.DECIMAL;
            const separator = delim && delim.type === TokenType.STRING_TOKEN ? delim.value : "";
            const text = counterStates
              .map((value) => createCounterText(value, counterType, false))
              .join(separator);

            anonymousReplacedElement.appendChild(document.createTextNode(text));
          }
        } else {
          //   console.log('FUNCTION_TOKEN', token);
        }
      } else if (token.type === TokenType.IDENT_TOKEN) {
        switch (token.value) {
          case "open-quote":
            anonymousReplacedElement.appendChild(
              document.createTextNode(getQuote(declaration.quotes, this.quoteDepth++, true)),
            );
            break;
          case "close-quote":
            anonymousReplacedElement.appendChild(
              document.createTextNode(getQuote(declaration.quotes, --this.quoteDepth, false)),
            );
            break;
          default:
            // safari doesn't parse string tokens correctly because of lack of quotes
            anonymousReplacedElement.appendChild(document.createTextNode(token.value));
        }
      }
    });

    anonymousReplacedElement.className = `${PSEUDO_HIDE_ELEMENT_CLASS_BEFORE} ${PSEUDO_HIDE_ELEMENT_CLASS_AFTER}`;
    const newClassName =
      pseudoElt === PseudoElementType.BEFORE
        ? ` ${PSEUDO_HIDE_ELEMENT_CLASS_BEFORE}`
        : ` ${PSEUDO_HIDE_ELEMENT_CLASS_AFTER}`;

    if (isSVGElementNode(clone)) {
      clone.className.baseValue += newClassName;
    } else {
      clone.className += newClassName;
    }

    return anonymousReplacedElement;
  }

  static destroy(container: HTMLIFrameElement): boolean {
    if (container.parentNode) {
      container.onload = null;
      try {
        if (container.contentWindow) container.contentWindow.onload = null;
        container.src = "about:blank";
      } catch {
        // The iframe may have become cross-origin; detach it regardless.
      }
      container.parentNode.removeChild(container);
      return true;
    }
    return false;
  }
}

enum PseudoElementType {
  BEFORE,
  AFTER,
}

const createIFrameContainer = (ownerDocument: Document, bounds: Bounds): HTMLIFrameElement => {
  const cloneIframeContainer = ownerDocument.createElement("iframe");

  cloneIframeContainer.className = "html2canvas-container";
  cloneIframeContainer.style.visibility = "hidden";
  cloneIframeContainer.style.position = "fixed";
  cloneIframeContainer.style.left = "-10000px";
  cloneIframeContainer.style.top = "0px";
  cloneIframeContainer.style.border = "0";
  cloneIframeContainer.width = bounds.width.toString();
  cloneIframeContainer.height = bounds.height.toString();
  cloneIframeContainer.style.width = `${bounds.width}px`;
  cloneIframeContainer.style.height = `${bounds.height}px`;
  cloneIframeContainer.scrolling = "no"; // ios won't scroll without it
  cloneIframeContainer.setAttribute(IGNORE_ATTRIBUTE, "true");
  ownerDocument.body.appendChild(cloneIframeContainer);

  return cloneIframeContainer;
};

const bootstrapCloneDocument = (iframe: HTMLIFrameElement, skeleton: string): Promise<Document> => {
  const url = URL.createObjectURL(new Blob([skeleton], { type: "text/html;charset=utf-8" }));
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout);
      iframe.onload = iframe.onerror = null;
      URL.revokeObjectURL(url);
    };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Timed out initializing the Trusted Types clone"));
    }, 15000);
    iframe.onload = () => {
      try {
        const doc = iframe.contentDocument;
        if (!doc?.documentElement?.hasAttribute("data-html2canvas-bootstrap")) return;
        cleanup();
        resolve(doc);
      } catch (error) {
        cleanup();
        reject(error);
      }
    };
    iframe.onerror = () => {
      cleanup();
      reject(new Error("Unable to load the Trusted Types clone document"));
    };
    iframe.src = url;
  });
};

const waitForClonedStyles = (root: HTMLElement): Promise<unknown[]> =>
  Promise.all(
    Array.from(root.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"]')).map(
      (link) =>
        new Promise<void>((resolve) => {
          if (link.disabled || !link.href || link.sheet) {
            resolve();
            return;
          }
          const done = () => {
            clearTimeout(timeout);
            link.removeEventListener("load", done);
            link.removeEventListener("error", done);
            resolve();
          };
          const timeout = setTimeout(done, 15000);
          link.addEventListener("load", done);
          link.addEventListener("error", done);
        }),
    ),
  );

export const setClonedBase = (root: HTMLElement, baseURI: string): void => {
  const head = root.querySelector("head");
  if (!head) return;
  const declaredBase = head.querySelector("base[href]");
  if (declaredBase) {
    declaredBase.setAttribute("href", baseURI);
  } else {
    const base = root.ownerDocument.createElement("base");
    base.setAttribute("href", baseURI);
    head.insertBefore(base, head.firstChild);
  }
};

const imageReady = (img: HTMLImageElement): Promise<Event | void | string> => {
  return new Promise((resolve) => {
    if (img.complete) {
      resolve();
      return;
    }
    if (!img.src) {
      resolve();
      return;
    }
    img.onload = resolve;
    img.onerror = resolve;
  });
};

const imagesReady = (document: HTMLDocument): Promise<unknown[]> => {
  return Promise.all([].slice.call(document.images, 0).map(imageReady));
};

const iframeLoader = (iframe: HTMLIFrameElement) => {
  const cloneWindow = iframe.contentWindow;
  let interval: ReturnType<typeof setInterval> | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    iframe.onload = null;
    if (cloneWindow) cloneWindow.onload = null;
    if (interval !== undefined) clearInterval(interval);
    if (timeout !== undefined) clearTimeout(timeout);
  };
  const promise = new Promise<HTMLIFrameElement>((resolve, reject) => {
    if (!cloneWindow) {
      reject(new Error("No window assigned for iframe"));
      return;
    }
    const documentClone = cloneWindow.document;
    timeout = setTimeout(() => {
      cancel();
      reject(new Error("Timed out waiting for the cloned iframe"));
    }, 30000);
    cloneWindow.onload = iframe.onload = () => {
      cloneWindow.onload = iframe.onload = null;
      interval = setInterval(() => {
        if (
          documentClone.body &&
          documentClone.body.childNodes.length > 0 &&
          documentClone.readyState === "complete"
        ) {
          cancel();
          resolve(iframe);
        }
      }, 50);
    };
  });
  return { promise, cancel };
};

const ignoredStyleProperties = [
  "all", // #2476
  "d", // #2483
  "content", // Safari shows pseudoelements if content is set
];

export const copyCSSStyles = <T extends HTMLElement | SVGElement>(
  style: CSSStyleDeclaration,
  target: T,
): T => {
  // Edge does not provide value for cssText
  for (let i = style.length - 1; i >= 0; i--) {
    const property = style.item(i);
    if (ignoredStyleProperties.indexOf(property) === -1) {
      target.style.setProperty(property, style.getPropertyValue(property));
    }
  }
  return target;
};

const restoreOwnerScroll = (ownerDocument: Document | null, x: number, y: number) => {
  if (
    ownerDocument &&
    ownerDocument.defaultView &&
    (x !== ownerDocument.defaultView.pageXOffset || y !== ownerDocument.defaultView.pageYOffset)
  ) {
    ownerDocument.defaultView.scrollTo(x, y);
  }
};

const restoreNodeScroll = ([element, x, y]: [Element, number, number]) => {
  element.scrollLeft = x;
  element.scrollTop = y;
};

const PSEUDO_BEFORE = ":before";
const PSEUDO_AFTER = ":after";
const PSEUDO_HIDE_ELEMENT_CLASS_BEFORE = "___html2canvas___pseudoelement_before";
const PSEUDO_HIDE_ELEMENT_CLASS_AFTER = "___html2canvas___pseudoelement_after";

const PSEUDO_HIDE_ELEMENT_STYLE = `{
    content: "" !important;
    display: none !important;
}`;

const createPseudoHideStyles = (body: HTMLElement) => {
  createStyles(
    body,
    `.${PSEUDO_HIDE_ELEMENT_CLASS_BEFORE}${PSEUDO_BEFORE}${PSEUDO_HIDE_ELEMENT_STYLE}
         .${PSEUDO_HIDE_ELEMENT_CLASS_AFTER}${PSEUDO_AFTER}${PSEUDO_HIDE_ELEMENT_STYLE}`,
  );
};

const createStyles = (body: HTMLElement, styles: string) => {
  const document = body.ownerDocument;
  if (document) {
    const style = document.createElement("style");
    style.textContent = styles;
    body.appendChild(style);
  }
};
