import { parseClipPath } from "../clip-path";

describe("computed polygon clip paths", () => {
  it("preserves percentage bases and signed pixel offsets on both axes", () => {
    expect(
      parseClipPath("polygon(0 0, calc(100% - 15px) 0, 100% calc(2.5px + 50%), -4px 120%)"),
    ).toEqual({
      box: "border-box",
      fillRule: "nonzero",
      points: [
        [
          { fraction: 0, px: 0 },
          { fraction: 0, px: 0 },
        ],
        [
          { fraction: 1, px: -15 },
          { fraction: 0, px: 0 },
        ],
        [
          { fraction: 1, px: 0 },
          { fraction: 0.5, px: 2.5 },
        ],
        [
          { fraction: 0, px: -4 },
          { fraction: 1.2, px: 0 },
        ],
      ],
    });
  });

  it("accepts a reference box on either side of the shape", () => {
    const shape = "polygon(evenodd, 0px 0%, 100% 0px, 50% 100%)";
    expect(parseClipPath("content-box " + shape)).toMatchObject({
      box: "content-box",
      fillRule: "evenodd",
    });
    expect(parseClipPath(shape + " padding-box")?.box).toBe("padding-box");
    expect(parseClipPath("polygon(nonzero, 0 0, 1px 0, 0 1px)")?.fillRule).toBe("nonzero");
  });

  it.each([
    undefined,
    "none",
    "url(#mask)",
    "circle(50%)",
    "polygon()",
    "polygon(0 0, 100% 0, 50%)",
    "polygon(0 0,, 100% 0, 50% 100%)",
    "polygon(0 0, 100% 0, 50% 100%,)",
    "polygon(0 0, 100% 0, calc(5px * 2) 100%)",
    "polygon(0 0, 100% 0, 50% 100%) margin-box",
  ])("ignores unsupported or invalid shapes without partial clipping: %s", (value) => {
    expect(parseClipPath(value)).toBeNull();
  });
});

describe("computed inset clip paths", () => {
  it("expands one to four inset offsets and preserves mixed units", () => {
    expect(parseClipPath("inset(10px 20% 30px 40%) content-box")).toMatchObject({
      type: "inset",
      box: "content-box",
      insets: [
        { fraction: 0, px: 10 },
        { fraction: 0.2, px: 0 },
        { fraction: 0, px: 30 },
        { fraction: 0.4, px: 0 },
      ],
    });
    expect(parseClipPath("padding-box inset(5% 12px)")).toMatchObject({
      type: "inset",
      box: "padding-box",
      insets: [
        { fraction: 0.05, px: 0 },
        { fraction: 0, px: 12 },
        { fraction: 0.05, px: 0 },
        { fraction: 0, px: 12 },
      ],
    });
  });

  it("parses separate horizontal and vertical rounded radii", () => {
    expect(parseClipPath("inset(8px round 10% 12px / 4px 6%)")).toMatchObject({
      type: "inset",
      radii: [
        { x: { fraction: 0.1, px: 0 }, y: { fraction: 0, px: 4 } },
        { x: { fraction: 0, px: 12 }, y: { fraction: 0.06, px: 0 } },
        { x: { fraction: 0.1, px: 0 }, y: { fraction: 0, px: 4 } },
        { x: { fraction: 0, px: 12 }, y: { fraction: 0.06, px: 0 } },
      ],
    });
  });

  it.each(["inset()", "inset(1px 2px 3px 4px 5px)", "inset(1px round)", "inset(1px round 2px /)"])(
    "rejects malformed inset syntax: %s",
    (value) => {
      expect(parseClipPath(value)).toBeNull();
    },
  );
});
