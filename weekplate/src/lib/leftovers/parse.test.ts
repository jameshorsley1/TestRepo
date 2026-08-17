import { describe, it, expect } from "vitest";
import { parseLeftoverText } from "./parse";

describe("parseLeftoverText", () => {
  it("parses word fractions", () => {
    expect(parseLeftoverText("half a cabbage")).toEqual({ quantity: 0.5, unit: "each", name: "cabbage" });
  });

  it("parses a number with an attached unit", () => {
    expect(parseLeftoverText("400g mince")).toEqual({ quantity: 400, unit: "g", name: "mince" });
  });

  it("parses a bare count", () => {
    expect(parseLeftoverText("3 zucchini")).toEqual({ quantity: 3, unit: "each", name: "zucchini" });
  });

  it("parses a single article as quantity 1", () => {
    expect(parseLeftoverText("a cabbage")).toEqual({ quantity: 1, unit: "each", name: "cabbage" });
  });

  it("leaves unparseable quantities as null rather than guessing", () => {
    expect(parseLeftoverText("some coriander")).toEqual({ quantity: null, unit: null, name: "coriander" });
  });
});
