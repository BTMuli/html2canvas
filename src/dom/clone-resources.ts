import { waitWithAbort } from "../core/abort";

type Stylesheet = HTMLLinkElement | HTMLStyleElement;

type ResourceLogger = {
  warn: (message: string) => void;
};

type CloneResourceOptions = {
  logger?: ResourceLogger;
  signal?: AbortSignal;
  stylesheetTimeout?: number;
  imageTimeout?: number;
};

const DEFAULT_RESOURCE_TIMEOUT_MS = 15000;
const RESOURCE_POLL_MS = 50;
const MAX_IMPORT_DEPTH = 32;

const importsReady = (sheet: CSSStyleSheet, depth: number = 0): boolean => {
  if (depth > MAX_IMPORT_DEPTH) return true;
  try {
    for (let i = 0; i < sheet.cssRules.length; i++) {
      const rule = sheet.cssRules[i];
      if (rule && "styleSheet" in rule) {
        const imported = (rule as CSSImportRule).styleSheet;
        if (!imported || !importsReady(imported, depth + 1)) return false;
      }
    }
  } catch {
    // Cross-origin stylesheets can expose neither their rules nor imports.
    // The browser remains responsible for deciding whether the sheet is usable.
  }
  return true;
};

const sheetReady = (element: Stylesheet): boolean => {
  const sheet = element.sheet;
  return sheet !== null && importsReady(sheet);
};

const needsStylesheet = (link: HTMLLinkElement): boolean => {
  if (link.disabled || !link.getAttribute("href")) return false;
  const relations = link.rel.toLowerCase().split(/\s+/);
  return (
    relations.indexOf("stylesheet") !== -1 &&
    relations.indexOf("alternate") === -1 &&
    !sheetReady(link)
  );
};

// A timeout is distinct from a completed (possibly failed) request: a
// pending request can still block the iframe's own load event.
const waitForLoads = <T extends Element>(
  pending: Set<T>,
  timeoutMs: number,
  onTimeout: (element: T) => void,
  signal?: AbortSignal,
  ready?: (element: T) => boolean,
): Promise<boolean> => {
  if (!pending.size) return Promise.resolve(true);
  let cancel: () => void;
  const work = new Promise<boolean>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let poll: ReturnType<typeof setInterval> | undefined;

    const remove = (element: T): void => {
      element.removeEventListener("load", loaded);
      element.removeEventListener("error", loaded);
      pending.delete(element);
    };

    const finish = (completed: boolean): void => {
      if (timer !== undefined) clearTimeout(timer);
      if (poll !== undefined) clearInterval(poll);
      pending.forEach(remove);
      resolve(completed);
    };

    cancel = () => finish(false);
    const loaded = (event: Event): void => {
      remove(event.currentTarget as T);
      if (!pending.size) finish(true);
    };

    pending.forEach((element) => {
      element.addEventListener("load", loaded);
      element.addEventListener("error", loaded);
    });
    // Nested imports can finish without a load event on the parent style.
    if (ready) {
      poll = setInterval(() => {
        pending.forEach((element) => {
          if (ready(element)) remove(element);
        });
        if (!pending.size) finish(true);
      }, RESOURCE_POLL_MS);
    }
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        pending.forEach(onTimeout);
        finish(false);
      }, timeoutMs);
    }
  });
  return waitWithAbort(work, signal, () => cancel());
};

// A cloned srcdoc iframe can still report a complete about:blank document
// when its parent finishes loading. Wait only for eagerly loaded inline frames.
const inlineFrameReady = (frame: HTMLIFrameElement): boolean => {
  const doc = frame.contentDocument;
  return !doc || (doc.URL === "about:srcdoc" && doc.readyState === "complete");
};

