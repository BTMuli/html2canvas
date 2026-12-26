# Changelog

This changelog records releases of `@btmuli/html2canvas`. The fork uses independent semantic versioning. Original upstream release history is preserved on the [upstream branch](https://github.com/BTMuli/html2canvas/blob/upstream/CHANGELOG.md).

## 1.1.0

### Features

- Render single-line `text-overflow: ellipsis` and multi-line `-webkit-line-clamp` for horizontal text.
- Preserve `font-variant-numeric: tabular-nums` when the browser and font support tabular figures.
- Resolve shared edges in tables with `border-collapse: collapse`, including spanning cells and hidden borders.
- Create a stacking context for `isolation: isolate` and preserve the paint order of descendants with negative `z-index`.
- Apply a single linear or radial `mask-image` gradient to the element and its descendants together.
- Paint `outline` with positive or negative `outline-offset`.
- Clip elements and descendants with `clip-path: polygon()` or `inset()`, including rounded insets.
- Compose the individual 2D `rotate` property with `transform` around the specified `transform-origin`.
- Apply `accent-color` to checked, enabled checkboxes and radio buttons.
- Evaluate nested `color-mix()` expressions in sRGB, linear sRGB and OKLab.
- Apply `filter` and `backdrop-filter` functions in declaration order, including color adjustments and drop shadows.

### Fixes

- Respect text decoration styles, line thickness and underline offsets.
- Correct box shadows at high capture scales and around rounded corners.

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
