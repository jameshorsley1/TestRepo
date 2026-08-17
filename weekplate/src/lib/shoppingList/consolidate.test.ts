import { describe, it, expect } from "vitest";
import { consolidate } from "./consolidate";
import { toBase, fromBase, roundToPackSize } from "./units";
import { normalizeIngredientName } from "./normalizeName";

describe("normalizeIngredientName", () => {
  it("lowercases, trims and strips simple plurals", () => {
    expect(normalizeIngredientName("Onions")).toBe("onion");
    expect(normalizeIngredientName("  Brown Onion ")).toBe("brown onion");
  });

  it("does not mangle already-singular words ending in s", () => {
    expect(normalizeIngredientName("Couscous")).toBe("couscous");
    expect(normalizeIngredientName("Hummus")).toBe("hummus");
  });

  it("maps common US/UK synonyms to AU naming", () => {
    expect(normalizeIngredientName("Bell Pepper")).toBe("capsicum");
    expect(normalizeIngredientName("Cilantro")).toBe("coriander");
  });
});

describe("unit conversion", () => {
  it("converts mass units to a grams base", () => {
    expect(toBase(1, "kg")).toEqual({ family: "mass", baseUnit: "g", baseQuantity: 1000 });
    expect(toBase(250, "g")).toEqual({ family: "mass", baseUnit: "g", baseQuantity: 250 });
  });

  it("converts volume units to a millilitre base", () => {
    expect(toBase(2, "cup")).toEqual({ family: "volume", baseUnit: "ml", baseQuantity: 500 });
    expect(toBase(1, "L")).toEqual({ family: "volume", baseUnit: "ml", baseQuantity: 1000 });
  });

  it("treats unknown units as their own unconvertible family", () => {
    expect(toBase(2, "bunch")).toEqual({ family: "unconvertible", baseUnit: "bunch", baseQuantity: 2 });
  });

  it("pretty-prints grams back to kg over 1000", () => {
    expect(fromBase(1500, "g")).toEqual({ quantity: 1.5, unit: "kg" });
    expect(fromBase(250, "g")).toEqual({ quantity: 250, unit: "g" });
  });

  it("rounds mince up to the nearest 500g pack", () => {
    expect(roundToPackSize("mince", 620, "g")).toEqual({ baseQuantity: 1000, note: "sold in ~500g trays" });
    expect(roundToPackSize("mince", 500, "g")).toEqual({ baseQuantity: 500, note: "sold in ~500g trays" });
  });

  it("rounds fractional 'each' counts up to a whole item", () => {
    expect(roundToPackSize("onion", 2.5, "each")).toEqual({ baseQuantity: 3 });
  });
});

describe("consolidate", () => {
  it("merges duplicate ingredients across recipes by summing quantities", () => {
    const { items } = consolidate([
      { name: "onion", quantity: 2, unit: "each", aisleCategory: "PRODUCE", source: "RECIPE" },
      { name: "onions", quantity: 1, unit: "each", aisleCategory: "PRODUCE", source: "RECIPE" },
    ]);

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ displayName: "Onion", quantity: 3, unit: "each" });
  });

  it("keeps different unit families for the same ingredient separate", () => {
    const { items } = consolidate([
      { name: "tomato", quantity: 3, unit: "each", aisleCategory: "PRODUCE", source: "RECIPE" },
      { name: "diced tomato", quantity: 400, unit: "g", aisleCategory: "PANTRY", source: "RECIPE" },
    ]);

    // "tomato" and "diced tomato" normalize differently, so they don't
    // collapse into one nonsensical merged line.
    expect(items).toHaveLength(2);
  });

  it("subtracts a leftover from the amount to purchase without going below zero", () => {
    const { items, fullyCoveredByLeftovers } = consolidate(
      [{ name: "mince", quantity: 600, unit: "g", aisleCategory: "MEAT_SEAFOOD", source: "RECIPE" }],
      [{ name: "mince", quantity: 400, unit: "g" }]
    );

    expect(fullyCoveredByLeftovers).toHaveLength(0);
    expect(items[0].leftoverCoverageNote).toMatch(/covered by your leftovers/);
    // 600g needed - 400g leftover = 200g remaining, rounded up to a 500g pack.
    expect(items[0]).toMatchObject({ quantity: 500, unit: "g" });
  });

  it("drops an item entirely when leftovers fully cover what's needed", () => {
    const { items, fullyCoveredByLeftovers } = consolidate(
      [{ name: "zucchini", quantity: 2, unit: "each", aisleCategory: "PRODUCE", source: "RECIPE" }],
      [{ name: "zucchini", quantity: 3, unit: "each" }]
    );

    expect(items).toHaveLength(0);
    expect(fullyCoveredByLeftovers).toEqual([{ normalizedName: "zucchini", displayName: "Zucchini" }]);
  });

  it("marks an item MIXED when it comes from both a recipe and a manual extra", () => {
    const { items } = consolidate([
      { name: "milk", quantity: 500, unit: "ml", aisleCategory: "DAIRY_EGGS", source: "RECIPE" },
      { name: "milk", quantity: 1, unit: "L", aisleCategory: "DAIRY_EGGS", source: "EXTRA" },
    ]);

    expect(items).toHaveLength(1);
    expect(items[0].source).toBe("MIXED");
    expect(items[0]).toMatchObject({ quantity: 1.5, unit: "L" });
  });

  it("sorts the final list alphabetically by display name", () => {
    const { items } = consolidate([
      { name: "zucchini", quantity: 1, unit: "each", aisleCategory: "PRODUCE", source: "RECIPE" },
      { name: "apple", quantity: 1, unit: "each", aisleCategory: "PRODUCE", source: "RECIPE" },
    ]);

    expect(items.map((i) => i.displayName)).toEqual(["Apple", "Zucchini"]);
  });
});
