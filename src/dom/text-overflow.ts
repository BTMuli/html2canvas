import { segmentGraphemes } from "../css/layout/text";

type Boundary = { node: Node; offset: number };

const numeric = (value: string): number => parseFloat(value) || 0;
const ATOMIC_TAGS = [
  "IMG",
  "SVG",
  "CANVAS",
  "VIDEO",
  "INPUT",
  "IFRAME",
  "OBJECT",
  "EMBED",
  "TEXTAREA",
  "SELECT",
];

// Inline formatting units: text graphemes and indivisible inline-level boxes.
const collectBoundaries = (
  element: Element,
  view: Window,
  result: Boundary[],
  multiline = false,
): boolean => {
  for (let index = 0; index < element.childNodes.length; index++) {
    const child = element.childNodes[index];
    if (child.nodeType === Node.TEXT_NODE) {
      let offset = 0;
      segmentGraphemes(child.textContent || "").forEach((grapheme) => {
        offset += grapheme.length;
        result.push({ node: child, offset });
      });
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const childElement = child as Element;
      const style = view.getComputedStyle(childElement);
      if (style.display === "none") continue;
      if (
        style.position === "absolute" ||
        style.position === "fixed" ||
        style.cssFloat !== "none"
      ) {
        return false;
      }
      const tag = childElement.tagName.toUpperCase();
      const lineBreak = tag === "BR" || tag === "WBR";
      if (lineBreak && !multiline) return false;
      if (lineBreak || ATOMIC_TAGS.indexOf(tag) !== -1 || style.display.indexOf("inline-") === 0) {
        result.push({ node: element, offset: index + 1 });
      } else if (style.display === "inline" || style.display === "contents") {
        if (!collectBoundaries(childElement, view, result, multiline)) return false;
      } else {
        // A nested block establishes its own line formatting context.
        return false;
      }
    }
  }
  return true;
};

const measureEllipsis = (element: HTMLElement, style: CSSStyleDeclaration): number => {
  const canvas = element.ownerDocument.createElement("canvas");
  // Detached canvases otherwise use the browser locale for fallback glyphs,
  // which can give the ellipsis a different advance than the cloned text.
  const language = element.closest?.("[lang]")?.getAttribute("lang");
  if (language) canvas.lang = language;
  const ctx = canvas.getContext("2d");
  if (!ctx) return 0;
  ctx.font =
    style.font ||
    [
      style.fontStyle,
      style.fontVariantCaps === "small-caps" ? "small-caps" : "normal",
      style.fontWeight,
      style.fontSize,
      style.fontFamily,
    ].join(" ");
  return ctx.measureText("…").width + numeric(style.letterSpacing);
};

// Materialize the browser's single-line ellipsis only in the cloned document.
// Range geometry retains the actual text shaping, font metrics and inline runs;
// the explicitly inserted ellipsis is then drawn by the ordinary text renderer.
export const materializeTextOverflow = (element: HTMLElement): void => {
  const view = element.ownerDocument.defaultView;
  if (!view || !element.ownerDocument.createRange || element.clientWidth <= 0) return;
  const style = view.getComputedStyle(element);
  if (style.textOverflow !== "ellipsis" || style.overflowX === "visible") return;
  if (style.writingMode && style.writingMode !== "horizontal-tb") return;
  if (
    ["block", "inline-block", "flow-root", "list-item", "table-cell"].indexOf(style.display) === -1
  )
    return;
  if (element.scrollLeft !== 0) return;

  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  const full = range.getBoundingClientRect();

  const box = element.getBoundingClientRect();
  const paddingLeft = numeric(style.paddingLeft);
  const paddingRight = numeric(style.paddingRight);
  const innerWidth = box.width - numeric(style.borderLeftWidth) - numeric(style.borderRightWidth);
  // clientWidth excludes scrollbars but is rounded to an integer.
  const width =
    (Math.abs(innerWidth - element.clientWidth) < 1 ? innerWidth : element.clientWidth) -
    paddingLeft -
    paddingRight;
  const left = box.left + element.clientLeft + paddingLeft;
  const right = left + width;
  const rtl = style.direction === "rtl";
  // The one-value property ellipsizes the inline end, not the opposite edge.
  if (rtl ? full.left >= left - 0.01 : full.right <= right + 0.01) return;
  // If content overflows both edges, its native visual order is not a simple prefix.
  if (rtl ? full.right > right + 1 : full.left < left - 1) return;

  const fragments = Array.from(range.getClientRects()).filter(
    (rect) => rect.width > 0 && rect.height > 0,
  );
  let top = -Infinity;
  let bottom = Infinity;
  fragments.forEach((rect) => {
    top = Math.max(top, rect.top);
    bottom = Math.min(bottom, rect.bottom);
  });
  if (!fragments.length || top >= bottom) return;
  const boundaries: Boundary[] = [];
  if (!collectBoundaries(element, view, boundaries) || !boundaries.length) return;

  const ellipsisWidth = measureEllipsis(element, style);
  const available =
    width - Math.max(0, rtl ? right - full.right : full.left - left) - ellipsisWidth;
  if (!(ellipsisWidth > 0 && available >= 0)) return;
  // A prefix's measured bounding box increases as inline units are included.
  let low = 0;
  let high = boundaries.length;
  // WebKit clamps partial range rectangles at the native ellipsis. Measure
  // the original runs without that marker before inserting our own.
  element.style.setProperty("text-overflow", "clip", "important");
  // Centered buttons must retain the original overflowing line's start edge.
  element.style.setProperty("text-align", rtl ? "right" : "left", "important");
  range.setStart(element, 0);
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const boundary = boundaries[mid - 1];
    range.setEnd(boundary.node, boundary.offset);
    if (range.getBoundingClientRect().width <= available + 0.01) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  if (low >= boundaries.length) return;

  // A fit-content or flex item must retain its measured width after shortening.
  // Freeze the used CSS width rather than force a new layout on the live document.
  const usedWidth = style.width;
  if (usedWidth && usedWidth !== "auto") element.style.setProperty("width", usedWidth, "important");

  truncate(element, range, boundaries[low - 1]);
};

