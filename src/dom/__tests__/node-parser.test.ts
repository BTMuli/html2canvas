jest.mock("../element-container", () => {
  class ElementContainer {
    readonly styles = {
      createsStackingContext: () => false,
      isPositionedWithZIndex: () => false,
      isPositioned: () => false,
      isFloating: () => false,
      isSubtreeVisible: () => true,
      lineClamp: 0,
      overflowX: "visible",
      textOverflow: "clip",
    };
    readonly textNodes: Array<{ text: string }> = [];
    readonly elements: Array<ElementContainer> = [];
    flags = 0;

    constructor(_context: unknown, _element: Element) {}
  }

  return {
    ElementContainer,
    FLAGS: {
      CREATES_REAL_STACKING_CONTEXT: 1 << 2,
      CREATES_STACKING_CONTEXT: 1 << 1,
      IS_LIST_OWNER: 1 << 3,
    },
  };
});

jest.mock("../text-container", () => ({
  TextContainer: class {
    readonly text: string;

    constructor(_context: unknown, node: Text) {
      this.text = node.data;
    }
  },
}));

import { parseTree } from "../node-parser";

type ParsedContainer = {
  textNodes: Array<{ text: string }>;
  elements: Array<ParsedContainer>;
};

const collectTexts = (container: ParsedContainer, acc: Array<string> = []): Array<string> => {
  for (const textNode of container.textNodes) acc.push(textNode.text);
  for (const child of container.elements) collectTexts(child, acc);
  return acc;
};

const parseDetails = (markup: string): Array<string> => {
  const parent = document.createElement("div");
  parent.innerHTML = markup;
  document.body.appendChild(parent);
  try {
    return collectTexts(parseTree(null as never, parent));
  } finally {
    parent.remove();
  }
};

describe("parseTree with <details>", () => {
  it("keeps only the first summary of a closed element", () => {
    expect(
      parseDetails(
        "<details><html2canvaspseudoelement>pseudo</html2canvaspseudoelement>loose<p>before</p><summary>title</summary><summary>second</summary><p>body</p></details>after",
      ),
    ).toEqual(["after", "pseudo", "title"]);
  });

  it("skips an open element nested in a closed one", () => {
    expect(
      parseDetails(
        "<details><summary>outer</summary><details open><summary>inner</summary>body</details></details>",
      ),
    ).toEqual(["outer"]);
  });

  it("keeps the contents of an open element", () => {
    expect(
      parseDetails("<details open><summary>title</summary><p>body</p>loose</details>"),
    ).toEqual(["loose", "title", "body"]);
  });

  it("applies when the closed element is the capture target", () => {
    const details = document.createElement("details");
    details.innerHTML = "<summary>title</summary><p>body</p>";
    document.body.appendChild(details);
    try {
      expect(collectTexts(parseTree(null as never, details))).toEqual(["title"]);
    } finally {
      details.remove();
    }
  });

  it("keeps closed contents that the page makes visible", () => {
    const style = document.createElement("style");
    style.textContent = "details:not([open])::details-content { content-visibility: visible }";
    document.head.appendChild(style);
    const originalCss = window.CSS;
    const originalGetComputedStyle = window.getComputedStyle.bind(window);
    Object.defineProperty(window, "CSS", {
      configurable: true,
      value: { supports: () => true },
    });
    const getComputedStyle = jest
      .spyOn(window, "getComputedStyle")
      .mockImplementation((element, pseudoElement) => {
        if (pseudoElement === "::details-content") {
          return { contentVisibility: "visible" } as CSSStyleDeclaration;
        }
        return originalGetComputedStyle(element, pseudoElement);
      });
    try {
      expect(parseDetails("<details><summary>title</summary><p>body</p></details>")).toEqual([
        "title",
        "body",
      ]);
    } finally {
      getComputedStyle.mockRestore();
      Object.defineProperty(window, "CSS", {
        configurable: true,
        value: originalCss,
      });
      style.remove();
    }
  });
});