const collectResources = (
  doc: Document,
): {
  stylesheets: Set<Stylesheet>;
  images: Set<HTMLImageElement>;
  frames: Set<HTMLIFrameElement>;
} => {
  const stylesheets = new Set<Stylesheet>();
  const images = new Set<HTMLImageElement>();
  const frames = new Set<HTMLIFrameElement>();

  const collect = (root: Document | ShadowRoot): void => {
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node as Element;
      if (element.shadowRoot) collect(element.shadowRoot);
      switch (element.tagName) {
        case "LINK": {
          const link = element as HTMLLinkElement;
          if (needsStylesheet(link)) stylesheets.add(link);
          break;
        }
        case "STYLE": {
          const style = element as HTMLStyleElement;
          if (/@import\b/i.test(style.textContent ?? "") && !sheetReady(style)) {
            stylesheets.add(style);
          }
          break;
        }
        case "IFRAME": {
          const frame = element as HTMLIFrameElement;
          if (frame.srcdoc && frame.loading !== "lazy" && !inlineFrameReady(frame))
            frames.add(frame);
          break;
        }
        case "IMG": {
          const image = element as HTMLImageElement;
          if (!image.complete && (image.src || image.srcset || image.currentSrc)) images.add(image);
          break;
        }
      }
    }
  };

  collect(doc);
  return { stylesheets, images, frames };
};

/**
 * Wait for resources adopted into the cloned document to settle.
 * @param doc - The adopted cloned document.
 * @param options - Resource timeout and diagnostic options.
 * @returns False when a resource exceeded its grace period.
 */
export const cloneResourcesReady = (
  doc: Document,
  options: CloneResourceOptions = {},
): Promise<boolean> => {
  const {
    logger,
    stylesheetTimeout = DEFAULT_RESOURCE_TIMEOUT_MS,
    imageTimeout = DEFAULT_RESOURCE_TIMEOUT_MS,
  } = options;
  const { stylesheets, images, frames } = collectResources(doc);
  const stylesReady = waitForLoads(
    stylesheets,
    stylesheetTimeout,
    (element) => {
      const source = element.tagName === "LINK" ? (element as HTMLLinkElement).href : "@import";
      logger?.warn(`Stylesheet ${source} did not finish loading within ${stylesheetTimeout}ms`);
    },
    options.signal,
    sheetReady,
  );
  const imagesReady = waitForLoads(
    images,
    imageTimeout,
    () => {
      logger?.warn(`Cloned image did not finish loading within ${imageTimeout}ms`);
    },
    options.signal,
  );
  const framesReady = waitForLoads(
    frames,
    DEFAULT_RESOURCE_TIMEOUT_MS,
    () => {
      logger?.warn("Cloned srcdoc iframe did not finish loading");
    },
    options.signal,
    inlineFrameReady,
  );
  return Promise.all([stylesReady, imagesReady, framesReady]).then((results) =>
    results.every(Boolean),
  );
};

/**
 * Wait for cloned webfonts while allowing failed or stuck font loads to fall back.
 * @param doc - The adopted cloned document.
 * @param timeoutMs - Maximum wait, or zero to wait without a timeout.
 * @param logger - Optional diagnostic logger.
 * @param signal - Stops waiting and releases the timeout on cancellation.
 * @returns False when fonts exceeded their grace period.
 */
export const waitForFontsReady = (
  doc: Document,
  timeoutMs: number = DEFAULT_RESOURCE_TIMEOUT_MS,
  logger?: ResourceLogger,
  signal?: AbortSignal,
): Promise<boolean> => {
  const ready = doc.fonts?.ready;
  if (!ready) return Promise.resolve(true);
  let cancel: () => void;
  const work = new Promise<boolean>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (completed: boolean): void => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeout(timer);
      resolve(completed);
    };
    cancel = () => finish(false);
    ready.then(
      () => finish(true),
      () => {
        if (!settled)
          logger?.warn("Cloned document fonts failed to load, continuing with fallback fonts");
        finish(true);
      },
    );
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        logger?.warn(`Cloned document fonts did not finish loading within ${timeoutMs}ms`);
        finish(false);
      }, timeoutMs);
    }
  });
  return waitWithAbort(work, signal, () => cancel());
};
