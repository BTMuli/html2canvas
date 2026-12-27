import { throwIfAborted } from "./core/abort";
import { Bounds, parseBounds, parseDocumentSize } from "./css/layout/bounds";
import { COLORS, isTransparent, parseColor } from "./css/types/color";
import {
  CloneConfigurations,
  CloneOptions,
  DocumentCloner,
  WindowOptions,
} from "./dom/document-cloner";
import { isBodyElement, isHTMLElement, parseTree } from "./dom/node-parser";
import { CacheStorage } from "./core/cache-storage";
import {
  CanvasRenderer,
  RenderConfigurations,
  RenderOptions,
} from "./render/canvas/canvas-renderer";
import { ForeignObjectRenderer } from "./render/canvas/foreignobject-renderer";
import { Context, ContextOptions } from "./core/context";

export type ProgressPhase = "clone" | "parse" | "layout" | "render";

export type Options = CloneOptions &
  WindowOptions &
  RenderOptions &
  ContextOptions & {
    /** Milliseconds since the previous milestone. Callback failures are logged. */
    onProgress?: (phase: ProgressPhase, progress: number, durationMs: number) => void;
    backgroundColor: string | null;
    foreignObjectRendering: boolean;
    removeContainer?: boolean;
  };

const html2canvas = (
  element: HTMLElement,
  options: Partial<Options> = {},
): Promise<HTMLCanvasElement> => {
  return renderElement(element, options);
};

export default html2canvas;

if (typeof window !== "undefined") {
  CacheStorage.setContext(window);
}

const renderElement = async (
  element: HTMLElement,
  opts: Partial<Options>,
): Promise<HTMLCanvasElement> => {
  if (!element || typeof element !== "object") {
    return Promise.reject("Invalid element provided as first argument");
  }
  const { signal, onProgress } = opts;
  throwIfAborted(signal);
  const ownerDocument = element.ownerDocument;

  if (!ownerDocument) {
    throw new Error(`Element is not attached to a Document`);
  }

  const defaultView = ownerDocument.defaultView;

  if (!defaultView) {
    throw new Error(`Document is not attached to a Window`);
  }

  const resourceOptions = {
    allowTaint: opts.allowTaint ?? false,
    imageTimeout: opts.imageTimeout ?? 15000,
    proxy: opts.proxy,
    useCORS: opts.useCORS ?? false,
  };

  const contextOptions = {
    logging: opts.logging ?? true,
    signal,
    cache: opts.cache,
    ...resourceOptions,
  };

  const windowOptions = {
    windowWidth: opts.windowWidth ?? defaultView.innerWidth,
    windowHeight: opts.windowHeight ?? defaultView.innerHeight,
    scrollX: opts.scrollX ?? defaultView.pageXOffset,
    scrollY: opts.scrollY ?? defaultView.pageYOffset,
  };

  const windowBounds = new Bounds(
    windowOptions.scrollX,
    windowOptions.scrollY,
    windowOptions.windowWidth,
    windowOptions.windowHeight,
  );

  const context = new Context(contextOptions, windowBounds);

  let lastTime = context.logger.getTime();
  const progress = (phase: ProgressPhase, percent: number) => {
    throwIfAborted(signal);
    if (!onProgress) return;
    const now = context.logger.getTime();
    const duration = Math.max(0, now - lastTime);
    lastTime = now;
    const failed = (error: unknown) => context.logger.error("onProgress callback failed", error);
    try {
      Promise.resolve(onProgress(phase, percent, duration)).catch(failed);
    } catch (error) {
      failed(error);
    }
    if (percent < 100) throwIfAborted(signal);
  };

  const foreignObjectRendering = opts.foreignObjectRendering ?? false;

  const cloneOptions: CloneConfigurations = {
    allowTaint: opts.allowTaint ?? false,
    onclone: opts.onclone,
    ignoreElements: opts.ignoreElements,
    inlineImages: foreignObjectRendering,
    copyStyles: foreignObjectRendering,
    removeContainer: opts.removeContainer ?? true,
    imageTimeout: resourceOptions.imageTimeout,
  };

  context.logger.debug(
    `Starting document clone with size ${windowBounds.width}x${
      windowBounds.height
    } scrolled to ${-windowBounds.left},${-windowBounds.top}`,
  );

  progress("clone", 10);
  const documentCloner = new DocumentCloner(context, element, cloneOptions);
  const clonedElement = documentCloner.clonedReferenceElement;
  if (!clonedElement) {
    return Promise.reject(`Unable to find element in cloned iframe`);
  }

  const container = await documentCloner.toIFrame(ownerDocument, windowBounds);

  let canvas: HTMLCanvasElement;
  try {
    progress("clone", 30);
    const { width, height, left, top } =
      isBodyElement(clonedElement) || isHTMLElement(clonedElement)
        ? parseDocumentSize(clonedElement.ownerDocument)
        : parseBounds(context, clonedElement);

    const backgroundColor = parseBackgroundColor(context, clonedElement, opts.backgroundColor);

    const renderOptions: RenderConfigurations = {
      canvas: opts.canvas,
      imageSmoothing: opts.imageSmoothing,
      imageSmoothingQuality: opts.imageSmoothingQuality,
      backgroundColor,
      scale: opts.scale ?? defaultView.devicePixelRatio ?? 1,
      x: (opts.x ?? 0) + left,
      y: (opts.y ?? 0) + top,
      width: opts.width ?? Math.ceil(width),
      height: opts.height ?? Math.ceil(height),
    };

    if (foreignObjectRendering) {
      progress("layout", 60);
      context.logger.debug(`Document cloned, using foreign object rendering`);
      const renderer = new ForeignObjectRenderer(context, renderOptions);
      canvas = await renderer.render(clonedElement);
    } else {
      context.logger.debug(
        `Document cloned, element located at ${left},${top} with size ${width}x${height} using computed rendering`,
      );

      context.logger.debug(`Starting DOM parsing`);
      const root = parseTree(context, clonedElement);
      progress("parse", 50);

      if (
        backgroundColor === root.styles.backgroundColor &&
        !root.styles.hasFilters() &&
        !root.styles.backgroundBlendMode.some((mode) => mode !== "source-over") &&
        !root.styles.maskImage.length
      ) {
        root.styles.backgroundColor = COLORS.TRANSPARENT;
      }

      context.logger.debug(
        `Starting renderer for element at ${renderOptions.x},${renderOptions.y} with size ${renderOptions.width}x${renderOptions.height}`,
      );

      progress("layout", 60);
      const renderer = new CanvasRenderer(context, renderOptions);
      canvas = await renderer.render(root);
    }

    progress("render", 90);
  } finally {
    if (opts.removeContainer ?? true) {
      if (!DocumentCloner.destroy(container)) {
        context.logger.error(`Cannot detach cloned iframe as it is not in the DOM anymore`);
      }
    }
  }
  context.logger.debug(`Finished rendering`);
  progress("render", 100);
  return canvas;
};

