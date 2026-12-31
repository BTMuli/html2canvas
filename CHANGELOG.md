# Changelog

This changelog records releases of `@btmuli/html2canvas`. The fork uses independent semantic versioning. Original upstream release history is preserved on the [upstream branch](https://github.com/BTMuli/html2canvas/blob/upstream/CHANGELOG.md).

## 1.2.0

### Features

- Cancel a capture with an `AbortSignal` passed as `signal`. The capture promise rejects with `AbortError`.
- Track capture milestones with `onProgress(phase, percent, durationMs)`. The callback reports elapsed time since the previous milestone. TypeScript users can import the `ProgressPhase` type.
- Control bitmap interpolation with `imageSmoothing` and `imageSmoothingQuality`. Explicit CSS `image-rendering` values such as `pixelated` take precedence.
- Compose individual 2D `translate` and `scale` properties with `rotate` and `transform` around a shared origin.
- Extend `clip-path` to `circle()`, `ellipse()`, `rect()`, `xywh()` and SVG path data in `path()`.
- Render conic gradients and repeating linear, radial and conic gradients.
- Combine URL images and gradients into multiple alpha mask layers with per-layer positioning, sizing and repetition.
- Draw nine-slice `border-image` borders from images and gradients, including center fill, outsets and independent repeat modes on each axis.
- Support `background-blend-mode` and `mix-blend-mode`. Apply group opacity once to overlapping descendants and keep blends inside isolated groups.
- Clip backgrounds to glyphs with `background-clip: text`, honor `-webkit-text-fill-color` and paint text shadows separately.

### Fixes

- Align text baselines in centered labels, accounting for changes in line metrics when a fallback font supplies some glyphs.
- Measure single-line ellipses using the element's language and preserve the start edge of overflowing text across browsers.
- Preserve inherited styles and same-document references in inline SVGs, including nested `<use>` elements, gradients, filters and clip paths. Correct transformed SVG positioning without changing percentage dimensions on the clone.
- Keep the first direct `<summary>` visible in closed `<details>` and skip hidden content. Respect explicit visibility overrides where the browser exposes `::details-content`.
- Respect CSS `order` and stacking levels for flex and grid items, including static items with a non-auto `z-index`.
- Wait for cloned stylesheets, images, non-lazy `srcdoc` frames and fonts before `onclone`. Restore scroll positions after layout and preserve changes the callback makes to individual scroll containers.
- Apply `imageTimeout` to stalled images in the clone and release image timers and event handlers when loading settles.
- Render same-origin iframe content at the requested capture scale and preserve bitmap smoothing settings.

### Testing and tooling

- Run Playwright regressions in Chromium, Firefox and WebKit in CI. Compare selected captures with each engine's own screenshots and check clone cleanup, cancellation and progress events.
- Add a CSS comparison report and a Chromium benchmark for resource loading, repeated styles, SVG serialization, capture times and memory usage.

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
