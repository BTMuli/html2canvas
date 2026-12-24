import { setClonedBase } from "../document-cloner";
describe("cloned document base URL", () => {
  it("sets an absolute base before other head nodes", () => {
    const doc = document.implementation.createHTMLDocument("clone");
    setClonedBase(doc.documentElement, "https://example.test/assets/");
    expect(doc.head.firstElementChild?.tagName).toBe("BASE");
    expect(doc.querySelector("base")?.getAttribute("href")).toBe("https://example.test/assets/");
  });
  it("updates an existing base rather than duplicating it", () => {
    const doc = document.implementation.createHTMLDocument("clone");
    const base = doc.createElement("base");
    base.setAttribute("href", "./relative/");
    doc.head.appendChild(base);
    setClonedBase(doc.documentElement, "https://example.test/relative/");
    expect(doc.querySelectorAll("base")).toHaveLength(1);
    expect(base.getAttribute("href")).toBe("https://example.test/relative/");
  });
});
