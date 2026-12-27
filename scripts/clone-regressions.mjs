import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

// Use a fresh HTTP origin with all responses intercepted. No external server or font is needed.
export function checkCloneResources(check, engine, origin, bundle) {
  check("stalled image does not block iframe cleanup", async (page) => {
    const pending = [];
    await page.route(origin + "/**", (route) => {
      if (route.request().url().endsWith("/stall.png")) {
        pending.push(route);
        return;
      }
      return route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><div id="target">ok</div><img src="/stall.png">',
      });
    });
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await page.addScriptTag({ content: bundle.toString() });
    try {
      const remaining = await page.evaluate(async () => {
        let timer;
        try {
          await Promise.race([
            html2canvas(document.querySelector("#target"), { imageTimeout: 100, logging: false }),
            new Promise((_, reject) => {
              timer = setTimeout(() => reject(new Error("Image timeout ignored")), 5000);
            }),
          ]);
          return document.querySelectorAll("iframe").length;
        } finally {
          clearTimeout(timer);
        }
      });
      assert.ok(pending.length, "Expected a pending image request");
      assert.equal(remaining, 0);
    } finally {
      await Promise.all(pending.map((route) => route.abort()));
    }
  });
  for (const trusted of engine === "chromium" ? [false, true] : [false]) {
    check(trusted ? "Trusted Types clone resources" : "clone resources", async (page) => {
      const html = `<!doctype html>
        <script src="/bundle.js"></script>
        <style>@import url("/first.css"); body{height:1800px;margin:0}
        @font-face{font-family:failed;src:url(/missing.woff2)}
        </style>
        <div style="height:200px"></div>
        <div id="target"><div style="height:200px;background:blue"></div></div>
        <span style="font-family:failed">font</span><img src="/missing.png">`;
      let imports = 0;
      await page.route(origin + "/**", async (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === "/")
          return route.fulfill({
            contentType: "text/html",
            body: html,
            headers: trusted
              ? { "Content-Security-Policy": "require-trusted-types-for 'script'" }
              : {},
          });
        if (path === "/bundle.js")
          return route.fulfill({ contentType: "application/javascript", body: bundle });
        if (path === "/first.css")
          return route.fulfill({ contentType: "text/css", body: '@import url("/slow.css");' });
        if (path === "/slow.css") {
          imports++;
          await delay(180);
          return route.fulfill({
            contentType: "text/css",
            body: "#target{width:100px;height:40px;overflow:auto}",
          });
        }
        return route.fulfill({ status: 404, body: "" });
      });
      await page.goto(origin);
      const state = await page.evaluate(async () => {
        const target = document.querySelector("#target");
        target.scrollTop = 80;
        window.scrollTo(0, 120);
        let clone, initial;
        const canvas = await html2canvas(target, {
          logging: false,
          removeContainer: false,
          scale: 1,
          async onclone(doc, el) {
            clone = doc.defaultView;
            initial = [doc.URL.startsWith("blob:"), el.clientHeight, el.scrollTop, clone.scrollY];
            el.scrollTop = 20;
            await new Promise((resolve) => setTimeout(resolve, 0));
            // Force a deterministic scroll adjustment like scroll anchoring after layout changes.
            clone.scrollTo(0, 40);
          },
        });
        return {
          initial,
          final: [
            clone.scrollY,
            window.scrollY,
            target.scrollTop,
            clone.document.querySelector("#target").scrollTop,
          ],
          size: [canvas.width, canvas.height],
        };
      });
      assert.ok(imports >= 2, "Expected a nested import in the cloned document");
      assert.deepEqual(state, {
        initial: [trusted, 40, 80, 120],
        final: [120, 120, 80, 20],
        size: [100, 40],
      });
    });
  }
}
