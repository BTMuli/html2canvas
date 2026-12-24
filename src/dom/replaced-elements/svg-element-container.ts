import { ElementContainer } from "../element-container";
import { parseBounds } from "../../css/layout/bounds";
import { Context } from "../../core/context";

export const serializePositionIndependentSvg = (img: SVGSVGElement): string => {
  const position = img.style.getPropertyValue("position");
  const priority = img.style.getPropertyPriority("position");
  // SVG loaded as an image has its own viewport; outer layout positioning must not leak into it.
  img.style.setProperty("position", "static", "important");
  try {
    return new XMLSerializer().serializeToString(img);
  } finally {
    if (position) img.style.setProperty("position", position, priority);
    else img.style.removeProperty("position");
  }
};

export class SVGElementContainer extends ElementContainer {
  svg: string;
  intrinsicWidth: number;
  intrinsicHeight: number;

  constructor(context: Context, img: SVGSVGElement) {
    super(context, img);
    const bounds = parseBounds(context, img);
    img.setAttribute("width", `${bounds.width}px`);
    img.setAttribute("height", `${bounds.height}px`);

    this.svg = `data:image/svg+xml,${encodeURIComponent(serializePositionIndependentSvg(img))}`;
    this.intrinsicWidth = img.width.baseVal.value;
    this.intrinsicHeight = img.height.baseVal.value;

    this.context.cache.addImage(this.svg);
  }
}
