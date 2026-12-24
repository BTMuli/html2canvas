import { parseBlur } from "../blur";

describe("blur filter parsing", () => {
  it("parses computed pixel radii", () => {
    expect(parseBlur("blur(4.5px)")).toBe(4.5);
    expect(parseBlur("blur()")).toBe(0);
    expect(parseBlur("blur(0)")).toBe(0);
    expect(parseBlur("blur(3px) blur(4px)")).toBe(5);
  });

  it("ignores unsupported filter functions and invalid lengths", () => {
    expect(parseBlur(undefined)).toBeNull();
    expect(parseBlur("none")).toBeNull();
    expect(parseBlur("brightness(0.5)")).toBeNull();
    expect(parseBlur("blur(-1px)")).toBeNull();
    expect(parseBlur("blur(20%)")).toBeNull();
    expect(parseBlur("blur(3px) grayscale(1)")).toBe(3);
  });
});
