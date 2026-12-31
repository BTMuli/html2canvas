# @btmuli/html2canvas

[![CI](https://github.com/BTMuli/html2canvas/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/BTMuli/html2canvas/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@btmuli/html2canvas.svg)](https://www.npmjs.com/package/@btmuli/html2canvas)

A maintained fork of [html2canvas](https://github.com/niklasvh/html2canvas), based on upstream 1.4.1 and versioned independently as `@btmuli/html2canvas`. The `upstream` branch preserves the original project history; development happens on `dev`.

html2canvas renders a DOM element into a canvas in the browser. The default renderer reconstructs the page from computed styles and layout, so results can differ from a native screenshot.

## Highlights

- [Cancel captures and track progress](docs/configuration.md#progress-and-cancellation) with `signal` and `onProgress`. Use an asynchronous [`onclone` callback](docs/configuration.md#clone-timing) to adjust the cloned document before rendering.
- [Clip and composite layers](docs/features.md#clipping-and-compositing) with basic shapes, SVG paths, multiple alpha masks, blend modes and individual 2D transforms.
- Render repeating and conic gradients, image borders, modern CSS colors and nested `color-mix()` in sRGB, linear sRGB and OKLab.
- Apply CSS `filter` and `backdrop-filter` functions in order, with a software fallback for readable canvases.
- [Render text](docs/features.md#text-rendering) with gradient fills, shadows, single-line ellipses, `-webkit-line-clamp`, tabular figures and styled underlines.
- Preserve [inline SVG styles and same-document references](docs/features.md#inline-svg-and-collapsible-content). Control bitmap sizing with `object-fit` and `object-position`, and interpolation with `image-rendering`, `imageSmoothing` and `imageSmoothingQuality`.
- Respect flex and grid paint order, [outlines, collapsed table borders and form control accents](docs/features.md#outlines-tables-and-controls).

See the [configuration guide](docs/configuration.md), [CSS support and limitations](docs/features.md) and [changelog](CHANGELOG.md) for details.

## Installation and usage

```sh
pnpm add @btmuli/html2canvas
```

```ts
import html2canvas from "@btmuli/html2canvas";

const canvas = await html2canvas(document.body, {
  scale: 2,
  useCORS: true,
  onProgress(phase, percent, durationMs) {
    console.log(phase, percent, durationMs);
  },
});
document.body.appendChild(canvas);
```

The API accepts an attached `HTMLElement` and optional configuration, and returns a `Promise<HTMLCanvasElement>`. It requires a browser DOM and Canvas API.

Bundlers resolve the ESM browser entry `dist/html2canvas.esm.js`. The UMD bundle `dist/html2canvas.js` and its minified version expose `window.html2canvas` when loaded as ordinary browser scripts. Type declarations are provided in `dist/types/index.d.ts`.

## Browser compatibility

CI runs selected rendering and capture tests in Playwright's Chromium, Firefox and WebKit. The WebKit run does not verify a specific Safari release. The UMD bundle preserves ES5 syntax, but older browsers may need a Promise polyfill and additional browser APIs. CSS support also depends on the engine's computed styles and Canvas capabilities.

- Cross-origin image access is governed by the browser. Use `useCORS` when the image server permits CORS, or configure a proxy. A tainted canvas cannot be exported.
- Very large canvases can exceed browser-dependent size or memory limits. For scrollable pages, configure the viewport and capture dimensions; reduce `scale` if necessary.
- CSS rendering is approximate. See the [supported features](docs/features.md) for known limitations.

## Development

Use Node.js 24.8.0 (the CI version) or a compatible newer version and pnpm 12.30.1.

```sh
git clone --branch dev https://github.com/BTMuli/html2canvas.git
cd html2canvas
pnpm install --frozen-lockfile
pnpm run lint
pnpm run format:check
pnpm run unittest --runInBand
pnpm run build
```

The build produces UMD, ESM, minified UMD and TypeScript declarations in `dist/`. The browser test runner and fixture list are generated in `build/`.

### Browser regressions

After building, install the Playwright browsers and run the same rendering checks as CI.

```sh
pnpm exec playwright install chromium firefox webkit
pnpm run test:browser
```

Use `pnpm run test:browser chromium` to select one engine. Set `CHROMIUM_PATH` to run a local Chromium-based browser. The suite also accepts multiple engines, for example `pnpm run test:browser firefox webkit`.

The suite checks selected reftests, clone cleanup, resource loading, progress and cancellation. It compares rendered output with the same engine's native screenshots. Exact comparisons of solid-color fixtures save both PNGs in `tmp/snapshot-diffs/` on failure. Other checks use tolerances for differences such as glyph antialiasing and report measurements in the test output.

### Local diagnostics

The following optional commands use the same `dist/html2canvas.js` bundle as the browser suite. Set `BUNDLE` to point any of them at another UMD build.

- `node scripts/css-reference-report.mjs chromium` prints pixel differences and coverage measurements at 2.5×. Substitute `firefox` or `webkit` to change engines. The report includes exploratory cases such as luminance masks and vertical writing. Use the [CSS guide](docs/features.md) to check support and the regression suite for assertions at 1× and 2.5×.
- `node scripts/benchmark-render.mjs` runs a Chromium benchmark and writes `tmp/p1-perf/results.json`. It measures request concurrency, repeated style inputs, SVG serialization, cold and warm captures and memory usage. Request counts include browser and clone loads. Page heap and browser-process working set are separate samples and exclude total GPU memory.

### Other development checks

The full Karma suite runs separately. For a locally installed Chromium browser, select the Chrome Headless launcher with `TARGET_BROWSER=Chrome_Stable` and set `CHROME_BIN` to the browser executable if needed, then run `pnpm run karma`. The tests start local fixture servers on ports 8000 and 8081.

`pnpm run prettier` formats supported source and configuration files; `pnpm run lint:fix` fixes lint violations where possible. The repository uses Husky and lint-staged for pre-commit checks. Generated files, lockfiles, test fixtures and the changelog are excluded from automatic formatting where appropriate.

## Publishing

The repository publishes `@btmuli/html2canvas` to the public npm registry. Versions follow the fork's own semantic versioning, not the upstream version number.

- [CI](.github/workflows/ci.yml) checks lint, formatting and unit tests, builds the package, verifies its entry point and packs it on pushes and pull requests targeting `dev`. Each browser job uses the same UMD build and uploads any saved pixel differences on failure.
- The [publish workflow](.github/workflows/publish.yml) runs when a stable `vMAJOR.MINOR.PATCH` tag is pushed, validates that the tag matches `package.json.version`, checks and builds the package, then publishes using npm OIDC trusted publishing.
- The npm [trusted publisher](https://docs.npmjs.com/trusted-publishers/) configuration must match GitHub owner `BTMuli`, repository `html2canvas` and workflow `publish.yml`.
- npm versions are immutable. A manually published version must not be published again through the tag-triggered workflow.

## Contributing and license

Open issues and pull requests in [this fork](https://github.com/BTMuli/html2canvas), targeting `dev`. Include reproducible rendering examples or focused regression tests where possible.

Released under the [MIT license](LICENSE). This fork builds on the work of Niklas von Hertzen and the html2canvas contributors. Portions are adapted from html2canvas-pro by yorickshan and its contributors.
