import assert from "node:assert/strict";
import { compareCase } from "./composition-regressions.mjs";

const gradients = {
  "repeating-linear": "repeating-linear-gradient(90deg,red 0 20px,blue 20px 40px)",
  "partial-period": "repeating-linear-gradient(90deg,red 6px,blue 34px)",
  "repeating-radial": "repeating-radial-gradient(circle at 50% 50%,red 0 5px,blue 5px 10px)",
  "repeating-ellipse": "repeating-radial-gradient(red 0 20%,blue 20% 40%)",
  "conic":
    "conic-gradient(from 90deg at 50% 50%,red 0deg 90deg,blue 90deg 180deg,green 180deg 360deg)",
  "repeating-conic":
    "repeating-conic-gradient(from 45deg at 50% 50%,red 0deg 90deg,blue 90deg 180deg)",
};
export const gradientCases = Object.fromEntries(
  Object.entries(gradients).map(([name, value]) => [
    name,
    `<div style="width:100px;height:40px;background:${value}"></div>`,
  ]),
);
export function checkGradients(check, bundle) {
  for (const [name, markup] of Object.entries(gradientCases)) {
    for (const scale of [1, 2.5]) {
      check(
        `gradient-${name}-${scale}x`,
        async (page) => {
          const result = await compareCase(page, bundle, markup);
          // Hard stops can intersect pixel centers. Require flat interiors to match
          // and bound the number of differing edge pixels independently.
          assert.ok(
            result.interiorMax <= 4 &&
              result.largeDeltas <= (name === "partial-period" ? 0 : 100 * scale),
            JSON.stringify(result),
          );
        },
        scale,
      );
    }
  }
}
