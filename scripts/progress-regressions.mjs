import assert from "node:assert/strict";

export function checkProgress(check, bundle) {
  const setup = async (page) => {
    await page.setContent(
      '<!doctype html><div id="target" style="width:100px;height:40px;background:red"></div>',
    );
    await page.addScriptTag({ content: bundle.toString() });
  };

  check("milestones, timing, late height and cleanup", async (page) => {
    await setup(page);
    const results = await page.evaluate(async () => {
      const target = document.querySelector("#target");
      const runs = [];
      for (const asyncClone of [false, true]) {
        const events = [];
        const options = {
          scale: 2.5,
          logging: false,
          onclone() {
            const resize = () => {
              options.height = 48;
            };
            return asyncClone ? Promise.resolve().then(resize) : resize();
          },
          onProgress(phase, percent, durationMs) {
            events.push([
              phase,
              percent,
              Number.isFinite(durationMs) && durationMs >= 0,
              document.querySelectorAll("iframe").length,
            ]);
            if (percent === 30) throw new Error("observer threw");
            if (percent === 50) return Promise.reject(new Error("observer rejected"));
          },
        };
        const canvas = await html2canvas(target, options);
        runs.push([canvas.width, canvas.height, events]);
      }
      return runs;
    });
    for (const result of results) {
      assert.deepEqual(result, [
        250,
        120,
        [
          ["clone", 10, true, 0],
          ["clone", 30, true, 1],
          ["parse", 50, true, 1],
          ["layout", 60, true, 1],
          ["render", 90, true, 1],
          ["render", 100, true, 0],
        ],
      ]);
    }
  });

  check("cancel between painted nodes and reuse the page without AbortSignal", async (page) => {
    await setup(page);
    const result = await page.evaluate(async () => {
      const target = document.querySelector("#target");
      target.innerHTML = '<div style="height:10px;background:blue"></div>'.repeat(4);
      const controller = new AbortController();
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      const fill = ctx.fill.bind(ctx);
      let paints = 0;
      ctx.fill = (...args) => {
        fill(...args);
        if (++paints === 2) controller.abort();
      };
      let error;
      try {
        await html2canvas(target, { canvas, signal: controller.signal, logging: false });
      } catch (reason) {
        error = reason.name;
      }
      delete window.AbortController;
      delete window.AbortSignal;
      const next = await html2canvas(target, { logging: false, scale: 1 });
      return [error, paints, next.height, document.querySelectorAll("iframe").length];
    });
    assert.deepEqual(result, ["AbortError", 2, 40, 0]);
  });

  check("abort before clone, in onclone and during image rendering", async (page) => {
    await setup(page);
    const runs = await page.evaluate(async () => {
      const target = document.querySelector("#target");
      const results = [];
      for (const when of ["before", "clone", "image", "retained", "done"]) {
        const controller = new AbortController();
        const events = [];
        let matches = 0;
        if (when === "before") controller.abort();
        const wait = () => new Promise(() => setTimeout(() => controller.abort(), 10));
        let status;
        try {
          const canvas = await html2canvas(target, {
            signal: controller.signal,
            logging: false,
            scale: 1,
            removeContainer: when !== "retained",
            onProgress(_, percent) {
              events.push(percent);
            },
            onclone(_, clone) {
              if (when === "clone" || when === "retained") return wait();
              if (when === "image")
                clone.style.backgroundImage = "url(https://reftest.invalid/missing.png)";
            },
            cache: {
              addImage: () => Promise.resolve(),
              match() {
                matches++;
                return wait();
              },
            },
          });
          status = canvas.height;
        } catch (error) {
          status = error.name;
        }
        const frames = document.querySelectorAll("iframe");
        results.push([status, events, matches, frames.length]);
        frames.forEach((frame) => frame.remove());
      }
      return results;
    });
    assert.deepEqual(runs, [
      ["AbortError", [], 0, 0],
      ["AbortError", [10], 0, 0],
      ["AbortError", [10, 30, 50, 60], 1, 0],
      ["AbortError", [10], 0, 1],
      [40, [10, 30, 50, 60, 90, 100], 0, 0],
    ]);
  });
}
