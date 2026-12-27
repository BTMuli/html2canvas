/**
 * CSS properties that remain observable after an SVG subtree is serialized as
 * a standalone image.
 */
const SVG_GRAPHICS_PROPERTIES: readonly string[] = [
  "color",
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
  "paint-order",
  "vector-effect",
  "marker-start",
  "marker-mid",
  "marker-end",
  "stop-color",
  "stop-opacity",
  "flood-color",
  "flood-opacity",
  "lighting-color",
  "color-interpolation",
  "color-interpolation-filters",
  "shape-rendering",
  "text-rendering",
  "image-rendering",
  "display",
  "visibility",
  "opacity",
  "overflow-x",
  "overflow-y",
  "clip-path",
  "clip-rule",
  "mask-image",
  "mask-mode",
  "mask-repeat",
  "mask-position",
  "mask-clip",
  "mask-origin",
  "mask-size",
  "mask-composite",
  "mask-type",
  "filter",
  "mix-blend-mode",
  "isolation",
  "transform",
  "transform-origin",
  "transform-box",
  "translate",
  "rotate",
  "scale",
  "x",
  "y",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "width",
  "height",
  "font-family",
  "font-size",
];

const SVG_STYLE_PROPERTIES: readonly string[] = [
  ...SVG_GRAPHICS_PROPERTIES,
  "font-size-adjust",
  "font-style",
  "font-weight",
  "font-stretch",
  "font-variant-caps",
  "font-variant-ligatures",
  "font-variant-numeric",
  "font-variant-east-asian",
  "font-variant-position",
  "font-variant-alternates",
  "font-kerning",
  "font-feature-settings",
  "font-variation-settings",
  "font-optical-sizing",
  "letter-spacing",
  "word-spacing",
  "text-anchor",
  "dominant-baseline",
  "alignment-baseline",
  "baseline-shift",
  "text-decoration-line",
  "text-decoration-color",
  "text-decoration-style",
  "text-decoration-thickness",
  "text-transform",
  "white-space",
  "writing-mode",
  "text-orientation",
  "direction",
  "unicode-bidi",
];

const SVG_SHAPES = ["circle", "ellipse", "line", "path", "polygon", "polyline", "rect"];

const isShapeOnly = (target: SVGElement): boolean => {
  if (SVG_SHAPES.indexOf(target.localName) !== -1) return true;
  if (target.localName !== "svg" || !target.firstElementChild) return false;
  for (
    let child: Element | null = target.firstElementChild;
    child;
    child = child.nextElementSibling
  ) {
    if (SVG_SHAPES.indexOf(child.localName) === -1) return false;
  }
  return true;
};

const SVG_INHERITED_PAINT = [
  "color",
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
  "paint-order",
  "visibility",
  "marker-start",
  "marker-mid",
  "marker-end",
];

/**
 * Copy only SVG properties needed by serialized graphics.
 *
 * `referenceParent` is the computed style of a referenced element's parent.
 * Omitting inherited paint that is identical to this parent leaves `<use>`
 * instance colors available to the serialized shadow tree.
 */
export const copySVGStyles = <T extends SVGElement>(
  style: CSSStyleDeclaration,
  target: T,
  referenceParent?: CSSStyleDeclaration,
): T => {
  const parts: string[] = [];
  const properties = isShapeOnly(target) ? SVG_GRAPHICS_PROPERTIES : SVG_STYLE_PROPERTIES;
  for (const property of properties) {
    const value = style.getPropertyValue(property);
    if (!value) continue;
    if (referenceParent && SVG_INHERITED_PAINT.indexOf(property) !== -1) {
      const specified = target.style.getPropertyValue(property) || target.getAttribute(property);
      if (!specified && value === referenceParent.getPropertyValue(property)) continue;
      if (specified?.toLowerCase() === "currentcolor" && value === style.color) continue;
    }
    parts.push(`${property}:${value}`);
  }
  if (parts.length > 0) {
    const inline = target.style.cssText.trim();
    const separator = inline === "" || inline.endsWith(";") ? "" : ";";
    target.setAttribute("style", `${inline}${separator}${parts.join(";")};`);
  }
  return target;
};
