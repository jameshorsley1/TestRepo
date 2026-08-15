// Ported from src/lib/leftovers/parse.ts — best-effort free-text parse of
// a leftover quick-add line, e.g. "half a cabbage" / "400g mince" /
// "3 zucchini". Anything unparseable still keeps its raw text (shown
// verbatim in the UI and sent to the generator) — it's just excluded from
// the shopping-list subtraction math, which needs a quantity + unit.

import { normalizeUnit } from './units.js';

const WORD_FRACTIONS = { half: 0.5, quarter: 0.25, third: 1 / 3 };

const KNOWN_UNIT_WORDS = new Set([
  'g', 'gram', 'grams', 'kg', 'kilogram', 'kilograms',
  'ml', 'millilitre', 'millilitres', 'l', 'litre', 'litres',
  'tsp', 'teaspoon', 'teaspoons', 'tbsp', 'tablespoon', 'tablespoons',
  'cup', 'cups', 'each', 'bunch', 'bunches', 'clove', 'cloves',
  'can', 'cans', 'tin', 'tins', 'packet', 'packets', 'block', 'blocks',
  'slice', 'slices',
]);

export function parseLeftoverText(rawText) {
  const text = rawText.trim().replace(/\s+/g, ' ');
  if (!text) return { quantity: null, unit: null, name: rawText };

  const fractionMatch = text.match(/^(half|quarter|third)\s+(?:of\s+)?(?:an?\s+)?(.+)$/i);
  if (fractionMatch) {
    return { quantity: WORD_FRACTIONS[fractionMatch[1].toLowerCase()], unit: 'each', name: fractionMatch[2].trim() };
  }

  const numberUnitMatch = text.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)?\s+(.+)$/);
  if (numberUnitMatch) {
    const quantity = parseFloat(numberUnitMatch[1]);
    const maybeUnit = numberUnitMatch[2] ? normalizeUnit(numberUnitMatch[2]) : undefined;
    if (maybeUnit && KNOWN_UNIT_WORDS.has(maybeUnit)) {
      return { quantity, unit: maybeUnit, name: numberUnitMatch[3].trim() };
    }
    const name = [numberUnitMatch[2], numberUnitMatch[3]].filter(Boolean).join(' ').trim();
    return { quantity, unit: 'each', name };
  }

  const bareNumberMatch = text.match(/^(\d+(?:\.\d+)?)\s+(.+)$/);
  if (bareNumberMatch) {
    return { quantity: parseFloat(bareNumberMatch[1]), unit: 'each', name: bareNumberMatch[2].trim() };
  }

  const articleMatch = text.match(/^an?\s+(.+)$/i);
  if (articleMatch) {
    return { quantity: 1, unit: 'each', name: articleMatch[1].trim() };
  }

  const someMatch = text.match(/^some\s+(.+)$/i);
  if (someMatch) {
    return { quantity: null, unit: null, name: someMatch[1].trim() };
  }

  return { quantity: null, unit: null, name: text };
}
