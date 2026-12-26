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
    "inset(50%)",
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
