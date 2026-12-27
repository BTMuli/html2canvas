import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import process from "node:process";
import { chromium } from "playwright";

const bundlePath = process.env.BUNDLE || "dist/html2canvas.js";
const bundle = await readFile(bundlePath);
const image = await readFile("tests/assets/image.jpg");
const rounds = Number(process.env.ROUNDS || 4);
const coldRuns = Math.max(3, Number(process.env.COLD_RUNS || 3));
const imageCount = Number(process.env.IMAGE_COUNT || 24);
const svgSizes = [1, 8, 32, 128];
const browserServer = await chromium.launchServer({ args: ["--enable-precise-memory-info"] });
const browser = await chromium.connect(browserServer.wsEndpoint());

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const readBrowserWorkingSet = (pid) => {
  if (process.platform === "win32") {
    const text = execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        `$p=Get-Process -Id ${pid} -ErrorAction SilentlyContinue; if ($p) { $p.WorkingSet64 }`,
      ],
      { encoding: "utf8" },
    ).trim();
    return text ? Number(text) : null;
  }
  try {
    const text = execFileSync(
      "sh",
      ["-c", `awk '/VmRSS:/ {print $2 * 1024}' /proc/${pid}/status`],
      { encoding: "utf8" },
    ).trim();
    return text ? Number(text) : null;
  } catch {
    return null;
  }
};

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};

const percentile = (values, fraction) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
};

const maxOrNull = (values) => (values.length ? Math.max(...values) : null);

const createPage = async () => {
  const page = await browser.newPage({
    viewport: { width: 1000, height: 800 },
    deviceScaleFactor: 1,
  });
  const resource = { active: 0, maxActive: 0, requests: 0, completed: 0 };
  await page.route("https://bench.invalid/pixel*", async (route) => {
    resource.requests++;
    resource.active++;
    resource.maxActive = Math.max(resource.maxActive, resource.active);
    await sleep(25);
    await route.fulfill({
      status: 200,
      headers: { "Cache-Control": "no-store", "Content-Type": "image/jpeg" },
      body: image,
    });
    resource.active--;
    resource.completed++;
  });
  return { page, resource };
};

const loadBundle = async (page, markup) => {
  await page.setContent(
    `<!doctype html><style>body{margin:0}#target{width:400px;min-height:100px;background:white}img{display:block;width:24px;height:24px}</style>${markup}`,
  );
  await page.addScriptTag({ content: bundle.toString() });
};

const installInstrumentation = async (page) =>
  page.evaluate(() => {
    const state = {
      serializeMs: [],
      imageConstructs: 0,
      imageSrcSets: 0,
      cssInputs: [],
    };
    const serializer = XMLSerializer.prototype.serializeToString;
    XMLSerializer.prototype.serializeToString = function (...args) {
      const started = performance.now();
      try {
        return serializer.apply(this, args);
      } finally {
        state.serializeMs.push(performance.now() - started);
      }
    };

    const nativeImage = window.Image;
    const InstrumentedImage = function (...args) {
      state.imageConstructs++;
      return Reflect.construct(nativeImage, args, new.target || InstrumentedImage);
    };
    InstrumentedImage.prototype = nativeImage.prototype;
    Object.setPrototypeOf(InstrumentedImage, nativeImage);
    window.Image = InstrumentedImage;
    const srcDescriptor = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
    if (srcDescriptor?.set && srcDescriptor.get) {
      Object.defineProperty(HTMLImageElement.prototype, "src", {
        configurable: true,
        enumerable: srcDescriptor.enumerable,
        get: srcDescriptor.get,
        set(value) {
          state.imageSrcSets++;
          srcDescriptor.set.call(this, value);
        },
      });
    }

    const nativeGetComputedStyle = window.getComputedStyle.bind(window);
    const cssProperties = [
      "display",
      "position",
      "zIndex",
      "color",
      "backgroundColor",
      "fontSize",
      "lineHeight",
      "marginTop",
      "marginRight",
      "marginBottom",
      "marginLeft",
      "paddingTop",
      "paddingRight",
      "paddingBottom",
      "paddingLeft",
      "width",
      "height",
    ];
    window.getComputedStyle = (element, pseudoElement) => {
      const style = nativeGetComputedStyle(element, pseudoElement);
      if (!pseudoElement && element.ownerDocument !== document && element.closest("#target")) {
        state.cssInputs.push(
          cssProperties.map((property) => `${property}:${style[property]}`).join("|"),
        );
      }
      return style;
    };
    window.__h2cBenchmark = state;
  });