const truncate = (
  element: HTMLElement,
  range: Range,
  end: Boundary = { node: element, offset: 0 },
): void => {
  range.setStart(end.node, end.offset);
  range.setEnd(element, element.childNodes.length);
  range.deleteContents();
  // Keep the final grapheme and ellipsis in one shaped run when possible.
  const last = element.lastChild;
  if (last?.nodeType === Node.TEXT_NODE) (last as Text).appendData("…");
  else element.appendChild(element.ownerDocument.createTextNode("…"));
};

// Inline elements and native clamp ellipses can produce overlapping rects.
// Count distinct line boxes, not rects, and keep only the last line's extent.
const measureLines = (range: Range, limit: number) => {
  let lines = 0,
    top = 0,
    bottom = 0,
    left = 0,
    right = 0;
  // A wrapped inline's own fragments can precede its text fragments in DOM order.
  const rects = Array.from(range.getClientRects()).sort((a, b) => a.top - b.top);
  for (let i = 0; i < rects.length; i++) {
    const rect = rects[i];
    if (!rect.height) continue;
    if (!lines || rect.top >= bottom || rect.bottom <= top) {
      if (++lines > limit) break;
      ({ top, bottom, left, right } = rect);
    } else {
      top = Math.max(top, rect.top);
      bottom = Math.min(bottom, rect.bottom);
      left = Math.min(left, rect.left);
      right = Math.max(right, rect.right);
    }
  }
  return { lines, width: right - left };
};

export const materializeLineClamp = (element: HTMLElement, lines: number): void => {
  const view = element.ownerDocument.defaultView;
  if (!view || lines < 1 || !element.clientWidth) return;
  const style = view.getComputedStyle(element);
  if (style.writingMode && style.writingMode !== "horizontal-tb") return;
  if (["flow-root", "-webkit-box", "-webkit-inline-box", "inline-block"].indexOf(style.display) < 0)
    return;
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  if (measureLines(range, lines).lines <= lines) return;

  const boundaries: Boundary[] = [];
  if (!collectBoundaries(element, view, boundaries, true) || !boundaries.length) return;
  const width =
    element.getBoundingClientRect().width -
    numeric(style.borderLeftWidth) -
    numeric(style.borderRightWidth) -
    numeric(style.paddingLeft) -
    numeric(style.paddingRight);
  const ellipsis = measureEllipsis(element, style);
  if (!(ellipsis > 0 && width >= ellipsis)) return;

  // Measure prefixes in the original line layout so a shortened word cannot
  // change where earlier lines broke during the search.
  let low = 0,
    high = boundaries.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const end = boundaries[mid - 1];
    range.setEnd(end.node, end.offset);
    const prefix = measureLines(range, lines);
    if (
      prefix.lines < lines ||
      (prefix.lines === lines && prefix.width + ellipsis <= width + 0.01)
    ) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  const usedWidth = style.width,
    usedHeight = style.height;
  element.style.setProperty("width", usedWidth, "important");
  element.style.setProperty("height", usedHeight, "important");
  element.style.setProperty("-webkit-line-clamp", "none", "important");
  element.style.setProperty("text-overflow", "clip", "important");
  truncate(element, range, boundaries[low - 1]);
};
