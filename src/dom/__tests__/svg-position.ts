import { serializePositionIndependentSvg } from "../replaced-elements/svg-element-container";

jest.mock("../node-parser", () => ({ isHTMLElementNode: () => false }));

describe("SVG image serialization", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("removes outer layout offsets during serialization and preserves the source", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.style.setProperty("position", "absolute", "important");
    svg.style.left = "20px";

    const serialized = serializePositionIndependentSvg(svg);

    expect(serialized).not.toContain("position: absolute");
    expect(serialized).not.toContain("left: 20px");
    expect(svg.style.position).toBe("absolute");
    expect(svg.style.getPropertyPriority("position")).toBe("important");
    expect(svg.style.left).toBe("20px");
  });

  it("sets measured dimensions only on the serialized copy", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "50%");

    const serialized = serializePositionIndependentSvg(svg, false, { width: 120, height: 40 });

    expect(serialized).toContain('width="120px"');
    expect(serialized).toContain('height="40px"');
    expect(svg.getAttribute("width")).toBe("100%");
    expect(svg.getAttribute("height")).toBe("50%");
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

  it("copies same-document use targets and their referenced definitions", () => {
    document.body.innerHTML = `
      <svg id="sprite" width="0" height="0">
        <defs>
          <linearGradient id="paint"><stop stop-color="blue"/></linearGradient>
          <symbol id="shape" viewBox="0 0 10 10">
            <rect width="10" height="10" fill="url(#paint)"/>
          </symbol>
        </defs>
      </svg>
      <svg id="target" width="10" height="10"><use href="#shape"/></svg>
    `;
    const target = document.querySelector<SVGSVGElement>("#target");
    if (!target) throw new Error("Missing target SVG");

    const serialized = serializePositionIndependentSvg(target);

    expect(serialized).toContain('<symbol id="shape"');
    expect(serialized).toContain('<linearGradient id="paint"');
    expect(serialized.match(/id="shape"/g)).toHaveLength(1);
    expect(serialized.match(/id="paint"/g)).toHaveLength(1);
  });

  it("deduplicates cyclic use references", () => {
    document.body.innerHTML = `
      <svg id="sprite" width="0" height="0">
        <defs>
          <symbol id="first"><use href="#second"/></symbol>
          <symbol id="second"><use href="#first"/></symbol>
        </defs>
      </svg>
      <svg id="target" width="10" height="10"><use href="#first"/></svg>
    `;
    const target = document.querySelector<SVGSVGElement>("#target");
    if (!target) throw new Error("Missing target SVG");

    const serialized = serializePositionIndependentSvg(target);

    expect(serialized.match(/id="first"/g)).toHaveLength(1);
    expect(serialized.match(/id="second"/g)).toHaveLength(1);
  });

  it("copies overlapping definitions once regardless of reference order", () => {
    document.body.innerHTML = `
      <svg><defs><g id="parent"><rect id="child"/></g><path id="unrelated"/></defs></svg>
      <svg id="target"><use href="#child"/><use href="#parent"/><use href="#missing"/>
        <use href="external.svg#unrelated"/><use href="#parent"/></svg>
    `;
    const target = document.querySelector<SVGSVGElement>("#target");
    if (!target) throw new Error("Missing target SVG");
    const serialized = serializePositionIndependentSvg(target);
    expect(serialized.match(/id="child"/g)).toHaveLength(1);
    expect(serialized.match(/id="parent"/g)).toHaveLength(1);
    expect(serialized).not.toContain('id="unrelated"');
    expect(serialized).not.toContain('id="missing"');
  });
});
