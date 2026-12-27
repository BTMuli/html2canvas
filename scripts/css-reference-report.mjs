// Exploratory fixtures report native differences without asserting general support.
import { readFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright";
import { compareCase, compositionCases } from "./composition-regressions.mjs";

import { gradientCases } from "./gradient-regressions.mjs";
import { shapeCases, maskCases } from "./shape-mask-regressions.mjs";
const cases = {
  "mask-none-layer": maskCases["mask-layers"].replace(
    "linear-gradient(transparent,transparent)",
    "none",
  ),
  ...shapeCases,
  ...maskCases,
  ...gradientCases,
  "mask-luminance":
    '<div style="width:120px;height:48px;background:red;mask-image:linear-gradient(black,black);mask-mode:luminance"></div>',
  "mask-composite":
    '<div style="width:120px;height:48px;background:red;mask-image:linear-gradient(black,black),linear-gradient(black,black);mask-composite:exclude"></div>',
  "mask-origin":
    '<div style="width:120px;height:48px;background:red;padding:8px;mask:linear-gradient(black,black) no-repeat;mask-origin:content-box"></div>',
  "mask-clip":
    '<div style="width:120px;height:48px;background:red;padding:8px;mask-image:linear-gradient(black,black);mask-clip:content-box"></div>',
  "writing-mode": '<div style="writing-mode:vertical-rl;height:64px">ABC</div>',
  "zoom":
    '<div style="zoom:1.5;width:40px;height:24px;border:4px solid red;background:blue"></div>',
  "contain":
    '<div style="contain:paint;width:40px;height:24px"><div style="width:80px;height:32px;background:red"></div></div>',
  "will-change":
    '<div style="will-change:transform;background:red;width:100px;height:48px"><div style="position:absolute;z-index:-1;background:blue;width:60px;height:32px"></div></div>',
  "counters":
    "<style>ol{margin:0;counter-reset:example}li{list-style:none;counter-increment:example}li::before{content:counter(example,upper-roman)}</style><ol><li>A</li><li>B</li></ol>",
  "opentype":
    '<div style="font:40px/60px Times New Roman;font-feature-settings:&quot;smcp&quot; 1, &quot;liga&quot; 0">office</div>',
  "text-emphasis":
    '<div style="text-emphasis:filled dot red;-webkit-text-emphasis:filled dot red;padding-top:18px">ABC</div>',
};
const engine = process.argv[2] || "chromium";
const browser = await { chromium, firefox, webkit }[engine].launch();
try {
  const bundle = await readFile(process.env.BUNDLE || "dist/html2canvas.js");
  const page = await browser.newPage({ deviceScaleFactor: 2.5 });
  console.log(engine, browser.version(), process.env.BUNDLE || "dist/html2canvas.js");
  for (const [name, markup] of Object.entries({ ...compositionCases, ...cases })) {
    try {
      console.log(name, JSON.stringify(await compareCase(page, bundle, markup)));
    } catch (error) {
      console.log(name, String(error));
      process.exitCode = 1;
    }
  }
} finally {
  await browser.close();
}
