import assert from "node:assert/strict";

const blue = [0, 0, 255, 255];
const yellow = [255, 255, 0, 255];

export function checkImages(check, bundle) {
  for (const scale of [1, 2.5]) {
    check(`image interpolation, tiles and state at ${scale}x`, async (page) => {
      await page.setContent(
        "<!doctype html><style>body{margin:0} img,canvas{display:block;width:40px;height:40px}</style>",
      );
      await page.addScriptTag({ content: bundle.toString() });
      const result = await page.evaluate(async (scale) => {
        const source = document.createElement("canvas");
        source.width = source.height = 2;
        const ctx = source.getContext("2d");
        ctx.fillStyle = "blue";
        ctx.fillRect(0, 0, 1, 2);
        ctx.fillStyle = "yellow";
        ctx.fillRect(1, 0, 1, 2);
        const src = source.toDataURL();
        const target = document.createElement("div");
        target.style.cssText = "display:flex;width:280px;height:40px";
        target.innerHTML = `
          <img src="${src}" style="image-rendering:pixelated">
          <img src="${src}">
          <img src="${src}" style="image-rendering:crisp-edges">
          <div style="width:80px;image-rendering:pixelated;background:url(${src}) repeat 0 0/40px 40px"></div>`;
        source.style.imageRendering = "pixelated";
        target.appendChild(source);
        // An ordinary high-resolution bitmap immediately follows the pixel art.
        const large = document.createElement("canvas");
        large.width = large.height = 160;
        const high = large.getContext("2d");
        high.fillStyle = "red";
        high.fillRect(0, 0, 160, 160);
        high.fillStyle = "lime";
        for (let x = 0; x < 160; x += 2) high.fillRect(x, 0, 1, 160);
        const photo = new Image();
        photo.src = large.toDataURL();
        target.appendChild(photo);
        document.body.appendChild(target);
        await Promise.all(Array.from(target.querySelectorAll("img"), (img) => img.decode()));
        const out = document.createElement("canvas");
        out.width = 280 * scale;
        out.height = 40 * scale;
        const result = out.getContext("2d");
        result.imageSmoothingEnabled = false;
        const previous = result.imageSmoothingQuality;
        await html2canvas(target, {
          scale,
          logging: false,
          canvas: out,
          imageSmoothing: true,
          imageSmoothingQuality: "low",
        });
        const sample = (c, x) => Array.from(c.getImageData(x * scale - 1, 10 * scale, 1, 1).data);
        const ref = document.createElement("canvas");
        ref.width = out.width;
        ref.height = out.height;
        const native = ref.getContext("2d");
        native.scale(scale, scale);
        native.drawImage(photo, 0, 0, 160, 160, 240, 0, 40, 40);
        const sharp = await html2canvas(target.children[1], {
          scale,
          logging: false,
          imageSmoothing: false,
        });
        return {
          size: [out.width, out.height],
          pixels: [20, 60, 100, 140, 180, 220, 260].map((x) => sample(result, x)),
          crisp: getComputedStyle(target.children[2]).imageRendering.includes("crisp-edges"),
          high: sample(native, 260),
          api: sample(sharp.getContext("2d"), 20),
          restored: !result.imageSmoothingEnabled && result.imageSmoothingQuality === previous,
        };
      }, scale);
      assert.deepEqual(result.size, [280 * scale, 40 * scale]);
      const [pixelated, smooth, crisp, tile, repeat, canvas, high] = result.pixels;
      assert.deepEqual(pixelated, blue);
      assert.ok(
        smooth[0] > 0 && smooth[2] > 0 && smooth[0] < 255,
        `expected blended boundary, got ${smooth}`,
      );
      assert.deepEqual(crisp, result.crisp ? blue : smooth);
      assert.deepEqual(tile, blue);
      assert.deepEqual(repeat, blue);
      assert.deepEqual(canvas, blue);
      assert.deepEqual(high, result.high);
      assert.deepEqual(result.api, blue);
      assert.ok(result.restored);
    });

    check(`iframe image smoothing options at ${scale}x`, async (page) => {
      await page.setContent("<!doctype html><style>body{margin:0}</style>");
      await page.addScriptTag({ content: bundle.toString() });
      const result = await page.evaluate(async (scale) => {
        const source = document.createElement("canvas");
        source.width = source.height = 2;
        const ctx = source.getContext("2d");
        ctx.fillStyle = "blue";
        ctx.fillRect(0, 0, 1, 1);
        ctx.fillStyle = "yellow";
        ctx.fillRect(1, 1, 1, 1);
        const frame = document.createElement("iframe");
        frame.style.cssText = "width:40px;height:40px;border:0";
        frame.srcdoc = `<style>html,body{margin:0}img{display:block;width:40px;height:40px}</style><img src="${source.toDataURL()}">`;
        await new Promise((resolve) => {
          frame.onload = resolve;
          document.body.append(frame);
        });
        const canvas = await html2canvas(frame, { scale, logging: false, imageSmoothing: false });
        const output = canvas.getContext("2d");
        return [20 * scale - 1, 30 * scale].map((x) =>
          Array.from(output.getImageData(x, x, 1, 1).data),
        );
      }, scale);
      assert.deepEqual(result, [blue, yellow]);
    });
  }
}
