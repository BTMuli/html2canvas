# Supported CSS features

This guide covers the default Canvas renderer in `@btmuli/html2canvas`. The renderer measures layout in the browser and supports a subset of CSS values and combinations. The experimental [`foreignObjectRendering` option](configuration.md) uses a separate, browser-dependent rendering path.

## Property index

- accent-color (checked, enabled checkboxes and radio buttons)
- backdrop-filter (including `-webkit-backdrop-filter`, see supported functions below)
- background
  - background-blend-mode
  - background-clip (including `text` for in-flow glyphs)
  - background-color
  - background-image
    - url()
    - linear-gradient()
    - radial-gradient()
    - conic-gradient()
    - repeating-linear-gradient(), repeating-radial-gradient(), repeating-conic-gradient()
  - background-origin
  - background-position
  - background-repeat
  - background-size
- border
  - border-collapse (`collapse` and `separate`)
  - border-color
  - border-image (URLs and gradients)
  - border-radius
  - border-style
  - border-width
- bottom
- box-sizing
- box-shadow
- clip-path (including `-webkit-clip-path`, see shapes below)
- content
- color (including modern color functions; see below)
- direction (including right-to-left text)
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
- grid
- height
- image-rendering (see bitmap interpolation below)
- isolation (`isolate` creates a stacking context)
- left
- letter-spacing
- line-break
- line-height
- `-webkit-line-clamp` (horizontal text with `-webkit-box-orient: vertical`)
- list-style
  - list-style-image
  - list-style-position
  - list-style-type
- margin
- mask-image (alpha masks, including `-webkit-mask-image`)
- mask-position, mask-size and mask-repeat
- mix-blend-mode
- max-height
- max-width
- min-height
- min-width
- object-fit
- object-position (keywords, percentages, pixel offsets and common computed calc() combinations)
- opacity
- order (flex and grid items)
- outline (solid, double, dashed and dotted, with `auto` approximated as solid)
- outline-offset
- overflow
- overflow-wrap
- padding
- paint-order
- position
- right
- rotate (individual 2D rotation)
- scale (individual 2D scaling)
- text-align
- text-decoration
  - text-decoration-color
  - text-decoration-line
  - text-decoration-style (`solid`, `double`, `dotted`, `dashed` and `wavy`)
  - text-decoration-thickness
- text-overflow (horizontal single-line `ellipsis`)
- text-shadow
- text-transform
- text-underline-offset
- text-underline-position (`under`)
- top
- transform (**Limited support**)
- transform-origin
- translate (individual 2D translation)
- visibility
- white-space
- width
- `-webkit-text-fill-color`
- `-webkit-text-stroke`
- word-break
- word-spacing
- word-wrap
- z-index

## Inline SVG and collapsible content

Inline SVG images can use symbols from a sibling SVG in the same document. The default renderer copies referenced definitions, including nested `<use>`, gradients, filters and clip paths, into the serialized image. It preserves instance colors and measures the viewport without replacing percentage dimensions on the mounted clone. External sprite files are outside this support.

Closed `<details>` keep their first direct `<summary>` and the container's pseudo-elements. On engines exposing `::details-content`, the renderer also checks whether the page explicitly keeps the content visible.

## Text rendering

For a single horizontal line, `text-overflow: ellipsis` supports both left-to-right and right-to-left text. To truncate a paragraph after two lines, use the WebKit box properties together.

```css
.summary {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
```

The renderer adds an ellipsis only when more text follows the last visible line. It shortens text in the cloned document at grapheme or inline-box boundaries. Vertical writing, nested blocks, floats and positioned children can fall back to clipping. See the [line clamp examples](../tests/reftests/line-clamp.html).

**Tabular figures.** With `font-variant-numeric: tabular-nums`, the renderer requests the font's OpenType tabular digits when setting the canvas font. If the browser or font lacks support, digits retain their default widths.

