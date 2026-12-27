import assert from "node:assert/strict";
import { PNG } from "pngjs";

const border =
  '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30"><rect width="30" height="30" fill="blue"/><path fill="red" d="M10 0H20V30H10Z"/><path fill="lime" d="M0 10H30V20H0Z"/></svg>';
const url = "url(data:image/svg+xml;base64," + Buffer.from(border).toString("base64") + ")";
const box = (style, content = "") =>
  `<div style="width:120px;height:48px;${style}">${content}</div>`;
const blend = box("background:blue;mix-blend-mode:multiply");
const text =
  "font:bold 32px/48px Arial,sans-serif;color:transparent;background:linear-gradient(90deg,red 50%,blue 50%);background-clip:text;";
export const compositionCases = {
  "border-image": box(`border:10px solid black;border-image:${url} 10 fill stretch`),
  "border-repeat": box(`border:10px solid black;border-image:${url} 10 repeat round`),
  "border-gradient": box("border:8px solid black;border-image:linear-gradient(red,red) 1"),
  "background-blend": box(
    "background:linear-gradient(blue,blue),linear-gradient(red,red);background-blend-mode:multiply,normal",
  ),
  "background-isolated": box(
    "background:red",
    box("background:linear-gradient(blue,blue);background-blend-mode:multiply"),
  ),
  "mix-blend": box("background:red", blend),
  "isolated-group": box("background:red", box("isolation:isolate", blend)),
  "opacity-overlap": box("opacity:.5;background:red", box("background:blue")),
  "transparent-group": box("background:red", box("opacity:.5", blend)),
  "filter-clip-blend": box(
    "background:red",
    box("mix-blend-mode:multiply;clip-path:inset(0 40px 0 0);filter:invert(1);background:yellow"),
  ),
  "glyph-gradient": box(text, "HH<span>HH</span>"),
  "glyph-shadow": box(text + "text-shadow:0 8px 0 lime", "HHHH"),
  "text-fill": box("font:bold 32px/48px Arial;color:red;-webkit-text-fill-color:blue", "HHHH"),
};

export async function compareCase(page, bundle, markup) {
  await page.setContent(
    `<!doctype html><style>*{box-sizing:border-box}body{margin:0}#target{width:160px;height:64px;background:white;overflow:hidden;font:24px/32px Arial,sans-serif}</style><div id="target">${markup}</div>`,
  );
  await page.addScriptTag({ content: bundle.toString() });
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const a = PNG.sync.read(await page.screenshot({ clip: { x: 0, y: 0, width: 160, height: 64 } }));
  const encoded = await page.evaluate(async () => {
    const canvas = await window.html2canvas(document.querySelector("#target"), {
      scale: devicePixelRatio,
      logging: false,
    });
    return canvas.toDataURL().split(",")[1];
  });
  const b = PNG.sync.read(Buffer.from(encoded, "base64"));
  assert.deepEqual([b.width, b.height], [a.width, a.height]);
  // Compare counts of solid interiors separately from antialiased glyph boundaries.
  const coverage = (img) => {
    const bounds = [img.width, img.height, 0, 0];
    const result = [0, 0, 0, 0];
    for (let i = 0; i < img.data.length; i += 4) {
      const [r, g, b] = img.data.subarray(i, i + 3);
      if (r > 200 && b < 60 && g < 60) result[0]++;
      if (b > 200 && r < 60 && g < 60) result[1]++;
      if (g > 200 && r < 60 && b < 60) result[2]++;
      if (Math.min(r, g, b) < 128) {
        result[3]++;
        const x = (i / 4) % img.width,
          y = Math.floor(i / 4 / img.width);
        bounds[0] = Math.min(bounds[0], x);
        bounds[1] = Math.min(bounds[1], y);
        bounds[2] = Math.max(bounds[2], x);
        bounds[3] = Math.max(bounds[3], y);
      }
    }
    return { counts: result, bounds };
  };
  let pixels = 0,
    max = 0,
    interiorMax = 0,
    largeDeltas = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const d = Math.max(...[0, 1, 2, 3].map((j) => Math.abs(a.data[i + j] - b.data[i + j])));
    if (d) pixels++;
    if (d > 4) {
      largeDeltas++;
      const x = (i / 4) % a.width,
        y = Math.floor(i / 4 / a.width);
      if (
        x > 0 &&
        x < a.width - 1 &&
        y > 0 &&
        y < a.height - 1 &&
        [-1, 0, 1].every((dy) =>
          [-1, 0, 1].every(
            (dx) => a.data.readUInt32LE(i + 4 * (dx + dy * a.width)) === a.data.readUInt32LE(i),
          ),
        )
      )
        interiorMax = Math.max(interiorMax, d);
    }
    max = Math.max(max, d);
  }
  const native = coverage(a),
    actual = coverage(b);
  const boundsDelta = Math.max(...native.bounds.map((v, i) => Math.abs(actual.bounds[i] - v)));
  return {
    pixels,
    max,
    interiorMax,
    largeDeltas,
    boundsDelta,
    native: native.counts,
    actual: actual.counts,
  };
}

export function checkComposition(check, bundle) {
  for (const scale of [1, 2.5]) {
    check(
      `border images, blending and glyph masks at ${scale}x`,
      async (page) => {
        for (const [id, markup] of Object.entries(compositionCases)) {
          const data = await compareCase(page, bundle, markup);
          const message = id + " " + JSON.stringify(data);
          if (id.startsWith("glyph") || id === "text-fill") {
            assert.ok(data.boundsDelta <= Math.ceil(scale), message);
            for (const [i, value] of data.native.entries()) {
              assert.ok(
                Math.abs(value - data.actual[i]) <=
                  Math.max(
                    2,
                    value * (id === "glyph-shadow" && i === 2 && scale === 1 ? 0.25 : 0.18),
                  ),
                message,
              );
            }
          } else if (id === "border-repeat") {
            // Some engines antialias rounded tile boundaries. Never allow
            // a visible seam in a flat 3x3 region of the native border.
            assert.ok(data.interiorMax <= 4 && data.largeDeltas <= 160 * scale, message);
          } else assert.ok(data.max <= 1, message);
        }
      },
      scale,
    );
  }
}
