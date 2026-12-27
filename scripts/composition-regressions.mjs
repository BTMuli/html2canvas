import assert from "node:assert/strict";
import { PNG } from "pngjs";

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
