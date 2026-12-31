# Configuration

`html2canvas(element, options?)` accepts the following options. All dimensions and offsets are in CSS pixels unless otherwise noted.

| Option                   | Default                            | Description                                                                                                                                                                      |
| ------------------------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `allowTaint`             | `false`                            | Allow cross-origin resources to taint the canvas. Tainted canvases cannot be exported or read.                                                                                   |
| `backgroundColor`        | `#ffffff`                          | Default canvas background; set to `null` for a transparent fallback. When rendering the document root, the document or body background takes precedence if it is nontransparent. |
| `cache`                  | New internal cache                 | Advanced option: reuse a compatible internal resource cache.                                                                                                                     |
| `canvas`                 | New canvas                         | Supply an existing HTMLCanvasElement. The computed Canvas renderer leaves its bitmap dimensions unchanged.                                                                       |
| `foreignObjectRendering` | `false`                            | Use the experimental SVG foreignObject renderer instead of the computed Canvas renderer. Browser support and rendering behavior vary.                                            |
| `ignoreElements`         | None                               | Predicate returning `true` for elements excluded from cloning.                                                                                                                   |
| `imageSmoothing`         | Canvas default                     | Canvas interpolation override when CSS `image-rendering` is `auto`.                                                                                                              |
| `imageSmoothingQuality`  | Canvas default                     | Canvas 2D interpolation hint: `"low"`, `"medium"` or `"high"` when supported.                                                                                                    |
| `imageTimeout`           | `15000`                            | Image loading timeout in milliseconds; `0` disables the timeout.                                                                                                                 |
| `logging`                | `true`                             | Enable diagnostic logging.                                                                                                                                                       |
| `onclone`                | None                               | Callback receiving the cloned document and element. It may return void or a promise, which is awaited before rendering. Changes do not affect the original document.             |
| `onProgress`             | None                               | Receive the phase, percentage and milliseconds since the previous milestone. See [progress and cancellation](#progress-and-cancellation).                                        |
| `proxy`                  | None                               | Proxy URL for cross-origin image loading (see [example proxy](https://github.com/niklasvh/html2canvas-proxy-nodejs)).                                                            |
| `removeContainer`        | `true`                             | Remove the cloned iframe after rendering, including after failures. Set to `false` to retain it for debugging.                                                                   |
| `scale`                  | `window.devicePixelRatio` (or `1`) | Output pixel density. Increasing it increases canvas size and memory usage.                                                                                                      |
| `useCORS`                | `false`                            | Attempt CORS image loading when the image server permits it.                                                                                                                     |
| `width`                  | Element width                      | Logical capture width. The document root or body uses document dimensions.                                                                                                       |
| `height`                 | Element height                     | Logical capture height. The document root or body uses document dimensions.                                                                                                      |
| `x`                      | `0`                                | Horizontal crop offset relative to the capture origin.                                                                                                                           |
| `y`                      | `0`                                | Vertical crop offset relative to the capture origin.                                                                                                                             |
| `signal`                 | None                               | An AbortSignal for this capture. Cancellation rejects with an AbortError.                                                                                                        |
| `scrollX`                | `window.pageXOffset`               | Horizontal scroll position of the cloned window.                                                                                                                                 |
| `scrollY`                | `window.pageYOffset`               | Vertical scroll position of the cloned window.                                                                                                                                   |
| `windowWidth`            | `window.innerWidth`                | Cloned viewport width; can affect media queries and layout.                                                                                                                      |
| `windowHeight`           | `window.innerHeight`               | Cloned viewport height; can affect media queries and layout.                                                                                                                     |

Use the `data-html2canvas-ignore` attribute to exclude an element and its descendants from the cloned rendering tree.

## Canvas size and image smoothing

If you supply a canvas, allocate its bitmap at the output size before calling the default renderer. For example, a 400 × 200 CSS pixel capture at `scale: 2` needs an 800 × 400 bitmap. The experimental foreign-object renderer resizes the supplied canvas itself.

With the default renderer, CSS `image-rendering` takes precedence over `imageSmoothing`. The values `pixelated` and `crisp-edges` disable smoothing, while `smooth` enables it. The browser determines the effect of `imageSmoothingQuality` when smoothing is enabled. The foreign-object renderer ignores both options.

## Progress and cancellation

Pass an optional `AbortSignal` to stop a capture. The default renderer checks for cancellation before cloning, while waiting for resources or an asynchronous `onclone`, and between drawing operations. Synchronous JavaScript and individual Canvas operations run to completion. The renderer stops waiting for caller-owned work such as a shared cache or an asynchronous callback. That work can still finish independently. Cancellation respects `removeContainer` and can leave partial pixels on a supplied canvas.

`onProgress(phase, percent, durationMs)` reports fixed milestones. The percentages do not estimate the remaining time. TypeScript users can import the `ProgressPhase` type from `@btmuli/html2canvas`.

| Phase    | Percent | When the callback runs                                   |
| -------- | ------- | -------------------------------------------------------- |
| `clone`  | 10      | Before cloning begins                                    |
| `clone`  | 30      | After the clone is ready and `onclone` has settled       |
| `parse`  | 50      | After DOM parsing, skipped with `foreignObjectRendering` |
| `layout` | 60      | Before the renderer is created                           |
| `render` | 90      | After drawing, before cleanup                            |
| `render` | 100     | After successful completion and any requested cleanup    |

`durationMs` measures milliseconds since the previous milestone, including time spent in synchronous callbacks. The renderer does not wait for promises returned by `onProgress`. Callback exceptions and rejected promises are logged when logging is enabled. They do not stop the capture. A failed or cancelled capture skips the 100% event.

```js
const controller = new AbortController();
const capture = html2canvas(element, {
  signal: controller.signal,
  onProgress(phase, percent, durationMs) {
    console.log(phase, percent, durationMs);
  },
});
// Call controller.abort() from your cancel handler.
const canvas = await capture;
```

## Clone timing

Before calling `onclone`, the renderer waits for cloned stylesheets, images, eagerly loaded `srcdoc` iframes and fonts, then restores scroll positions. Stylesheets, fonts and `srcdoc` iframes each have a 15-second grace period. The image wait follows `imageTimeout`, including `0` for an unlimited wait. Failed or timed-out resources can leave images missing or text rendered with fallback fonts.

After the callback settles, the renderer reapplies the requested window offset and preserves changes to individual scroll containers. It reads the capture width and height at that point. If the callback adds new resources, await them inside the callback before measuring the final layout.

## Capturing an outer outline

When you capture an element other than the document root or body, the default capture area follows its border box. An outer outline can extend beyond it. Capture a wrapper with enough padding or expand the capture area using `x`, `y`, `width` and `height`. Increasing `scale` only changes pixel density.

For an untransformed element with `outline: 2px solid blue` and `outline-offset: 3px`, allow 5 CSS pixels on each side.

```ts
const padding = 5;
const { width, height } = element.getBoundingClientRect();
const canvas = await html2canvas(element, {
  x: -padding,
  y: -padding,
  width: Math.ceil(width) + 2 * padding,
  height: Math.ceil(height) + 2 * padding,
  backgroundColor: null,
});
```

See [CSS support and limitations](features.md) for renderer-specific behavior.
