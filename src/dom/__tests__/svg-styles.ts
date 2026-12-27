import { copySVGStyles } from "../svg-styles";

describe("SVG computed style copying", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("keeps explicit SVG paint and graphics properties", () => {
    document.body.innerHTML =
      '<svg><rect id="source" style="fill: red; stroke-width: 2px" /></svg>';
    const source = document.querySelector<SVGRectElement>("#source");
    const target = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    if (!source) throw new Error("Missing source shape");

    copySVGStyles(getComputedStyle(source), target);

    expect(target.style.fill).toBe("red");
    expect(target.style.strokeWidth).toBe("2px");
  });

  it("does not freeze inherited paint on referenced targets", () => {
    document.body.innerHTML = `
      <svg>
        <g id="parent" style="fill: red; color: red">
          <rect id="source" />
        </g>
      </svg>
    `;
    const source = document.querySelector<SVGRectElement>("#source");
    const parent = document.querySelector<SVGGElement>("#parent");
    const target = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    if (!source || !parent) throw new Error("Missing source SVG nodes");

    copySVGStyles(getComputedStyle(source), target, getComputedStyle(parent));

    expect(target.style.fill).toBe("");
    expect(target.style.color).toBe("");
  });
});
