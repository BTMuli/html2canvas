import assert from "node:assert/strict";
import { compareCase } from "./composition-regressions.mjs";

const box = (style, inside = "") => `<div style="width:120px;height:48px;${style}">${inside}</div>`;
const tile = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="24"><rect width="20" height="24" fill="black"/></svg>',
).toString("base64");
const url = `url(data:image/svg+xml;base64,${tile})`;
const strip = "linear-gradient(90deg,black 50%,transparent 50%)";
export const shapeCases = {
  "circle": box("background:red;clip-path:circle(25% at calc(50% + 8px) 50%)"),
  "ellipse-child": box(
    "clip-path:ellipse(40% closest-side at 50% 50%);padding:4px",
    box("background:blue"),
  ),
  "circle-pseudo":
    '<style>#shape::before{content:"";display:block;width:120px;height:48px;background:red;clip-path:circle(20px at 24px 24px)}</style><div id="shape"></div>',
  "rect-filter": box(
    "clip-path:rect(4px calc(100% - 16px) 42px 10px round 6px);filter:invert(1);background:yellow",
  ),
  "xywh": box("padding:8px;background:red;clip-path:xywh(8px 2px 75% 90% round 8px) content-box"),
  "path": box(
    "margin-left:8px;transform:translate(6px,4px);background:blue;clip-path:path(evenodd, 'M 4 4 H 96 V 40 H 4 Z M 20 12 H 48 V 28 H 20 Z')",
  ),
};
export const maskCases = {
  "mask-url": box(
    `background:red;mask-image:${url};mask-size:40px 24px;mask-position:calc(100% - 8px) 8px;mask-repeat:no-repeat`,
  ),
  "mask-url-repeat": box(
    `background:red;mask-image:${url};mask-repeat:repeat-y;mask-position:50% 0`,
  ),
  "mask-repeat": box(
    `background:blue;mask-image:${strip};mask-size:40px 24px;mask-position:0 50%;mask-repeat:repeat-x`,
  ),
  "mask-layers": box(
    `mask-image:${url},linear-gradient(transparent,transparent),${strip};mask-size:40px 24px,auto,80px 48px;mask-repeat:no-repeat;mask-position:100% 100%,0% 0%,0% 0%;filter:invert(1)`,
    box("background:yellow"),
  ),
  "mask-alpha": box(
    "mask-image:linear-gradient(#0008,#0008),linear-gradient(#0008,#0008);background:blue",
    box("background:red"),
  ),
};
export function checkShapesAndMasks(check, bundle) {
  for (const scale of [1, 2.5]) {
    for (const [name, cases] of [
      ["clip", shapeCases],
      ["mask", maskCases],
    ]) {
      check(
        `${name} P2 at ${scale}x`,
        async (page) => {
          for (const [id, markup] of Object.entries(cases)) {
            const result = await compareCase(page, bundle, markup);
            const message = id + " " + JSON.stringify(result);
            if (name === "clip") {
              const supported = await page.evaluate(
                () =>
                  getComputedStyle(
                    document.querySelector("#target>div"),
                    document.querySelector("#shape") ? "::before" : null,
                  ).clipPath !== "none",
              );
              if (supported)
                assert.ok(
                  result.native[3] > 0 && result.native[3] < 120 * 48 * scale * scale,
                  message,
                );
            } else assert.ok(result.native[3] > 0, message);
            assert.ok(result.interiorMax <= 4 && result.largeDeltas < 400 * scale, message);
          }
        },
        scale,
      );
    }
  }
  for (const missing of ["Path2D", "getTransform"]) {
    check("clip P2 without " + missing, async (page) => {
      await page.setContent(
        '<div style="clip-path:inset(0 60px 0 0);width:120px;height:48px">' +
          box("background:red;clip-path:path('M 0 0 H 8 V 8 Z')") +
          "</div>",
      );
      await page.addScriptTag({ content: bundle.toString() });
      const pixels = await page.evaluate(async (key) => {
        Object.defineProperty(key === "Path2D" ? window : CanvasRenderingContext2D.prototype, key, {
          configurable: true,
          value: undefined,
        });
        const canvas = await window.html2canvas(document.querySelector("div"), {
          scale: 1,
          logging: false,
        });
        return [40, 80].map((x) => [...canvas.getContext("2d").getImageData(x, 20, 1, 1).data]);
      }, missing);
      assert.deepEqual(pixels, [
        [255, 0, 0, 255],
        [255, 255, 255, 255],
      ]);
    });
  }
}