const render = async (page, scale = 1) =>
  page.evaluate(async (renderScale) => {
    const target = document.querySelector("#target");
    const state = window.__h2cBenchmark;
    state.serializeMs.length = 0;
    state.imageConstructs = 0;
    state.imageSrcSets = 0;
    state.cssInputs.length = 0;
    const started = performance.now();
    let cloneMs = null;
    const heapSamples = [];
    const sampleHeap = () => {
      const value = performance.memory?.usedJSHeapSize;
      if (typeof value === "number") heapSamples.push(value);
    };
    sampleHeap();
    const timer = setInterval(sampleHeap, 1);
    let canvas;
    try {
      canvas = await html2canvas(target, {
        logging: false,
        scale: renderScale,
        allowTaint: true,
        onclone() {
          cloneMs = performance.now() - started;
        },
      });
    } finally {
      clearInterval(timer);
      sampleHeap();
    }
    const cssUniqueInputs = new Set(state.cssInputs).size;
    return {
      totalMs: performance.now() - started,
      cloneMs,
      width: canvas.width,
      height: canvas.height,
      heapBytes: heapSamples.length ? heapSamples[heapSamples.length - 1] : null,
      heapPeakBytes: heapSamples.length ? Math.max(...heapSamples) : null,
      heapSampleCount: heapSamples.length,
      serializer: {
        count: state.serializeMs.length,
        totalMs: state.serializeMs.reduce((sum, value) => sum + value, 0),
        maxMs: state.serializeMs.length ? Math.max(...state.serializeMs) : 0,
      },
      imageInstrumentation: {
        constructs: state.imageConstructs,
        srcSets: state.imageSrcSets,
      },
      cssInstrumentation: {
        inputs: state.cssInputs.length,
        uniqueInputs: cssUniqueInputs,
        duplicateInputRatio: state.cssInputs.length
          ? 1 - cssUniqueInputs / state.cssInputs.length
          : 0,
      },
    };
  }, scale);

const runResourceCase = async (duplicate) => {
  const { page, resource } = await createPage();
  const source = duplicate
    ? Array.from({ length: imageCount }, () => "https://bench.invalid/pixel?id=shared")
    : Array.from({ length: imageCount }, (_, index) => `https://bench.invalid/pixel?id=${index}`);
  const started = performance.now();
  await loadBundle(
    page,
    `<div id="target">${source.map((src) => `<img src="${src}" alt="">`).join("")}</div>`,
  );
  await installInstrumentation(page);
  const result = await render(page);
  await page.close();
  return {
    duplicate,
    imageCount,
    requests: resource.requests,
    completed: resource.completed,
    maxInFlight: resource.maxActive,
    elapsedMs: performance.now() - started,
    result,
    imageInstrumentation: result.imageInstrumentation,
  };
};

const createSvg = (uses) => {
  const items = Array.from(
    { length: uses },
    (_, index) => `<use href="#tile" x="${(index % 16) * 25}" y="${Math.floor(index / 16) * 25}"/>`,
  ).join("");
  const height = Math.max(40, Math.ceil(uses / 16) * 25);
  return `<div id="target"><svg width="400" height="${height}"><defs><symbol id="tile" viewBox="0 0 20 20"><rect width="20" height="20" fill="url(#paint)"/></symbol><linearGradient id="paint"><stop stop-color="blue"/><stop offset="1" stop-color="red"/></linearGradient></defs>${items}</svg></div>`;
};

const runSvgCase = async (uses) => {
  const cold = [];
  for (let index = 0; index < coldRuns; index++) {
    const { page } = await createPage();
    await loadBundle(page, createSvg(uses));
    await installInstrumentation(page);
    const value = await render(page, 2.5);
    cold.push({
      ...value,
      browserWorkingSetBytes: readBrowserWorkingSet(browserServer.process().pid),
    });
    await page.close();
  }

  const { page } = await createPage();
  await loadBundle(page, createSvg(uses));
  await installInstrumentation(page);
  await render(page, 2.5); // Warm up the new page before collecting repeated captures.
  const warm = [];
  const warmBrowserMemory = [];
  for (let index = 0; index < rounds; index++) {
    warm.push(await render(page, 2.5));
    warmBrowserMemory.push(readBrowserWorkingSet(browserServer.process().pid));
  }
  await page.close();
  return {
    uses,
    coldRuns: cold.length,
    coldMedianMs: median(cold.map(({ totalMs }) => totalMs)),
    cold,
    coldPeakHeapBytes: maxOrNull(cold.map(({ heapPeakBytes }) => heapPeakBytes).filter(Boolean)),
    warmMedianMs: median(warm.map(({ totalMs }) => totalMs)),
    warmP95Ms: percentile(
      warm.map(({ totalMs }) => totalMs),
      0.95,
    ),
    warm,
    warmPeakHeapBytes: maxOrNull(warm.map(({ heapPeakBytes }) => heapPeakBytes).filter(Boolean)),
    warmBrowserMemory,
  };
};

