import { cloneResourcesReady, waitForFontsReady } from "../clone-resources";

describe("clone resources", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    document.body.innerHTML = "";
    document.head.querySelectorAll("link").forEach((link) => link.remove());
    Reflect.deleteProperty(document, "fonts");
  });

  const stylesheet = () => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://example.test/style.css";
    document.head.appendChild(link);
    return link;
  };

  const pendingImage = () => {
    const image = document.createElement("img");
    Object.defineProperty(image, "complete", { value: false });
    image.src = "https://example.test/image.png";
    document.body.appendChild(image);
    return image;
  };

  it("cleans up after stylesheet errors", async () => {
    const link = stylesheet();
    const remove = jest.spyOn(link, "removeEventListener");
    const loading = cloneResourcesReady(document);
    link.dispatchEvent(new Event("error"));
    await expect(loading).resolves.toBe(true);
    expect(remove).toHaveBeenCalledWith("load", expect.any(Function));
    expect(remove).toHaveBeenCalledWith("error", expect.any(Function));
    expect(jest.getTimerCount()).toBe(0);
  });

  it("waits for a nested import even without another load event", async () => {
    const link = stylesheet();
    const child = { styleSheet: null as CSSStyleSheet | null };
    Object.defineProperty(link, "sheet", {
      value: { cssRules: [{ styleSheet: { cssRules: [child] } }] },
    });
    const settled = jest.fn();
    const loading = cloneResourcesReady(document).then(settled);
    await jest.advanceTimersByTimeAsync(100);
    expect(settled).not.toHaveBeenCalled();
    child.styleSheet = new CSSStyleSheet();
    await jest.advanceTimersByTimeAsync(100);
    await loading;
    expect(settled).toHaveBeenCalledWith(true);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("continues after stylesheet timeout and stops polling", async () => {
    stylesheet();
    const loading = cloneResourcesReady(document, { stylesheetTimeout: 100 });
    await jest.advanceTimersByTimeAsync(100);
    await expect(loading).resolves.toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("preserves image error handlers and clears the timeout", async () => {
    const image = pendingImage();
    image.onerror = jest.fn();
    const loading = cloneResourcesReady(document);
    image.dispatchEvent(new Event("error"));
    await expect(loading).resolves.toBe(true);
    expect(image.onerror).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("removes image listeners after timeout", async () => {
    const image = pendingImage();
    const remove = jest.spyOn(image, "removeEventListener");
    const loading = cloneResourcesReady(document, { imageTimeout: 10 });
    await jest.advanceTimersByTimeAsync(10);
    await expect(loading).resolves.toBe(false);
    expect(remove).toHaveBeenCalledWith("load", expect.any(Function));
    expect(remove).toHaveBeenCalledWith("error", expect.any(Function));
  });

  it("keeps waiting when imageTimeout is zero", async () => {
    const image = pendingImage();
    const settled = jest.fn();
    const loading = cloneResourcesReady(document, { imageTimeout: 0 }).then(settled);
    await jest.advanceTimersByTimeAsync(60000);
    expect(settled).not.toHaveBeenCalled();
    image.dispatchEvent(new Event("load"));
    await loading;
    expect(settled).toHaveBeenCalledWith(true);
  });

  it("cleans up stalled sheets, images and fonts on cancellation", async () => {
    const controller = new AbortController();
    const { signal } = controller;
    const image = pendingImage();
    const link = stylesheet();
    const removeImage = jest.spyOn(image, "removeEventListener");
    const removeSheet = jest.spyOn(link, "removeEventListener");
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready: new Promise<void>(() => undefined) },
    });
    const resources = cloneResourcesReady(document, { signal, imageTimeout: 0 });
    const fonts = waitForFontsReady(document, 100, undefined, signal);
    controller.abort();
    await expect(resources).rejects.toMatchObject({ name: "AbortError" });
    await expect(fonts).rejects.toMatchObject({ name: "AbortError" });
    for (const remove of [removeImage, removeSheet]) {
      expect(remove).toHaveBeenCalledWith("load", expect.any(Function));
      expect(remove).toHaveBeenCalledWith("error", expect.any(Function));
    }
    expect(jest.getTimerCount()).toBe(0);
  });

  it("uses fallback fonts on rejection", async () => {
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready: Promise.reject(new Error("failed")) },
    });
    const logger = { warn: jest.fn() };
    await expect(waitForFontsReady(document, 100, logger)).resolves.toBe(true);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("fonts failed"));
    expect(jest.getTimerCount()).toBe(0);
  });

  it("continues after a font timeout", async () => {
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready: new Promise<void>(() => undefined) },
    });
    const loading = waitForFontsReady(document, 10);
    await jest.advanceTimersByTimeAsync(10);
    await expect(loading).resolves.toBe(false);
  });
});
