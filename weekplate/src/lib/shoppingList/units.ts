/**
 * Small, deliberately non-exhaustive unit-conversion and pack-size layer.
 *
 * Recipe ingredients arrive with whatever unit the recipe generator used
 * ("g", "kg", "tbsp", "each", "bunch", ...). To merge "2 onions" + "1 onion"
 * into "3 onions", or "300g mince" + "1 serving of 400g mince" into a
 * purchasable "1kg mince", everything is first converted into one of three
 * base unit families, summed, then rounded up to a real pack size.
 */

export type UnitFamily = "mass" | "volume" | "count" | "unconvertible";

export interface BaseQuantity {
  family: UnitFamily;
  /** grams for mass, millilitres for volume, count for "count", or the
   * original unit string for "unconvertible" units (bunch, clove, slice...). */
  baseUnit: string;
  baseQuantity: number;
}

const MASS_TO_GRAMS: Record<string, number> = {
  g: 1,
  gram: 1,
  grams: 1,
  kg: 1000,
  kilogram: 1000,
  kilograms: 1000,
};

const VOLUME_TO_ML: Record<string, number> = {
  ml: 1,
  millilitre: 1,
  millilitres: 1,
  l: 1000,
  litre: 1000,
  litres: 1000,
  tsp: 5,
  teaspoon: 5,
  teaspoons: 5,
  tbsp: 15,
  tablespoon: 15,
  tablespoons: 15,
  cup: 250,
  cups: 250,
};

const COUNT_UNITS = new Set([
  "each",
  "whole",
  "piece",
  "pieces",
  "pc",
  "unit",
  "units",
]);

// Units that have no reliable universal conversion (a "bunch" of coriander
// vs a "bunch" of kale aren't comparable) — kept as their own unit family
// so at least identical units on the same ingredient still merge.
const UNCONVERTIBLE_UNITS = new Set([
  "bunch",
  "bunches",
  "clove",
  "cloves",
  "slice",
  "slices",
  "can",
  "cans",
  "tin",
  "tins",
  "packet",
  "packets",
  "pack",
  "block",
  "blocks",
  "rasher",
  "rashers",
  "sprig",
  "sprigs",
  "head",
  "heads",
  "stick",
  "sticks",
  "fillet",
  "fillets",
]);

export function normalizeUnit(unit: string): string {
  return unit.trim().toLowerCase();
}

export function toBase(quantity: number, unit: string): BaseQuantity {
  const u = normalizeUnit(unit);

  if (u in MASS_TO_GRAMS) {
    return { family: "mass", baseUnit: "g", baseQuantity: quantity * MASS_TO_GRAMS[u] };
  }
  if (u in VOLUME_TO_ML) {
    return { family: "volume", baseUnit: "ml", baseQuantity: quantity * VOLUME_TO_ML[u] };
  }
  if (COUNT_UNITS.has(u)) {
    return { family: "count", baseUnit: "each", baseQuantity: quantity };
  }
  // Unknown or intentionally-unconvertible unit: treat the unit string
  // itself as the base unit so quantities in the *same* unit still sum.
  return { family: "unconvertible", baseUnit: u, baseQuantity: quantity };
}

/** Pretty-prints a base quantity back into a human/shopping-friendly unit. */
export function fromBase(baseQuantity: number, baseUnit: string): { quantity: number; unit: string } {
  if (baseUnit === "g") {
    if (baseQuantity >= 1000) {
      return { quantity: round(baseQuantity / 1000, 2), unit: "kg" };
    }
    return { quantity: round(baseQuantity, 0), unit: "g" };
  }
  if (baseUnit === "ml") {
    if (baseQuantity >= 1000) {
      return { quantity: round(baseQuantity / 1000, 2), unit: "L" };
    }
    return { quantity: round(baseQuantity, 0), unit: "mL" };
  }
  if (baseUnit === "each") {
    return { quantity: round(baseQuantity, 2), unit: "each" };
  }
  return { quantity: round(baseQuantity, 2), unit: baseUnit };
}

function round(n: number, dp: number): number {
  const factor = 10 ** dp;
  return Math.round(n * factor) / factor;
}

/**
 * Purchasable pack-size heuristics keyed by normalized ingredient name.
 * Not exhaustive — anything not listed here just gets sensible generic
 * rounding (whole numbers for "each", nearest 50g for bulk mass, etc.)
 * rather than being blocked from checkout.
 */
interface PackRule {
  /** Round the base quantity up to the nearest multiple of this many base units. */
  incrementBase: number;
  note?: string;
}

const PACK_RULES: Record<string, PackRule> = {
  mince: { incrementBase: 500, note: "sold in ~500g trays" },
  "beef mince": { incrementBase: 500, note: "sold in ~500g trays" },
  "chicken mince": { incrementBase: 500, note: "sold in ~500g trays" },
  "chicken breast": { incrementBase: 500, note: "sold by the ~500g pack" },
  "chicken thigh": { incrementBase: 500, note: "sold by the ~500g pack" },
  bacon: { incrementBase: 175, note: "sold in ~175g/250g packets" },
  rice: { incrementBase: 1000, note: "sold in 1kg+ bags" },
  pasta: { incrementBase: 500, note: "sold in 500g packets" },
  flour: { incrementBase: 1000, note: "sold in 1kg+ bags" },
  milk: { incrementBase: 1000, note: "sold in 1L/2L bottles" },
  "greek yoghurt": { incrementBase: 500, note: "sold in ~500g tubs" },
  yoghurt: { incrementBase: 500, note: "sold in ~500g tubs" },
  butter: { incrementBase: 250, note: "sold in 250g blocks" },
};

/** Purely-count-unit ingredients where fractional counts should round up (e.g. "half an onion" -> buy 1). */
export function roundToPackSize(
  normalizedName: string,
  baseQuantity: number,
  baseUnit: string
): { baseQuantity: number; note?: string } {
  const rule = PACK_RULES[normalizedName];
  if (rule && baseUnit === "g") {
    const rounded = Math.ceil(baseQuantity / rule.incrementBase) * rule.incrementBase;
    return { baseQuantity: rounded, note: rule.note };
  }
  if (baseUnit === "each") {
    return { baseQuantity: Math.ceil(baseQuantity) };
  }
  return { baseQuantity };
}
