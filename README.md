# @btmuli/html2canvas

[![CI](https://github.com/BTMuli/html2canvas/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/BTMuli/html2canvas/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@btmuli/html2canvas.svg)](https://www.npmjs.com/package/@btmuli/html2canvas)

A maintained fork of [html2canvas](https://github.com/niklasvh/html2canvas), based on upstream 1.4.1 and versioned independently as `@btmuli/html2canvas`. The `upstream` branch preserves the original project history; development happens on `dev`.

html2canvas renders a DOM element into a canvas in the browser. It is not a native screenshot API: the default renderer reconstructs the page from its computed styles and layout, so results can differ from the browser's own rendering.

## Highlights

These highlights describe the `dev` branch and may include features that are still awaiting release.

- Ordered CSS `filter` and `backdrop-filter` functions, including color adjustments, blur and drop shadows, with a software fallback for readable canvases.
- [Clipping and compositing](docs/features.md#clipping-and-compositing) with basic shapes, SVG paths, layered alpha masks, blend modes and individual 2D transforms.
- [Text rendering](docs/features.md#text-rendering) with single-line ellipses, `-webkit-line-clamp`, `tabular-nums` and styled underlines.
- [Outlines, tables and controls](docs/features.md#outlines-tables-and-controls) with positive and negative `outline-offset`, collapsed borders and `accent-color` for checkboxes and radio buttons.
- Modern CSS colors and nested `color-mix()` in sRGB, linear sRGB and OKLab, image `object-fit` and `object-position`, improved background painting, font metrics, SVG positioning and clipping.
- Async `onclone`, safer clone cleanup and improved Trusted Types compatibility.
- ES5-compatible UMD bundles, an ESM browser entry and TypeScript declarations.

See [configuration](docs/configuration.md), [CSS support and limitations](docs/features.md) and [fork changelog](CHANGELOG.md).

## Installation and usage

To try unreleased changes, [build the fork locally](#development). To install the published package from npm, run the following command.

```sh
pnpm add @btmuli/html2canvas
```

```ts
import html2canvas from "@btmuli/html2canvas";

const canvas = await html2canvas(document.body, {
  scale: 2,
  useCORS: true,
});
document.body.appendChild(canvas);
```

The API accepts an attached HTMLElement and optional configuration, and returns a `Promise<HTMLCanvasElement>`. It requires a browser DOM and Canvas API; it is not a Node.js screenshot renderer.

Bundlers resolve the ESM browser entry `dist/html2canvas.esm.js`. The UMD bundle `dist/html2canvas.js` and its minified version expose `window.html2canvas` when loaded as ordinary browser scripts. Type declarations are provided in `dist/types/index.d.ts`.

## Browser compatibility

The fork is verified with Chromium-based browsers, including Edge. ES5 syntax is preserved for the UMD bundle, but that alone does not guarantee compatibility with legacy browsers or every CSS feature. Safari and Internet Explorer were not independently verified for the initial fork release. Older environments may require a Promise polyfill and additional browser API support.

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

After building, run the same browser checks as CI with Playwright:

```sh
pnpm exec playwright install chromium firefox webkit
pnpm run test:browser
```

Use `pnpm run test:browser chromium` to select one engine. The suite runs selected reftest assertions, compares solid-color fixtures against native screenshots from that engine, and checks clone lifecycle behavior. Failed native comparisons save both images in `tmp/snapshot-diffs/`. Set `BUNDLE` to compare a different UMD build or `CHROMIUM_PATH` to run a local Chromium-based browser.

Run `node scripts/css-reference-report.mjs chromium` after building to compare fixed CSS fixtures against native screenshots at 2.5×. Use `firefox` or `webkit` to change engines and `BUNDLE` to select another build. The report includes exploratory cases for unsupported features. The browser regression suite checks the supported subset at 1× and 2.5×.

Run `node scripts/benchmark-render.mjs` for an optional local Chromium benchmark. It saves request concurrency, repeated style inputs, SVG serialization times, cold and warm captures and sampled memory in `tmp/p1-perf/results.json`. Set `BUNDLE` to measure another build. Page heap and browser-process working set are separate samples and exclude total GPU memory.

The full Karma suite runs separately. For a locally installed Chromium browser, select the Chrome Headless launcher with `TARGET_BROWSER=Chrome_Stable` and set `CHROME_BIN` to the browser executable if needed, then run `pnpm run karma`. The tests start local fixture servers on ports 8000 and 8081.

`pnpm run prettier` formats supported source and configuration files; `pnpm run lint:fix` fixes lint violations where possible. The repository uses Husky and lint-staged for pre-commit checks. Generated files, lockfiles, test fixtures and the changelog are excluded from automatic formatting where appropriate.

## Publishing

The repository publishes `@btmuli/html2canvas` to the public npm registry. Versions follow the fork's own semantic versioning, not the upstream version number.

- `ci.yml` checks lint, formatting, unit tests, builds and packs the package on pushes and pull requests targeting `dev`.
- `publish.yml` runs when a stable `vMAJOR.MINOR.PATCH` tag is pushed, validates that the tag matches `package.json.version`, checks and builds the package, then publishes using npm OIDC trusted publishing.
- For the first manual publication, the maintainer must have access to the `@btmuli` npm scope and complete any npm authentication required. Configure a [trusted publisher](https://docs.npmjs.com/trusted-publishers/) for GitHub owner `BTMuli`, repository `html2canvas`, workflow `publish.yml` before relying on automated releases.
- npm versions are immutable. A manually published version must not be published again through the tag-triggered workflow.

## Contributing and license

Open issues and pull requests in [this fork](https://github.com/BTMuli/html2canvas), targeting `dev`. Include reproducible rendering examples or focused regression tests where possible.

Released under the [MIT license](LICENSE). The original project and copyright belong to Niklas von Hertzen and the html2canvas contributors.
