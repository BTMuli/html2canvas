// Compare against the same browser's DOM, independently of historical canvas snapshots.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { chromium, firefox, webkit } from "playwright";
import { PNG } from "pngjs";
import { checkComposition } from "./composition-regressions.mjs";
import { checkShapesAndMasks } from "./shape-mask-regressions.mjs";
import { checkGradients } from "./gradient-regressions.mjs";
import { checkProgress } from "./progress-regressions.mjs";
import { checkTransforms } from "./transform-regressions.mjs";
import { checkImages } from "./image-regressions.mjs";
import { checkOrder } from "./order-regressions.mjs";
import { checkCloneResources } from "./clone-regressions.mjs";

const drivers = { chromium, firefox, webkit };
const requested = process.argv.slice(2);
const bundle = await readFile(process.env.BUNDLE || "dist/html2canvas.js");
const origin = "https://reftest.invalid";
const reftests = [
  "text-overflow-ellipsis",
  "line-clamp",
  "clip-path-polygon-composition",
  "integration/filter-pixels",
];

const details = (attrs) => `<details ${attrs}><summary></summary><div></div></details>`;
const sprite = (defs) =>
  `<svg width="0" height="0" style="position:absolute"><defs>${defs}</defs></svg>`;
const icon = (content) => `<svg width="100%" height="40">${content}</svg>`;
const pixels = {
  "details-closed": details(""),
  "details-open": details("open"),
  "details-css":
    "<style>details::details-content{content-visibility:visible}</style>" + details(""),
  "svg-local": icon(`<defs><rect id="tile" width="40" height="40"/></defs>
    <use href="#tile" fill="blue"/><use href="#tile" x="60" fill="red"/>`),
  "svg-shared":
    sprite(
      `<symbol id="tile" viewBox="0 0 40 40"><rect width="40" height="40" fill="currentColor"/></symbol>`,
    ) +
    icon(
      `<use href="#tile" width="40" height="40" color="blue"/><use xlink:href="#tile" x="60" width="40" height="40" color="red"/>`,
    ),
  "svg-nested":
    sprite(`<g id="outer"><use href="#inner"/></g>
    <g id="inner"><rect width="40" height="40"/><rect x="60" width="40" height="40" fill="red"/></g>`) +
    icon('<use href="#outer" fill="blue"/>'),
  "svg-gradient":
    sprite(`<linearGradient id="paint"><stop stop-color="blue"/><stop offset="1" stop-color="blue"/></linearGradient>
    <symbol id="tile" viewBox="0 0 40 40"><rect width="40" height="40" fill="url(#paint)"/></symbol>`) +
    icon('<use href="#tile" width="40" height="40"/>'),
  "svg-clip":
    sprite(`<clipPath id="cut"><rect width="40" height="40"/></clipPath>`) +
    icon('<rect width="100" height="40" fill="blue" clip-path="url(#cut)"/>'),
  "svg-stroke":
    sprite('<path id="line" d="M0 20H40" stroke-width="8"/>') +
    icon('<use href="#line" stroke="blue"/><use href="#line" x="60" stroke="red"/>'),
  "svg-transformed": `<style>.badge{margin-left:4px;transform:translateX(16px);filter:invert(1)}.badge rect{fill:blue}</style>
    <svg class="badge" width="40" height="40"><rect width="40" height="40"/></svg>`,
  "svg-filter":
    sprite('<filter id="red"><feFlood flood-color="red"/></filter>') +
    icon('<rect width="100" height="40" filter="url(#red)"/>'),
};

