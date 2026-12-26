import { ElementContainer } from "../../dom/element-container";
import { asString } from "../../css/types/color";
import { getAbsoluteValueForTuple } from "../../css/types/length-percentage";

export const drawOutline = (ctx: CanvasRenderingContext2D, element: ElementContainer): void => {
  const { styles, bounds } = element;
  const { outlineWidth: width, outlineOffset: offset, outlineStyle: style } = styles;
  const radii = [
    styles.borderTopLeftRadius,
    styles.borderTopRightRadius,
    styles.borderBottomRightRadius,
    styles.borderBottomLeftRadius,
  ].map((radius) => getAbsoluteValueForTuple(radius, bounds.width, bounds.height));

  ctx.save();
  ctx.strokeStyle = asString(styles.outlineColor);
  if (style === "dashed") ctx.setLineDash([3 * width, 2 * width]);
  if (style === "dotted") {
    ctx.setLineDash([0, 2 * width]);
    ctx.lineCap = "round";
  }

  const stroke = (distance: number, thickness: number): void => {
    const x = Math.max(distance, (thickness - bounds.width) / 2);
    const y = Math.max(distance, (thickness - bounds.height) / 2);
    const box = bounds.add(-x, -y, 2 * x, 2 * y);
    ctx.lineWidth = thickness;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(
        box.left,
        box.top,
        box.width,
        box.height,
        radii.map(([rx, ry]) => ({
          x: rx ? Math.max(0, rx + x) : 0,
          y: ry ? Math.max(0, ry + y) : 0,
        })),
      );
    } else {
      ctx.rect(box.left, box.top, box.width, box.height);
    }
    ctx.stroke();
  };

  if (style === "double" && width >= 3) {
    stroke(offset + width / 6, width / 3);
    stroke(offset + (width * 5) / 6, width / 3);
  } else {
    stroke(offset + width / 2, width);
  }
  ctx.restore();
};
