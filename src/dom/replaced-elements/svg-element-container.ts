import { ElementContainer } from "../element-container";
import { Bounds, parseBounds } from "../../css/layout/bounds";
import { Context } from "../../core/context";

const BOX_OFFSET_PROPERTIES = [
  "position",
  "inset",
  "top",
  "right",
  "bottom",
  "left",
  "inset-inline",
  "inset-inline-start",
  "inset-inline-end",
  "inset-block",
  "inset-block-start",
  "inset-block-end",
  "margin",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "margin-inline",
  "margin-inline-start",
  "margin-inline-end",
  "margin-block",
  "margin-block-start",
  "margin-block-end",
];

// Only local fragments are resolved. Never fetch an external sprite or
// reinterpret a fragment on an external URL as a document-local definition.
const collectReferences = (root: Element, pending: string[]): void => {
  const pattern = /url\(\s*(["']?)#([^\s"')]+)\1\s*\)/gi;
  const collectUrls = (value: string): void => {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(value)) !== null) pending.push(match[2]);
  };
  const visit = (element: Element): void => {
    const href = element.getAttribute("href") ?? element.getAttribute("xlink:href");
    if (href && href[0] === "#") pending.push(href.slice(1));
    for (let i = 0; i < element.attributes.length; i++) {
      collectUrls(element.attributes[i].value);
    }
    if (element.localName === "style") collectUrls(element.textContent ?? "");
  };
  visit(root);
  const descendants = root.getElementsByTagName("*");
  for (let i = 0; i < descendants.length; i++) visit(descendants[i]);
};

const includeReferencedDefinitions = (source: SVGSVGElement, copy: SVGSVGElement): void => {
  const pending: string[] = [];
  collectReferences(source, pending);
  if (!pending.length) return;

  // Discover the complete set before copying. A descendant can be referenced
  // before its parent, and both must resolve to the same serialized node.
  const targets = new Set<Element>();
  for (let i = 0; i < pending.length; i++) {
    const target = source.ownerDocument.getElementById(pending[i]);
    if (
      !target ||
      target.namespaceURI !== source.namespaceURI ||
      source.contains(target) ||
      target.contains(source) ||
      targets.has(target)
    )
      continue;
    targets.add(target);
    collectReferences(target, pending);
  }

  if (!targets.size) return;
  const defs = copy.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "defs");
  targets.forEach((target) => {
    for (let parent = target.parentElement; parent; parent = parent.parentElement) {
      if (targets.has(parent)) return;
    }
    defs.appendChild(target.cloneNode(true));
  });
  copy.appendChild(defs);
};

/**
 * Serialize an inline SVG as a position-independent image.
 *
 * The serialized copy receives the measured viewport and loses outer layout
 * offsets. The mounted clone remains unchanged for subsequent layout reads.
 */
export const serializePositionIndependentSvg = (
  img: SVGSVGElement,
  filtered = false,
  size?: Pick<Bounds, "width" | "height">,
): string => {
  const copy = img.cloneNode(true) as SVGSVGElement;
  includeReferencedDefinitions(img, copy);
  if (size) {
    copy.setAttribute("width", `${size.width}px`);
    copy.setAttribute("height", `${size.height}px`);
  }
  BOX_OFFSET_PROPERTIES.forEach((property) => copy.style.removeProperty(property));
  // The outer filter is applied to the complete element by the Canvas renderer.
  if (filtered) copy.style.setProperty("filter", "none", "important");
  return new XMLSerializer().serializeToString(copy);
};

export class SVGElementContainer extends ElementContainer {
  svg: string;
  intrinsicWidth: number;
  intrinsicHeight: number;

  constructor(context: Context, img: SVGSVGElement) {
    super(context, img);
    // The renderer applies the outer matrix. Measure and serialize without it,
    // restoring the exact inline declarations for a retained clone.
    const transformed = this.styles.isTransformed();
    const inline = transformed ? img.getAttribute("style") : null;
    try {
      if (transformed) {
        for (const property of ["transform", "translate", "rotate", "scale"]) {
          img.style.setProperty(property, "none", "important");
        }
        this.bounds = parseBounds(context, img);
      }
      this.svg = `data:image/svg+xml,${encodeURIComponent(
        serializePositionIndependentSvg(img, this.styles.filters.length > 0, this.bounds),
      )}`;
    } finally {
      if (transformed) {
        if (inline === null) img.removeAttribute("style");
        else img.setAttribute("style", inline);
      }
    }
    this.intrinsicWidth = this.bounds.width;
    this.intrinsicHeight = this.bounds.height;

    this.context.cache.addImage(this.svg);
  }
}