async function checkPixels(page, engine, id, markup) {
  await page.setContent(`<!doctype html><style>
    body{margin:0} #target{width:100px;height:40px;background:white} svg{display:block}
    summary{list-style:none;height:20px;background:blue} summary::-webkit-details-marker{display:none}
    details div{height:20px;background:red}
    </style><div id="target">${markup}</div>`);
  await page.addScriptTag({ content: bundle.toString() });
  const reference = await page.screenshot({ clip: { x: 0, y: 0, width: 100, height: 40 } });
  const data = await page.evaluate(async () => {
    const result = await html2canvas(document.querySelector("#target"), {
      scale: devicePixelRatio,
      logging: false,
    });
    return result.toDataURL().split(",")[1];
  });
  const actual = Buffer.from(data, "base64");
  const a = PNG.sync.read(reference),
    b = PNG.sync.read(actual);
  // All boundaries are integer-aligned solid colors, so even alpha must match exactly.
  if (a.width === b.width && a.height === b.height && a.data.equals(b.data)) return;
  const dir = "tmp/snapshot-diffs";
  await mkdir(dir, { recursive: true });
  const key = `${dir}/${engine}-${id}`;
  await writeFile(key + "-native.png", reference);
  await writeFile(key + "-canvas.png", actual);
  assert.deepEqual([b.width, b.height], [a.width, a.height], "Unexpected canvas size");
  let different = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (a.data.readUInt32BE(i) !== b.data.readUInt32BE(i)) different++;
  }
  assert.fail(`${different} differing pixels (see ${key}-*.png)`);
}

