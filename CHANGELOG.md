# Changelog

This changelog records releases of `@btmuli/html2canvas`. The fork uses independent semantic versioning. Original upstream release history is preserved on the [upstream branch](https://github.com/BTMuli/html2canvas/blob/upstream/CHANGELOG.md).

## 1.0.0

Initial fork release, based on upstream html2canvas 1.4.1.

### Features

- Support CSS `filter: blur()` and `backdrop-filter: blur()` (including the WebKit-prefixed property), with isolated rendering and a software fallback.
- Support CSS Color 4 functions and color spaces, including OKLab, OKLCH, Lab, LCH and `color()`, converted to sRGB.
- Support `object-fit` and `object-position` for replaced elements, including images and canvas elements.
- Support asynchronous `onclone` callbacks and multiline inline backgrounds.

### Fixes

- Improve font parsing, text baselines, text shadows, list markers and form text rendering.
- Correct background repeat, origin, clip and raster resolution; avoid invalid background sizes.
- Improve transform and ancestor clipping order, SVG positioning, canvas drawing origin, and rendering of explicitly visible descendants.
- Preserve document base URLs and standard mode when cloning; improve Trusted Types compatibility and iframe cleanup on success and failure.
- Correct the Hebrew list counter enum and ignore non-content pseudo-elements.

### Tooling and distribution

- Migrate to pnpm, modernize TypeScript, SWC, Rollup, Jest, ESLint and the browser test toolchain.
- Unify formatting and pre-commit checks, and configure CI and npm trusted publishing.
- Preserve ES5 UMD output; use ESM as the browser entry and include TypeScript declarations.
- Verify 151 unit tests and 117 Chromium rendering tests; additionally test the fork in TeyvatGuide's character-detail share flow.
