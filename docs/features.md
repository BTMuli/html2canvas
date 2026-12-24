# Supported CSS features

This list describes the computed Canvas renderer. Layout is measured from the browser; a listed property does not imply complete support for every CSS value or combination. The experimental SVG foreignObject renderer has a separate, browser-dependent rendering path.

- backdrop-filter (`blur()` only, including `-webkit-backdrop-filter`)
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
  - border-color
  - border-radius
  - border-style
  - border-width
- bottom
- box-sizing
- box-shadow
- content
- color (including modern color functions; see below)
- display
- filter (`blur()` only)
- flex
- float
- font
  - font-family
  - font-size
  - font-style
  - font-variant
  - font-weight
- height
- left
- letter-spacing
- line-break
- list-style
  - list-style-image
  - list-style-position
  - list-style-type
- margin
- max-height
- max-width
- min-height
- min-width
- object-fit
- object-position (keywords, percentages, pixel offsets and common computed calc() combinations)
- opacity
- overflow
- overflow-wrap
- padding
- paint-order
- position
- right
- text-align
- text-decoration
  - text-decoration-color
  - text-decoration-line
  - text-decoration-style (**Only supports `solid`**)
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

- **Color:** supports modern RGB/HSL syntax, Lab, LCH, OKLab, OKLCH and `color()` spaces (`srgb`, `srgb-linear`, `display-p3`, `display-p3-linear`, `a98-rgb`, `prophoto-rgb`, `rec2020`, `xyz`, `xyz-d50`, `xyz-d65`). Results are converted to 8-bit sRGB and clipped to its gamut. Browser-resolved computed colors are supported insofar as their serialized values are understood; this is not a general `color-mix()` evaluator.
- **Blur:** foreground blur uses isolated canvas layers; backdrop blur samples already-painted content, clips to the panel border shape and leaves its foreground sharp. Browsers without Canvas 2D filters use an approximate pixel-based fallback for readable canvases. Tainted canvases may remain unblurred in the fallback. Complex backdrop roots, clipped or transformed backdrop boundaries, and non-uniform transforms may differ from native browser rendering.
- **Object fit:** supports `fill`, `contain`, `cover`, `none` and `scale-down` for replaced elements with intrinsic dimensions.
- **Backgrounds:** tiled images preserve their intrinsic raster detail at the requested scale; unsupported CSS gradient functions are still not rendered.

## Unsupported CSS properties

Examples of unsupported CSS properties and functions:

- [background-blend-mode](https://github.com/niklasvh/html2canvas/issues/966)
- [border-image](https://github.com/niklasvh/html2canvas/issues/1287)
- [box-decoration-break](https://github.com/niklasvh/html2canvas/issues/552)
- [filter functions other than `blur()`](https://github.com/niklasvh/html2canvas/issues/493)
- [font-variant-ligatures](https://github.com/niklasvh/html2canvas/pull/1085)
- [mix-blend-mode](https://github.com/niklasvh/html2canvas/issues/580)
- [repeating-linear-gradient()](https://github.com/niklasvh/html2canvas/issues/1162)
- [writing-mode](https://github.com/niklasvh/html2canvas/issues/1258)
- [zoom](https://github.com/niklasvh/html2canvas/issues/732)