for (const engine of requested.length ? requested : Object.keys(drivers)) {
  assert.ok(Object.hasOwn(drivers, engine), `Unknown browser: ${engine}`);
  describe(engine, { timeout: 180000 }, () => {
    let browser;
    before(async () => {
      browser = await drivers[engine].launch(
        engine === "chromium" && process.env.CHROMIUM_PATH
          ? { executablePath: process.env.CHROMIUM_PATH }
          : {},
      );
      console.log(engine, browser.version());
    });
    after(async () => await browser?.close());

    function check(name, run, deviceScaleFactor = 1) {
      it(name, { timeout: 45000 }, async (t) => {
        const page = await browser.newPage({
          viewport: { width: 800, height: 600 },
          deviceScaleFactor,
        });
        t.after(() => page.close());
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await run(page);
        assert.deepEqual(errors, [], "Uncaught page errors");
      });
    }

    for (const scale of [1, 2.5]) {
      check(
        `text baseline in centered labels at ${scale}x`,
        async (page) => {
          await page.setContent(`<!doctype html><style>
            body { margin: 0; background: white; color: black }
            #target { width: 200px; font: 12px/20px Arial, sans-serif }
            span { display: flex; justify-content: center; align-items: center; height: 20px }
          </style><div id="target"><span>Gallery 123</span><span>风之歌与花之名 ABC</span></div>`);
          await page.addScriptTag({ content: bundle.toString() });
          const native = await page.screenshot({ clip: { x: 0, y: 0, width: 200, height: 40 } });
          const data = await page.evaluate(async () => {
            const canvas = await html2canvas(document.querySelector("#target"), {
              scale: devicePixelRatio,
              logging: false,
            });
            return canvas.toDataURL().split(",")[1];
          });
          const expected = PNG.sync.read(native);
          const actual = PNG.sync.read(Buffer.from(data, "base64"));
          // Compare vertical ink centers per line so antialiasing differences are harmless.
          function center({ width, height, data }, line) {
            let sum = 0;
            let weight = 0;
            for (let y = (line * height) / 2; y < ((line + 1) * height) / 2; y++) {
              for (let x = 0; x < width; x++) {
                const ink = 255 - data[(y * width + x) * 4];
                sum += y * ink;
                weight += ink;
              }
            }
            assert.ok(weight > 0, "Expected visible text");
            return sum / weight;
          }
          for (const line of [0, 1]) {
            const delta = (center(actual, line) - center(expected, line)) / scale;
            assert.ok(Math.abs(delta) < 0.5, `Line ${line} shifted by ${delta} CSS pixels`);
          }
        },
        scale,
      );
    }

    checkComposition(check, bundle);
    checkGradients(check, bundle);
    checkShapesAndMasks(check, bundle);
    checkProgress(check, bundle);
    checkTransforms(check, checkPixels, engine);
    checkImages(check, bundle);
    checkOrder(check, checkPixels, engine);
    for (const fixture of reftests) {
      check(fixture, async (page) => {
        const body = await readFile(`tests/reftests/${fixture}.html`);
        // Serve the public bundle in place of the interactive test.js bootstrap.
        await page.route(origin + "/tests/test.js", (route) =>
          route.fulfill({ contentType: "application/javascript", body: bundle }),
        );
        const url = `${origin}/tests/reftests/${fixture}.html`;
        await page.route(url, (route) =>
          route.fulfill({ contentType: "text/html; charset=utf-8", body }),
        );
        await page.goto(url);
        await page.evaluate(async () => {
          await document.fonts.ready;
          const canvas = await html2canvas(window.forceElement, {
            logging: false,
            ...window.h2cOptions,
          });
          await window.h2cAssert(canvas);
        });
      });
    }

    for (const [id, markup] of Object.entries(pixels)) {
      check(id, (page) => checkPixels(page, engine, id, markup));
    }
    check(
      "details-closed-2.5x",
      (page) => checkPixels(page, engine, "details-closed-2.5x", pixels["details-closed"]),
      2.5,
    );
    check("shared symbol colors at 2.5x", async (page) => {
      await page.setContent(`<!doctype html><style>body{margin:0}svg{display:block}</style>
        <div style="width:100px;height:40px">${pixels["svg-shared"]}</div>`);
      await page.addScriptTag({ content: bundle.toString() });
      const samples = await page.evaluate(async () => {
        const canvas = await html2canvas(document.querySelector("div"), {
          scale: 2.5,
          logging: false,
        });
        const ctx = canvas.getContext("2d");
        return [
          canvas.width,
          canvas.height,
          ...[50, 125, 200].map((x) => Array.from(ctx.getImageData(x, 50, 1, 1).data)),
        ];
      });
      assert.deepEqual(samples, [
        250,
        100,
        [0, 0, 255, 255],
        [255, 255, 255, 255],
        [255, 0, 0, 255],
      ]);
    });

    check("retained SVG layout", async (page) => {
      await page.setContent(`<!doctype html><style>#target{width:100px;display:flex}svg{position:relative;left:2px}</style>
        <div id="target"><svg width="40%" height="40"></svg><svg width="60%" height="40"></svg></div>`);
      await page.addScriptTag({ content: bundle.toString() });
      const result = await page.evaluate(async () => {
        let clone;
        const snapshot = (root) =>
          Array.from(root.children, (svg) => [
            svg.getAttribute("width"),
            svg.getAttribute("height"),
            svg.style.position,
            svg.getBoundingClientRect().left,
          ]);
        const target = document.querySelector("#target");
        let before;
        await html2canvas(target, {
          removeContainer: false,
          logging: false,
          onclone(_, node) {
            clone = node;
            before = snapshot(node);
          },
        });
        return { before, after: snapshot(clone), source: snapshot(target) };
      });
      assert.deepEqual(result.after, result.before);
      assert.equal(result.source[0][0], "40%");
    });

    check("onclone height and iframe ownership", async (page) => {
      await page.setContent('<div style="width:100px;height:40px"></div>');
      await page.addScriptTag({ content: bundle.toString() });
      const sizes = await page.evaluate(async () => {
        const target = document.querySelector("div");
        const results = [];
        for (const asyncClone of [false, true]) {
          const opts = {
            scale: 2.5,
            logging: false,
            onclone() {
              const resize = () => {
                opts.height = 48;
              };
              return asyncClone ? Promise.resolve().then(resize) : resize();
            },
          };
          const canvas = await html2canvas(target, opts);
          results.push([canvas.width, canvas.height, document.querySelectorAll("iframe").length]);
        }
        for (const removeContainer of [true, false]) {
          try {
            await html2canvas(target, {
              logging: false,
              removeContainer,
              async onclone() {
                throw new Error("clone failed");
              },
            });
            throw new Error("Missing rejection");
          } catch (error) {
            if (error.message !== "clone failed") throw error;
          }
          results.push(document.querySelectorAll("iframe").length);
        }
        return results;
      });
      assert.deepEqual(sizes, [[250, 120, 0], [250, 120, 0], 0, 1]);
    });

    checkCloneResources(check, engine, origin, bundle);
  });
}