// Unlike CSS declarations, the backgroundColor option has not gone through computed style.
// Resolve variables, currentColor and browser-specific interpolation on the clone only.
const resolveBackgroundMix = (element: HTMLElement, value: string): string => {
  if (!/^\s*color-mix\(/i.test(value)) return value;
  const probe = element.ownerDocument.createElement("span");
  probe.style.cssText =
    "all: initial !important; display: none !important; color: inherit !important";
  probe.style.setProperty("background-color", value, "important");
  if (!probe.style.backgroundColor) return value;
  element.appendChild(probe);
  try {
    return getComputedStyle(probe).backgroundColor || value;
  } finally {
    probe.remove();
  }
};

const parseBackgroundColor = (
  context: Context,
  element: HTMLElement,
  backgroundColorOverride?: string | null,
) => {
  const ownerDocument = element.ownerDocument;
  // http://www.w3.org/TR/css3-background/#special-backgrounds
  const documentBackgroundColor = ownerDocument.documentElement
    ? parseColor(context, getComputedStyle(ownerDocument.documentElement).backgroundColor as string)
    : COLORS.TRANSPARENT;
  const bodyBackgroundColor = ownerDocument.body
    ? parseColor(context, getComputedStyle(ownerDocument.body).backgroundColor as string)
    : COLORS.TRANSPARENT;

  const defaultBackgroundColor =
    typeof backgroundColorOverride === "string"
      ? parseColor(context, resolveBackgroundMix(element, backgroundColorOverride))
      : backgroundColorOverride === null
        ? COLORS.TRANSPARENT
        : 0xffffffff;

  return element === ownerDocument.documentElement
    ? isTransparent(documentBackgroundColor)
      ? isTransparent(bodyBackgroundColor)
        ? defaultBackgroundColor
        : bodyBackgroundColor
      : documentBackgroundColor
    : defaultBackgroundColor;
};
