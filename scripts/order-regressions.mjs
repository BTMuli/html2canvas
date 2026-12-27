export function checkOrder(check, checkPixels, engine) {
  const cases = {};
  for (const layout of ["flex", "grid", "inline-flex", "inline-grid"]) {
    const grid = layout.endsWith("grid");
    const pair = (red, blue, inner = "") =>
      `<div style="display:${layout};width:100px;height:40px;isolation:isolate"><div style="background:red;width:60px;grid-area:1/1;${grid ? "" : "margin-right:-20px;margin-left:-20px;"}${red}">${inner}</div><div style="background:blue;width:60px;grid-area:1/1;${grid ? "margin-left:20px;" : "margin-right:-20px;margin-left:-20px;"}${blue}"></div></div>`;
    cases[layout + "-order"] = pair("order:2", "order:-1");
    cases[layout + "-z"] = pair("z-index:1", "z-index:0;order:1");
    cases[layout + "-negative"] = pair("z-index:-1", "z-index:-2");
    cases[layout + "-ties"] = pair("order:3;z-index:2", "order:3;z-index:2");
    cases[layout + "-equal-z"] = pair("order:3;z-index:2", "order:2;z-index:2");
    cases[layout + "-nested"] = pair(
      "z-index:0",
      "",
      '<div style="position:relative;height:40px;z-index:-1;background:green"></div>',
    );
  }
  for (const [id, markup] of Object.entries(cases)) {
    check(id, (page) => checkPixels(page, engine, id, markup));
  }
}