const runContinuousCase = async (scale) => {
  const { page } = await createPage();
  await loadBundle(
    page,
    `<div id="target"><svg width="400" height="200"><defs><symbol id="tile"><rect width="20" height="20" fill="blue"/></symbol></defs>${Array.from({ length: 128 }, (_, index) => `<use href="#tile" x="${(index % 16) * 25}" y="${Math.floor(index / 16) * 25}"/>`).join("")}</svg></div>`,
  );
  await installInstrumentation(page);
  const values = [];
  const browserMemory = [];
  for (let index = 0; index < rounds + 1; index++) {
    values.push(await render(page, scale));
    browserMemory.push(readBrowserWorkingSet(browserServer.process().pid));
  }
  await page.close();
  const availableMemory = browserMemory.filter((value) => value !== null);
  return {
    scale,
    values,
    medianMs: median(values.map(({ totalMs }) => totalMs)),
    peakPageHeapBytes: maxOrNull(values.map(({ heapPeakBytes }) => heapPeakBytes).filter(Boolean)),
    peakBrowserWorkingSetBytes: availableMemory.length ? Math.max(...availableMemory) : null,
    browserMemory,
  };
};

const createCssFixture = () => {
  const cards = Array.from(
    { length: 64 },
    (_, index) =>
      `<div class="card${index % 4 === 0 ? " variant" : ""}">Repeated CSS input ${index}</div>`,
  ).join("");
  return `<style>.card{display:block;width:380px;height:20px;margin:1px 2px;padding:2px 3px;color:rgb(20,30,40);background:rgb(240,240,240);font-size:12px;line-height:16px}.variant{color:rgb(40,50,60);background:rgb(220,220,220)}</style><div id="target">${cards}</div>`;
};

const runCssParseCase = async () => {
  const { page } = await createPage();
  await loadBundle(page, createCssFixture());
  await installInstrumentation(page);
  const result = await render(page);
  await page.close();
  return {
    elements: 64,
    result,
    cssInstrumentation: result.cssInstrumentation,
  };
};

try {
  const resourceConcurrency = await runResourceCase(false);
  const duplicateResourceRequests = await runResourceCase(true);
  duplicateResourceRequests.requestReductionVsUnique =
    1 - duplicateResourceRequests.requests / resourceConcurrency.requests;
  const result = {
    bundle: { path: bundlePath, bytes: bundle.length },
    environment: { node: process.version, platform: process.platform, browser: browser.version() },
    resourceConcurrency,
    duplicateResourceRequests,
    cacheMeasurementNote:
      "Request counts combine browser loading and html2canvas clone loading. The reduction compares repeated URLs with unique URLs and is not an internal Cache hit counter.",
    libraryImageDeduplication: {
      uniqueUrlCase: resourceConcurrency.imageInstrumentation,
      repeatedUrlCase: duplicateResourceRequests.imageInstrumentation,
      note: "Image constructor and src setter counts are measured in the calling page and exclude requests issued by the cloned iframe. They include any one-time feature probes, so compare the unique and repeated cases rather than treating either count as a pure resource count.",
    },
    cssParseCache: {
      implemented: false,
      measurement: await runCssParseCase(),
      note: "CSSParsedDeclaration is instantiated per parsed element. The repository has no cross-element CSS declaration parse cache, so duplicate input ratio is reported instead of cache hits.",
    },
    svgSerialization: [],
    continuousScreenshots: [],
  };
  for (const uses of svgSizes) result.svgSerialization.push(await runSvgCase(uses));
  result.continuousScreenshots.push(await runContinuousCase(1));
  result.continuousScreenshots.push(await runContinuousCase(2.5));
  await mkdir("tmp/p1-perf", { recursive: true });
  await writeFile("tmp/p1-perf/results.json", JSON.stringify(result, null, 2) + "\n");
  assert.equal(resourceConcurrency.completed, resourceConcurrency.requests);
  assert.equal(duplicateResourceRequests.completed, duplicateResourceRequests.requests);
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
  await browserServer.close();
}
