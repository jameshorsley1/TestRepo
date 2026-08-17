import { toBase, fromBase, roundToPackSize } from "./units";
import { normalizeIngredientName, toDisplayName } from "./normalizeName";

export type ItemSource = "RECIPE" | "EXTRA" | "MIXED";

export interface IngredientLine {
  name: string;
  quantity: number;
  unit: string;
  aisleCategory: string;
  source: "RECIPE" | "EXTRA";
}

export interface LeftoverForSubtraction {
  name: string;
  quantity: number | null;
  unit: string | null;
}

export interface ConsolidatedItem {
  normalizedName: string;
  displayName: string;
  quantity: number;
  unit: string;
  aisleCategory: string;
  source: ItemSource;
  packSizeNote?: string;
  leftoverCoverageNote?: string;
}

export interface CoveredByLeftover {
  normalizedName: string;
  displayName: string;
}

export interface ConsolidateResult {
  items: ConsolidatedItem[];
  fullyCoveredByLeftovers: CoveredByLeftover[];
}

interface Group {
  normalizedName: string;
  displayName: string;
  baseUnit: string;
  baseQuantity: number;
  aisleCategory: string;
  sources: Set<"RECIPE" | "EXTRA">;
}

function groupKey(normalizedName: string, baseUnit: string): string {
  return `${normalizedName}::${baseUnit}`;
}

/**
 * Merges ingredient lines (from every recipe in the week, plus manually
 * added extras) into one shopping list: same-ingredient/same-unit-family
 * lines are summed, the user's declared leftovers are subtracted first,
 * and remaining quantities are rounded up to a purchasable pack size.
 *
 * Pure function — no DB/network access — so it's fully unit-testable.
 */
export function consolidate(
  ingredientLines: IngredientLine[],
  leftovers: LeftoverForSubtraction[] = []
): ConsolidateResult {
  const groups = new Map<string, Group>();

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

  const coverageNotes = new Map<string, string>();
  const fullyCovered: CoveredByLeftover[] = [];

  for (const leftover of leftovers) {
    if (!leftover.quantity || !leftover.unit) continue;
    const normalizedName = normalizeIngredientName(leftover.name);
    const base = toBase(leftover.quantity, leftover.unit);
    const key = groupKey(normalizedName, base.baseUnit);
    const group = groups.get(key);
    if (!group) continue; // nothing in the plan needs this leftover's unit family

    if (base.baseQuantity >= group.baseQuantity) {
      // Fully covers what the week's recipes need — don't buy it at all.
      fullyCovered.push({ normalizedName, displayName: group.displayName });
      groups.delete(key);
    } else {
      group.baseQuantity -= base.baseQuantity;
      coverageNotes.set(
        key,
        `${leftover.quantity}${leftover.unit} covered by your leftovers`
      );
    }
  }

  const items: ConsolidatedItem[] = [];
  for (const [key, group] of groups) {
    const rounded = roundToPackSize(group.normalizedName, group.baseQuantity, group.baseUnit);
    const display = fromBase(rounded.baseQuantity, group.baseUnit);

    const source: ItemSource =
      group.sources.size > 1 ? "MIXED" : ([...group.sources][0] as ItemSource);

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
