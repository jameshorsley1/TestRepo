import { normalizeUnit } from "@/lib/shoppingList/units";

export interface ParsedLeftover {
  quantity: number | null;
  unit: string | null;
  name: string;
}

const WORD_FRACTIONS: Record<string, number> = {
  half: 0.5,
  quarter: 0.25,
  third: 1 / 3,
};

const KNOWN_UNIT_WORDS = new Set([
  "g",
  "gram",
  "grams",
  "kg",
  "kilogram",
  "kilograms",
  "ml",
  "millilitre",
  "millilitres",
  "l",
  "litre",
  "litres",
  "tsp",
  "teaspoon",
  "teaspoons",
  "tbsp",
  "tablespoon",
  "tablespoons",
  "cup",
  "cups",
  "each",
  "bunch",
  "bunches",
  "clove",
  "cloves",
  "can",
  "cans",
  "tin",
  "tins",
  "packet",
  "packets",
  "block",
  "blocks",
  "slice",
  "slices",
]);

/**
 * Best-effort free-text parse of a leftover quick-add line, e.g.
 * "half a cabbage" / "400g mince" / "3 zucchini" / "some coriander".
 * Anything it can't confidently parse still gets stored with the raw
 * text intact (see LeftoverItem.rawText) — it's just excluded from the
 * shopping-list subtraction math, which needs a quantity + unit.
 */
export function parseLeftoverText(rawText: string): ParsedLeftover {
  const text = rawText.trim().replace(/\s+/g, " ");
  if (!text) return { quantity: null, unit: null, name: rawText };

  // "half a cabbage" / "half of a loaf of bread" / "quarter an onion"
  const fractionMatch = text.match(/^(half|quarter|third)\s+(?:of\s+)?(?:an?\s+)?(.+)$/i);
  if (fractionMatch) {
    return {
      quantity: WORD_FRACTIONS[fractionMatch[1].toLowerCase()],
      unit: "each",
      name: fractionMatch[2].trim(),
    };
  }

  // "400g mince" / "400 g mince" / "2kg potatoes"
  const numberUnitMatch = text.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)?\s+(.+)$/);
  if (numberUnitMatch) {
    const quantity = parseFloat(numberUnitMatch[1]);
    const maybeUnit = numberUnitMatch[2] ? normalizeUnit(numberUnitMatch[2]) : undefined;
    if (maybeUnit && KNOWN_UNIT_WORDS.has(maybeUnit)) {
      return { quantity, unit: maybeUnit, name: numberUnitMatch[3].trim() };
    }
    // No recognised unit word: treat the whole remainder (including what
    // we guessed was a unit) as the item name, unit defaults to "each".
    const name = [numberUnitMatch[2], numberUnitMatch[3]].filter(Boolean).join(" ").trim();
    return { quantity, unit: "each", name };
  }

  // "3 zucchini" (no separate unit word at all)
  const bareNumberMatch = text.match(/^(\d+(?:\.\d+)?)\s+(.+)$/);
  if (bareNumberMatch) {
    return { quantity: parseFloat(bareNumberMatch[1]), unit: "each", name: bareNumberMatch[2].trim() };
  }

  // "a cabbage" / "an onion"
  const articleMatch = text.match(/^an?\s+(.+)$/i);
  if (articleMatch) {
    return { quantity: 1, unit: "each", name: articleMatch[1].trim() };
  }

  // "some coriander" / anything else unparseable as a quantity.
  const someMatch = text.match(/^some\s+(.+)$/i);
  if (someMatch) {
    return { quantity: null, unit: null, name: someMatch[1].trim() };
  }

  return { quantity: null, unit: null, name: text };
}
