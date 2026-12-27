const cases = {
  "translate-calc":
    '<div style="width:40px;height:20px;background:blue;translate:calc(50% + 4px) calc(100% - 5px);scale:50% 100%"></div>',
  "translate-percent-negative": `<div style="width:40px;height:20px;background:#0080ff;translate:50% -50%"></div>`,
  "nonuniform-scale": `<div style="width:20px;height:20px;background:#0080ff;transform-origin:20px 10px;translate:45px 10px;scale:-1.5 .5"></div>`,
  "ordered-composition": `<div style="width:20px;height:20px;background:#0080ff;transform-origin:10px 10px;translate:20px 10px;rotate:90deg;scale:1.5 -1;transform:matrix(1,0,0,1,4,0)"></div>`,
  "ancestor-clip": `<div style="width:60px;height:30px;overflow:hidden"><div style="width:80px;height:20px;background:#0080ff;transform-origin:0 0;translate:-10px 5px;scale:1.5 1"></div></div>`,
  "svg-independent": `<svg width="40" height="20" style="transform-origin:0 0;translate:10px 5px;scale:1.5 .5"><rect width="40" height="20" fill="#0080ff"/></svg>`,
  "svg-rotate-origin": `<svg width="20" height="20" style="transform-origin:10px 10px;translate:30px 5px;rotate:90deg"><rect width="20" height="20" fill="#0080ff"/></svg>`,
};

/** Register P1 transform checks in the shared native-vs-canvas browser runner. */
export function checkTransforms(check, checkPixels, engine) {
  for (const [id, markup] of Object.entries(cases)) {
    check(`transform-${id}`, (page) => checkPixels(page, engine, `transform-${id}`, markup));
  }
}
