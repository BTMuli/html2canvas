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

  it("filters the outer SVG only once and preserves its inner filters", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.style.setProperty("filter", "brightness(0.35)", "important");
    svg.innerHTML = '<rect width="10" height="10" filter="url(#shadow)"/>';
    const serialized = serializePositionIndependentSvg(svg, true);
    expect(serialized).toContain("filter: none");
    expect(serialized).toContain('filter="url(#shadow)"');
    expect(svg.style.filter).toBe("brightness(0.35)");
    expect(svg.style.getPropertyPriority("filter")).toBe("important");
  });
});
