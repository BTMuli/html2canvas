import { serializePositionIndependentSvg } from "../replaced-elements/svg-element-container";
jest.mock("../node-parser", () => ({ isHTMLElementNode: () => false }));
describe("SVG image serialization", () => {
  it("removes outer position during serialization and preserves source style", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.style.setProperty("position", "absolute", "important");
    svg.style.left = "20px";
    const serialized = serializePositionIndependentSvg(svg);
    expect(serialized).toContain("position: static");
    expect(svg.style.position).toBe("absolute");
    expect(svg.style.getPropertyPriority("position")).toBe("important");
    expect(svg.style.left).toBe("20px");
  });
});
