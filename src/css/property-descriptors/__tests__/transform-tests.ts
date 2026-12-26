import { multiplyMatrices, parseRotate, transform } from "../transform";
import { Parser } from "../../syntax/parser";
import { deepStrictEqual } from "assert";
import { Context } from "../../../core/context";
const parseValue = (value: string) => transform.parse({} as Context, Parser.parseValue(value));

describe("property-descriptors", () => {
  describe("transform", () => {
    it("none", () => deepStrictEqual(parseValue("none"), null));
    it("matrix(1.0, 2.0, 3.0, 4.0, 5.0, 6.0)", () =>
      deepStrictEqual(parseValue("matrix(1.0, 2.0, 3.0, 4.0, 5.0, 6.0)"), [1, 2, 3, 4, 5, 6]));
    it("matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)", () =>
      deepStrictEqual(
        parseValue("matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)"),
        [1, 0, 0, 1, 0, 0],
      ));
  });

  describe("individual rotate", () => {
    it.each([
      ["90deg", Math.PI / 2],
      ["z 90deg", Math.PI / 2],
      ["0.5turn", Math.PI],
      ["100grad", Math.PI / 2],
      ["1.5707963267948966rad", Math.PI / 2],
    ])("parses %s", (value, radians) => {
      const matrix = parseRotate({} as Context, value);
      expect(matrix).not.toBeNull();
      expect(matrix?.[0]).toBeCloseTo(Math.cos(radians));
      expect(matrix?.[1]).toBeCloseTo(Math.sin(radians));
      expect(matrix?.[2]).toBeCloseTo(-Math.sin(radians));
      expect(matrix?.[3]).toBeCloseTo(Math.cos(radians));
    });

    it("composes an independent rotation before the transform list", () => {
      expect(multiplyMatrices([0, 1, -1, 0, 0, 0], [1, 0, 0, 1, 10, 20])).toEqual([
        0, 1, -1, 0, -20, 10,
      ]);
    });

    it.each([undefined, "none", "bogus(10deg)", "rotate(10deg 20deg)"])("ignores %s", (value) => {
      expect(parseRotate({} as Context, value)).toBeNull();
    });
  });
});
