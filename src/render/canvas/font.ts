// Canvas font shorthand cannot express numeric OpenType features. Chromium
// resolves them from the canvas's computed style when ctx.font is assigned.
// Limit attachment and style changes to this synchronous operation.
export const setCanvasFont = (
  ctx: CanvasRenderingContext2D,
  font: string,
  numeric: string,
): void => {
  const canvas = ctx.canvas;
  if (numeric === "normal" || !numeric) {
    ctx.font = font;
    return;
  }

  const original = canvas.getAttribute("style");
  const attach = !canvas.parentNode && canvas.ownerDocument.body;
  try {
    canvas.style.setProperty("font-variant-numeric", numeric, "important");
    if (attach) {
      canvas.style.setProperty("position", "fixed", "important");
      canvas.style.setProperty("visibility", "hidden", "important");
      canvas.style.setProperty("display", "block", "important");
      attach.appendChild(canvas);
    }
    ctx.font = font;
  } finally {
    if (attach) canvas.remove();
    if (original === null) canvas.removeAttribute("style");
    else canvas.setAttribute("style", original);
  }
};
