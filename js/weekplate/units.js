// --- Unit conversion + purchasable pack-size rounding ---
// Ported from the WeekPlate Next.js prototype's src/lib/shoppingList/units.ts
// (same behaviour, no TypeScript types). See consolidate.js for how this
// gets used to merge/subtract ingredient quantities.

const MASS_TO_GRAMS = {
  g: 1, gram: 1, grams: 1,
  kg: 1000, kilogram: 1000, kilograms: 1000,
};

const VOLUME_TO_ML = {
  ml: 1, millilitre: 1, millilitres: 1,
  l: 1000, litre: 1000, litres: 1000,
  tsp: 5, teaspoon: 5, teaspoons: 5,
  tbsp: 15, tablespoon: 15, tablespoons: 15,
  cup: 250, cups: 250,
};

const COUNT_UNITS = new Set(['each', 'whole', 'piece', 'pieces', 'pc', 'unit', 'units']);

// Units with no reliable universal conversion (a "bunch" of coriander vs a
// "bunch" of kale aren't comparable) — kept as their own unit family so at
// least identical units on the same ingredient still merge.
const UNCONVERTIBLE_UNITS = new Set([
  'bunch', 'bunches', 'clove', 'cloves', 'slice', 'slices', 'leaf', 'leaves',
  'can', 'cans', 'tin', 'tins', 'packet', 'packets', 'pack', 'block', 'blocks',
  'rasher', 'rashers', 'sprig', 'sprigs', 'head', 'heads', 'stick', 'sticks',
  'fillet', 'fillets',
]);

export function normalizeUnit(unit) {
  return unit.trim().toLowerCase();
}

export function toBase(quantity, unit) {
  const u = normalizeUnit(unit);
  if (u in MASS_TO_GRAMS) return { family: 'mass', baseUnit: 'g', baseQuantity: quantity * MASS_TO_GRAMS[u] };
  if (u in VOLUME_TO_ML) return { family: 'volume', baseUnit: 'ml', baseQuantity: quantity * VOLUME_TO_ML[u] };
  if (COUNT_UNITS.has(u)) return { family: 'count', baseUnit: 'each', baseQuantity: quantity };
  return { family: 'unconvertible', baseUnit: u, baseQuantity: quantity };
}

function round(n, dp) {
  const factor = 10 ** dp;
  return Math.round(n * factor) / factor;
}

export function fromBase(baseQuantity, baseUnit) {
  if (baseUnit === 'g') {
    return baseQuantity >= 1000 ? { quantity: round(baseQuantity / 1000, 2), unit: 'kg' } : { quantity: round(baseQuantity, 0), unit: 'g' };
  }
  if (baseUnit === 'ml') {
    return baseQuantity >= 1000 ? { quantity: round(baseQuantity / 1000, 2), unit: 'L' } : { quantity: round(baseQuantity, 0), unit: 'mL' };
  }
  if (baseUnit === 'each') {
    return { quantity: round(baseQuantity, 2), unit: 'each' };
  }
  return { quantity: round(baseQuantity, 2), unit: baseUnit };
}

// Purchasable pack-size heuristics keyed by normalized ingredient name.
// Not exhaustive — anything not listed gets generic rounding instead of
// being blocked from checkout.
const PACK_RULES = {
  mince: { incrementBase: 500, note: 'sold in ~500g trays' },
  'beef mince': { incrementBase: 500, note: 'sold in ~500g trays' },
  'chicken mince': { incrementBase: 500, note: 'sold in ~500g trays' },
  'lamb mince': { incrementBase: 500, note: 'sold in ~500g trays' },
  'chicken breast': { incrementBase: 500, note: 'sold by the ~500g pack' },
  'chicken thigh': { incrementBase: 500, note: 'sold by the ~500g pack' },
  bacon: { incrementBase: 175, note: 'sold in ~175g/250g packets' },
  rice: { incrementBase: 1000, note: 'sold in 1kg+ bags' },
  pasta: { incrementBase: 500, note: 'sold in 500g packets' },
  spaghetti: { incrementBase: 500, note: 'sold in 500g packets' },
  flour: { incrementBase: 1000, note: 'sold in 1kg+ bags' },
  'self-raising flour': { incrementBase: 1000, note: 'sold in 1kg+ bags' },
  milk: { incrementBase: 1000, note: 'sold in 1L/2L bottles' },
  'greek yoghurt': { incrementBase: 500, note: 'sold in ~500g tubs' },
  yoghurt: { incrementBase: 500, note: 'sold in ~500g tubs' },
  butter: { incrementBase: 250, note: 'sold in 250g blocks' },
};

export function roundToPackSize(normalizedName, baseQuantity, baseUnit) {
  const rule = PACK_RULES[normalizedName];
  if (rule && baseUnit === 'g') {
    const rounded = Math.ceil(baseQuantity / rule.incrementBase) * rule.incrementBase;
    return { baseQuantity: rounded, note: rule.note };
  }
  if (baseUnit === 'each') {
    return { baseQuantity: Math.ceil(baseQuantity) };
  }
  return { baseQuantity };
}
