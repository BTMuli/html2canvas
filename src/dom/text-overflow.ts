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
const collectBoundaries = (element: Element, view: Window, result: Boundary[]): boolean => {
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
      if (tag === "BR" || tag === "WBR") return false;
      if (ATOMIC_TAGS.indexOf(tag) !== -1 || style.display.indexOf("inline-") === 0) {
        result.push({ node: element, offset: index + 1 });
      } else if (style.display === "inline" || style.display === "contents") {
        if (!collectBoundaries(childElement, view, result)) return false;
      } else {
        // A nested block establishes its own line formatting context.
        return false;
      }
    }
  }
  return true;
};

const measureEllipsis = (element: HTMLElement, style: CSSStyleDeclaration): number => {
  const ctx = element.ownerDocument.createElement("canvas").getContext("2d");
  if (!ctx) return 0;
  ctx.font =
    style.font ||
    [style.fontStyle, style.fontVariant, style.fontWeight, style.fontSize, style.fontFamily].join(
      " ",
    );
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
  element.style.setProperty("text-overflow", "clip", "important");
  // The overflowing line was anchored at inline start; shortening it must not
  // re-center default button text or move it to the opposite edge.
  element.style.setProperty("text-align", rtl ? "right" : "left", "important");

  const end = low > 0 ? boundaries[low - 1] : { node: element, offset: 0 };
  range.setStart(end.node, end.offset);
  range.setEnd(element, element.childNodes.length);
  range.deleteContents();
  element.appendChild(element.ownerDocument.createTextNode("…"));
};
