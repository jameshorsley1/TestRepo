// Ported from src/lib/shoppingList/consolidate.ts — merges ingredient
// lines (every recipe in the week, plus manually added extras) into one
// shopping list: same-ingredient/same-unit-family lines are summed, the
// user's declared leftovers are subtracted first, and remaining
// quantities are rounded up to a purchasable pack size.

import { toBase, fromBase, roundToPackSize } from './units.js';
import { normalizeIngredientName, toDisplayName } from './normalizeName.js';

function groupKey(normalizedName, baseUnit) {
  return `${normalizedName}::${baseUnit}`;
}

/**
 * @param {{name:string, quantity:number, unit:string, aisleCategory:string, source:'RECIPE'|'EXTRA'}[]} ingredientLines
 * @param {{name:string, quantity:?number, unit:?string}[]} leftovers
 */
export function consolidate(ingredientLines, leftovers = []) {
  const groups = new Map();

  for (const line of ingredientLines) {
    const normalizedName = normalizeIngredientName(line.name);
    const base = toBase(line.quantity, line.unit);
    const key = groupKey(normalizedName, base.baseUnit);

    const existing = groups.get(key);
    if (existing) {
      existing.baseQuantity += base.baseQuantity;
      existing.sources.add(line.source);
    } else {
      groups.set(key, {
        normalizedName,
        displayName: toDisplayName(normalizedName),
        baseUnit: base.baseUnit,
        baseQuantity: base.baseQuantity,
        aisleCategory: line.aisleCategory,
        sources: new Set([line.source]),
      });
    }
  }

  const coverageNotes = new Map();
  const fullyCovered = [];

  for (const leftover of leftovers) {
    if (!leftover.quantity || !leftover.unit) continue;
    const normalizedName = normalizeIngredientName(leftover.name);
    const base = toBase(leftover.quantity, leftover.unit);
    const key = groupKey(normalizedName, base.baseUnit);
    const group = groups.get(key);
    if (!group) continue;

    if (base.baseQuantity >= group.baseQuantity) {
      fullyCovered.push({ normalizedName, displayName: group.displayName });
      groups.delete(key);
    } else {
      group.baseQuantity -= base.baseQuantity;
      coverageNotes.set(key, `${leftover.quantity}${leftover.unit} covered by your leftovers`);
    }
  }

  const items = [];
  for (const [key, group] of groups) {
    const rounded = roundToPackSize(group.normalizedName, group.baseQuantity, group.baseUnit);
    const display = fromBase(rounded.baseQuantity, group.baseUnit);
    const source = group.sources.size > 1 ? 'MIXED' : [...group.sources][0];

    items.push({
      normalizedName: group.normalizedName,
      displayName: group.displayName,
      quantity: display.quantity,
      unit: display.unit,
      aisleCategory: group.aisleCategory,
      source,
      packSizeNote: rounded.note,
      leftoverCoverageNote: coverageNotes.get(key),
    });
  }

  items.sort((a, b) => a.displayName.localeCompare(b.displayName));

  return { items, fullyCoveredByLeftovers: fullyCovered };
}
