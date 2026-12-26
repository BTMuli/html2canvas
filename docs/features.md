# Supported CSS features

This list describes the computed Canvas renderer. Layout is measured from the browser; a listed property does not imply complete support for every CSS value or combination. The experimental SVG foreignObject renderer has a separate, browser-dependent rendering path.

- accent-color (checked, enabled checkboxes and radio buttons)
- backdrop-filter (including `-webkit-backdrop-filter`, see supported functions below)
- background
  - background-clip (**Does not support `text`**)
  - background-color
  - background-image
    - url()
    - linear-gradient()
    - radial-gradient()
  - background-origin
  - background-position
  - background-size
- border
  - border-collapse (`collapse` and `separate`)
  - border-color
  - border-radius
  - border-style
  - border-width
- bottom
- box-sizing
- box-shadow
- clip-path (including `-webkit-clip-path`, limited to `polygon()` and `inset()`)
- content
- color (including modern color functions; see below)
- display
- filter (see supported functions below)
- flex
- float
- font
  - font-family
  - font-size
  - font-style
  - font-variant
  - font-variant-numeric (including `tabular-nums` on supporting browsers and fonts)
  - font-weight
- height
- isolation (`isolate` creates a stacking context)
- left
- letter-spacing
- line-break
- -webkit-line-clamp (horizontal, vertically oriented WebKit boxes)
- list-style
  - list-style-image
  - list-style-position
  - list-style-type
- margin
- mask-image (single linear or radial alpha gradient, including `-webkit-mask-image`)
- max-height
- max-width
- min-height
- min-width
- object-fit
- object-position (keywords, percentages, pixel offsets and common computed calc() combinations)
- opacity
- outline (solid, double, dashed and dotted, with `auto` approximated as solid)
- outline-offset
- overflow
- overflow-wrap
- padding
- paint-order
- position
- right
- rotate (individual 2D rotation)
- text-align
- text-decoration
  - text-decoration-color
  - text-decoration-line
  - text-decoration-style (**Only supports `solid`**)
- text-overflow (horizontal single-line `ellipsis`)
- text-shadow
- text-transform
- top
- transform (**Limited support**)
- visibility
- white-space
- width
- webkit-text-stroke
- word-break
- word-spacing
- word-wrap
- z-index

## Modern rendering details

- **Text overflow:** horizontal `text-overflow: ellipsis` supports single-line left-to-right and right-to-left text. For `-webkit-line-clamp`, the renderer measures the last visible line and reserves space for an ellipsis only when more lines follow. Both paths shorten the cloned document at grapheme or inline-box boundaries. Vertical writing and complex layouts with nested blocks, floats or positioned children fall back to clipping.
- **Tabular figures:** the renderer sets the canvas's numeric font variant while resolving its font. Chromium uses the font's OpenType features for the actual glyphs and advances. Engines that ignore this style on canvas use their default digits.
- **Collapsed borders:** shared table edges are resolved along the browser's cell grid, including spanning cells, competing widths, line styles and hidden edges. Complex intersections and independently positioned or transformed rows can differ from native tables.
- **Masks:** a single gradient uses the border box and masks the filtered element and its descendants together. Image URLs, multiple layers, luminance masks and custom mask sizing, positioning or repetition are outside this implementation.
- **Inset clipping:** `inset()` accepts one to four offsets and optional `round` radii, including separate horizontal and vertical radii. An empty inset such as `inset(50%)` hides the entire subtree.

- **Polygon clipping:** `polygon()` clips the element and its descendants, including pseudo-elements. Both `nonzero` and `evenodd` fill rules are supported. Both shapes accept computed pixels, percentages, zero and additive `calc()` expressions such as `calc(100% - 15px)`. The reference box defaults to `border-box` and can also be `padding-box` or `content-box`. Other shapes and SVG clip references are ignored.
- **Color:** supports modern RGB/HSL syntax, Lab, LCH, OKLab, OKLCH and `color()` spaces (`srgb`, `srgb-linear`, `display-p3`, `display-p3-linear`, `a98-rgb`, `prophoto-rgb`, `rec2020`, `xyz`, `xyz-d50`, `xyz-d65`). Results are converted to 8-bit sRGB and clipped to its gamut.
- **Color mixing:** the parser handles two-color `color-mix()` expressions in `srgb`, `srgb-linear` and `oklab`, including nested mixes, percentage weights and premultiplied alpha. For example, `color-mix(in srgb, red 30%, transparent)` preserves red at 30% opacity. CSS declarations use the browser's computed styles. A `color-mix()` passed as the `backgroundColor` option is resolved in the cloned element's context first. Custom properties, `currentColor`, calculated weights and other interpolation methods require browser support and a supported computed color format.
- **Filters:** `filter` and `backdrop-filter` support `blur()`, `brightness()`, `contrast()`, `drop-shadow()`, `grayscale()`, `hue-rotate()`, `invert()`, `opacity()`, `saturate()` and `sepia()` in declaration order. Foreground filters operate on the composited element and its descendants. Backdrop filters sample already-painted content and clip it to the panel border shape. When native Canvas filters are unavailable, the renderer approximates the effects in 8-bit sRGB on readable canvases and leaves tainted layers unfiltered. Complex backdrop roots, transformed boundaries and non-uniform scaling may differ from browser rendering.
- **Object fit:** supports `fill`, `contain`, `cover`, `none` and `scale-down` for replaced elements with intrinsic dimensions.
- **Backgrounds:** tiled images preserve their intrinsic raster detail at the requested scale; unsupported CSS gradient functions are still not rendered.

## Unsupported CSS properties

Examples of unsupported CSS properties and functions:

- [background-blend-mode](https://github.com/niklasvh/html2canvas/issues/966)
- [border-image](https://github.com/niklasvh/html2canvas/issues/1287)
- [box-decoration-break](https://github.com/niklasvh/html2canvas/issues/552)
- SVG filter references via `url()` in CSS filter lists
- [font-variant-ligatures](https://github.com/niklasvh/html2canvas/pull/1085)
- [mix-blend-mode](https://github.com/niklasvh/html2canvas/issues/580)
- [repeating-linear-gradient()](https://github.com/niklasvh/html2canvas/issues/1162)
- [writing-mode](https://github.com/niklasvh/html2canvas/issues/1258)
- [zoom](https://github.com/niklasvh/html2canvas/issues/732)
