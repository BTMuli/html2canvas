import { LIST_STYLE_TYPE } from "../../../property-descriptors/list-style-type";
import { createCounterText } from "../counter";

describe("list counter styles", () => {
  it("distinguishes Hebrew and Gurmukhi counters without renumbering other styles", () => {
    expect(createCounterText(1, LIST_STYLE_TYPE.GURMUKHI, false)).toBe("\u0a67");
    expect(createCounterText(1, LIST_STYLE_TYPE.HEBREW, false)).toBe("\u05d0");
    expect(LIST_STYLE_TYPE.HIRAGANA).toBe(23);
  });
});
