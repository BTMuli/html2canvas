import { Parser } from "../../syntax/parser";
import { Context } from "../../../core/context";
import { scale } from "../scale";
import { translate } from "../translate";

const parseList = (value: string) => Parser.parseValues(value);

describe("individual transform descriptors", () => {
  it.each([
    ["none", null],
    ["12px -4px", [12, -4]],
    ["25%", [25, 0]],
    ["10px 20px 0", null],
    ["calc(25% + 2px) 3px", [27, 3]],
  ])("parses translate %s", (value, expected) => {
    const actual = translate.parse({} as Context, parseList(value));
    if (expected === null) {
      expect(actual).toBeNull();
    } else {
      expect(actual?.map(({ fraction, px }) => 100 * fraction + px)).toEqual(expected);
    }
  });

  it.each([
    ["none", null],
    ["1.5 .5", [1.5, 0.5]],
    ["-1", [-1, -1]],
    ["1 2 3", null],
    ["calc(2)", null],
  ])("parses scale %s", (value, expected) => {
    expect(scale.parse({} as Context, parseList(value))).toEqual(expected);
  });
});