**Font metrics and fallback glyphs.** When a fallback font changes the measured height of a text run, the renderer checks the baseline using the actual text. This improves vertical alignment in centered labels that mix scripts. If a webfont fails to load or [times out during cloning](configuration.md#clone-timing), the capture can still use a fallback font.

**Text decorations.** The renderer accepts lengths and percentages for `text-decoration-thickness` and `text-underline-offset`. It treats `from-font` thickness as `auto` because Canvas does not expose the font's underline metrics.

## Clipping and compositing

**Clipping.** Supported `clip-path` shapes clip the element, its descendants and pseudo-elements.

- `inset()` accepts one to four offsets and optional `round` radii. For example, `inset(10% 4px round 12px / 6px)` uses elliptical corners. An empty inset such as `inset(50%)` hides the entire subtree.
- `polygon()` supports the `nonzero` and `evenodd` fill rules.
- `circle()` and `ellipse()` accept lengths, percentages, `closest-side` and `farthest-side`. A percentage circle radius uses the normalized diagonal of the reference box.
- `rect()` takes top, right, bottom and left coordinates. `xywh()` takes the origin and dimensions. Both allow rounded corners.
- `path()` accepts SVG path data with an optional winding rule. Without SVG string support in `Path2D` or Canvas `getTransform()`, the renderer ignores the path and preserves other clips.

The basic shapes accept pixels, percentages, zero and additive `calc()` expressions such as `calc(100% - 15px)`. The reference box defaults to `border-box` and can also be `padding-box` or `content-box`. External SVG clip references are ignored.

**Masks.** URL images and gradients can be combined as alpha layers. Positions, sizes and repeat modes follow each layer's list entry, with shorter lists repeated. The renderer supports `repeat`, `repeat-x`, `repeat-y` and `no-repeat`. It adds the layers and applies the combined alpha once to the filtered subtree. Both origin and clip use the border box. Luminance masks, SVG mask references and other composite operations are unsupported. An intermediate `none` preserves the layer index and contributes no alpha, which can differ from Firefox.

**Blending.** Background layers blend in an isolated group. An element with `mix-blend-mode` blends its composited subtree with the backdrop. Group opacity and `isolation: isolate` keep descendant blends inside the group. Only CSS modes with equivalent Canvas blend operations are supported.

**Gradient text.** `background-clip: text` uses an alpha mask of the element's text and in-flow, untransformed descendants. Use transparent `color` or `-webkit-text-fill-color` to reveal the background. Transparent glyphs can still cast a `text-shadow`. Canvas glyph edges and shadow coverage may differ from the browser.

**Gradients and borders.** Repeating gradients use the distance between their first and last color stops. Very dense repeats that would require more than 16,384 stops use the last color, as do conic gradients without Canvas `createConicGradient()`. Border images use nine slices with optional center fill, widths, outsets and per-axis repetition. When a repeat needs separate draw calls, the renderer stretches the slice above 4,096 tiles.

**2D transforms.** The renderer combines `translate`, `rotate`, `scale` and the `transform` list in that order around one `transform-origin`. Percentage offsets and sums of pixels and percentages in `calc()` use the untransformed border box. Scaling can be nonuniform or negative. Individual three-dimensional transforms are unsupported. See the [combined rendering examples](../tests/reftests/composited-css.html).

**Bitmap interpolation.** Where the browser exposes `pixelated` or `crisp-edges` in computed styles, the renderer disables smoothing for that element. Explicit `smooth` enables it. For `auto`, [imageSmoothing and imageSmoothingQuality](configuration.md) control the Canvas defaults. These settings also apply to bitmap backgrounds, repeated patterns and same-origin iframe content. The browser determines the quality of interpolation.

**Flex and grid.** Direct in-flow items paint in CSS `order`, with document order breaking ties. A non-auto `z-index` creates a stacking context even on static items. The renderer checks how the current browser paints reordered layers at equal stack levels. List counters retain document order.

## Outlines, tables and controls

**Outlines.** Positive `outline-offset` leaves a gap outside the border. Negative values move the outline inward. The renderer approximates `auto` with a solid line. A `double` outline also renders as solid if it is thinner than 3 CSS pixels. Rounded outlines require Canvas `roundRect()`. When capturing the outlined element directly, [expand the capture area](configuration.md#capturing-an-outer-outline) to include the outer stroke.

**Tables.** With `border-collapse: collapse`, the renderer resolves each shared edge once, including segments along cells with `rowspan` or `colspan`. A `hidden` border suppresses the segment. Otherwise, width, line style, box type and document order determine which border wins. Complex intersections and independently positioned or transformed rows can differ from native tables. See the [table and tabular figures examples](../tests/reftests/collapsed-tabular.html).

**Form controls.** An explicit `accent-color` colors the fill of a checked checkbox or the ring and dot of a selected radio button. Disabled controls, unchecked controls and `accent-color: auto` use the renderer's default colors.

## Colors, filters and images

- **Color:** supports modern RGB/HSL syntax, Lab, LCH, OKLab, OKLCH and `color()` spaces (`srgb`, `srgb-linear`, `display-p3`, `display-p3-linear`, `a98-rgb`, `prophoto-rgb`, `rec2020`, `xyz`, `xyz-d50`, `xyz-d65`). Results are converted to 8-bit sRGB and clipped to its gamut.
- **Color mixing:** the parser handles two-color `color-mix()` expressions in `srgb`, `srgb-linear` and `oklab`, including nested mixes, percentage weights and premultiplied alpha. For example, `color-mix(in srgb, red 30%, transparent)` preserves red at 30% opacity. CSS declarations use the browser's computed styles. A `color-mix()` passed as the `backgroundColor` option is resolved in the cloned element's context first. Custom properties, `currentColor`, calculated weights and other interpolation methods require browser support and a supported computed color format.
- **Filters:** `filter` and `backdrop-filter` support `blur()`, `brightness()`, `contrast()`, `drop-shadow()`, `grayscale()`, `hue-rotate()`, `invert()`, `opacity()`, `saturate()` and `sepia()` in declaration order. Foreground filters operate on the composited element and its descendants. Backdrop filters sample already-painted content and clip it to the panel border shape. When native Canvas filters are unavailable, the renderer approximates the effects in 8-bit sRGB on readable canvases and leaves tainted layers unfiltered. Complex backdrop roots, transformed boundaries and non-uniform scaling may differ from browser rendering.
- **Object fit:** supports `fill`, `contain`, `cover`, `none` and `scale-down` for replaced elements with intrinsic dimensions.
- **Backgrounds:** tiled images preserve their intrinsic raster detail at the requested scale; unsupported CSS gradient functions are still not rendered.

## Unsupported CSS properties

Examples of unsupported CSS properties and functions:

- [box-decoration-break](https://github.com/niklasvh/html2canvas/issues/552)
- SVG filter references via `url()` in CSS filter lists
- [font-variant-ligatures](https://github.com/niklasvh/html2canvas/pull/1085)
- [writing-mode](https://github.com/niklasvh/html2canvas/issues/1258)
- [zoom](https://github.com/niklasvh/html2canvas/issues/732)
