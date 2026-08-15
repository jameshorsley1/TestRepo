// --- Local, LLM-free meal plan generator ---
//
// Picks recipes from js/weekplate/recipes.js instead of calling an LLM.
// Mirrors the structure of the WeekPlate Next.js prototype's
// src/lib/llm/generatePlan.ts / swapSlot.ts (same "try to place leftovers
// first, explain what couldn't be placed" behaviour) but as a scoring
// function over a fixed dataset rather than a model call.
//
// Meal-prep / batch cooking: each meal type has a "batch size" in days
// (prefs.<mealType>BatchDays). A batch size of 1 means cook fresh every
// time (the original behaviour); a batch size of N means one recipe is
// picked and scaled to cover N consecutive days, cooked once on the first
// day and eaten as leftovers on the rest — those continuation days don't
// need fresh ingredients, so the shopping-list builder must only count
// ingredients from the first (cooking) day of each batch (see
// `isBatchLeftover` on each slot, and main.js's buildShoppingListItems).

import { RECIPES } from './recipes.js';

const MEAL_TYPE_ORDER = ['BREAKFAST', 'LUNCH', 'DINNER'];
const TOTAL_DAYS = 7;

function mealTypesToGenerate(prefs) {
  const types = [];
  if (prefs.planBreakfast) types.push('BREAKFAST');
  if (prefs.planLunch) types.push('LUNCH');
  if (prefs.planDinner) types.push('DINNER');
  return types.length ? types : ['DINNER'];
}

function batchDaysFor(prefs, mealType) {
  const raw =
    mealType === 'BREAKFAST' ? prefs.breakfastBatchDays :
    mealType === 'LUNCH' ? prefs.lunchBatchDays :
    prefs.dinnerBatchDays;
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.max(1, Math.min(TOTAL_DAYS, n)) : 1;
}

/** Splits 7 days into consecutive batches of `batchSize` (last one may be shorter). */
function buildBatchRanges(batchSize) {
  const ranges = [];
  let day = 0;
  while (day < TOTAL_DAYS) {
    const length = Math.min(batchSize, TOTAL_DAYS - day);
    ranges.push({ startDay: day, length });
    day += length;
  }
  return ranges;
}

function words(text) {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !/^\d+$/.test(w))
  );
}

// Loose, order-independent overlap match — "beef mince" leftover matches
// a recipe ingredient named "beef mince" OR just "mince", and vice versa.
function namesOverlap(a, b) {
  const wa = words(a);
  const wb = words(b);
  if (!wa.size || !wb.size) return false;
  for (const w of wa) if (wb.has(w)) return true;
  return false;
}

function passesHardFilters(recipe, prefs) {
  const requiredDiets = prefs.dietFlags || [];
  if (!requiredDiets.every((flag) => recipe.dietFlags.includes(flag))) return false;

  const disliked = (prefs.dislikedIngredients || []).map((d) => d.toLowerCase().trim()).filter(Boolean);
  if (disliked.length) {
    const hasDisliked = recipe.ingredients.some((ing) =>
      disliked.some((d) => ing.name.toLowerCase().includes(d))
    );
    if (hasDisliked) return false;
  }

  if (recipe.prepMinutes + recipe.cookMinutes > prefs.maxMinutesPerMeal) return false;

  return true;
}

function candidateRecipesFor(mealType, eligibleRecipes) {
  return eligibleRecipes.filter((r) => r.mealTypes.includes(mealType));
}

function leftoverCandidates(leftover, recipesForSlot) {
  const name = leftover.parsedName || leftover.rawText;
  return recipesForSlot.filter((r) => r.ingredients.some((ing) => namesOverlap(name, ing.name)));
}

/** Picks the best recipe for a batch: most-unplaced-leftovers-used wins, wired up by the caller. */
function pickBestLeftoverMatch(pool, placeableLeftovers) {
  let best = null;
  let bestCount = 0;
  let usedNames = [];
  for (const recipe of pool) {
    const matches = placeableLeftovers.filter((l) =>
      recipe.ingredients.some((ing) => namesOverlap(l.parsedName || l.rawText, ing.name))
    );
    if (matches.length > bestCount) {
      best = recipe;
      bestCount = matches.length;
      usedNames = matches.map((l) => l.rawText);
    }
  }
  return { recipe: best, usedNames };
}

function pickForVariety(pool, prefs, usedRecipeIdsThisWeek, seed) {
  const notUsedYet = pool.filter((r) => !usedRecipeIdsThisWeek.has(r.id));
  const fromPool = notUsedYet.length ? notUsedYet : pool;
  const cuisineMatches = (prefs.cuisinePreferences || []).length
    ? fromPool.filter((r) => prefs.cuisinePreferences.some((c) => r.cuisine?.toLowerCase() === c.toLowerCase()))
    : [];
  const finalPool = cuisineMatches.length ? cuisineMatches : fromPool;
  return finalPool[seed % finalPool.length];
}

// Scales ingredient quantities for `totalPortions` (household size x how
// many days the batch needs to feed), while `displayServings` (just the
// household size) is what's shown on the recipe card as "N servings" —
// the card also gets a separate meal-prep badge explaining the batch.
function scaleRecipe(recipe, totalPortions, displayServings) {
  const scale = totalPortions / recipe.baseServings;
  return {
    ...recipe,
    servings: displayServings,
    ingredients: recipe.ingredients.map((ing) => ({
      ...ing,
      quantity: roundQuantity(ing.quantity * scale, ing.unit),
    })),
  };
}

function roundQuantity(qty, unit) {
  if (unit === 'each' || unit === 'clove' || unit === 'leaf' || unit === 'slice') {
    return Math.max(1, Math.round(qty * 2) / 2); // nearest half, minimum 1
  }
  return Math.round(qty * 10) / 10;
}

function makeBatchSlots({ mealType, startDay, length, recipe, prefs, usedNames }) {
  const totalPortions = prefs.householdSize * length;
  const scaled = scaleRecipe(recipe, totalPortions, prefs.householdSize);
  const batchId = `${mealType}-${startDay}`;
  const slots = [];
  for (let i = 0; i < length; i++) {
    slots.push({
      day: startDay + i,
      mealType,
      batchId,
      batchStartDay: startDay,
      batchDays: length,
      isBatchLeftover: i > 0,
      recipe: { ...scaled, usesLeftovers: usedNames.length > 0, usedLeftoverNames: usedNames },
    });
  }
  return slots;
}

/**
 * @param {object} prefs
 * @param {object[]} leftovers - { id, rawText, parsedName, parsedQuantity, parsedUnit }
 * @returns {{ slots: object[], unplaceableLeftovers: object[], usedLeftoverIds: Set<string>, missingMealTypes: string[] }}
 */
export function generateWeekPlan(prefs, leftovers) {
  const mealTypes = mealTypesToGenerate(prefs);
  const eligible = RECIPES.filter((r) => passesHardFilters(r, prefs));

  const unusedLeftovers = leftovers.filter((l) => l.status !== 'USED');
  const usedLeftoverIds = new Set();
  const slots = [];
  const missingMealTypesSet = new Set();
  const usedRecipeIdsThisWeek = new Set();

  for (const mealType of mealTypes) {
    const pool = candidateRecipesFor(mealType, eligible);
    if (!pool.length) {
      missingMealTypesSet.add(mealType);
      continue;
    }

    const ranges = buildBatchRanges(batchDaysFor(prefs, mealType));

    for (const range of ranges) {
      // Leftovers can only be worked into the day a batch is actually
      // cooked — a continuation day is just reheating, not a fresh dish.
      const placeableLeftovers = unusedLeftovers.filter(
        (l) => !usedLeftoverIds.has(l.id) && leftoverCandidates(l, pool).length > 0
      );

      let chosen = null;
      let usedNames = [];

      if (placeableLeftovers.length) {
        const best = pickBestLeftoverMatch(pool, placeableLeftovers);
        if (best.recipe) {
          chosen = best.recipe;
          usedNames = best.usedNames;
          for (const l of placeableLeftovers) {
            if (leftoverCandidates(l, [chosen]).length) usedLeftoverIds.add(l.id);
          }
        }
      }

      if (!chosen) {
        chosen = pickForVariety(pool, prefs, usedRecipeIdsThisWeek, range.startDay * 7 + MEAL_TYPE_ORDER.indexOf(mealType));
      }

      usedRecipeIdsThisWeek.add(chosen.id);
      slots.push(...makeBatchSlots({ mealType, startDay: range.startDay, length: range.length, recipe: chosen, prefs, usedNames }));
    }
  }

  const stillUnused = unusedLeftovers.filter((l) => !usedLeftoverIds.has(l.id));
  const unplaceableLeftovers = computeUnplaceableReasons(prefs, stillUnused);

  return {
    slots,
    unplaceableLeftovers,
    usedLeftoverIds,
    missingMealTypes: [...missingMealTypesSet],
  };
}

/**
 * For every leftover still marked unused, explains why it couldn't be
 * placed: either nothing in the (diet/dislike/time-filtered) library uses
 * it at all, or it matched something but there was no free (cooking) slot
 * left. Shared by the initial plan generation and by swapSlot's re-check.
 */
export function computeUnplaceableReasons(prefs, unusedLeftovers) {
  const eligible = RECIPES.filter((r) => passesHardFilters(r, prefs));
  return unusedLeftovers.map((l) => {
    const name = l.parsedName || l.rawText;
    const anyMatch = eligible.some((r) => r.ingredients.some((ing) => namesOverlap(name, ing.name)));
    return {
      item: l.rawText,
      reason: anyMatch
        ? "There wasn't a free cooking day left to fit this in this week."
        : `No recipe in our library uses "${name}" while also meeting your other requirements (diet, dislikes, or time limit).`,
    };
  });
}

export function nextMondayIso() {
  const now = new Date();
  const day = now.getDay(); // 0 = Sunday .. 6 = Saturday
  const daysUntilMonday = (1 - day + 7) % 7; // 0 if today is already Monday
  const next = new Date(now);
  next.setDate(now.getDate() + daysUntilMonday);
  next.setHours(0, 0, 0, 0);
  return next.toISOString();
}

/**
 * Regenerates the whole meal-prep batch that (day, mealType) belongs to
 * (just that one day, if it isn't part of a multi-day batch), trying to
 * keep using whatever leftovers are still unused, and avoiding an exact
 * repeat of the recipe currently used elsewhere in the week.
 *
 * @returns {{ batchId: string, slots: object[] } | null}
 */
export function swapSlot(prefs, leftovers, currentSlots, day, mealType) {
  const clicked = currentSlots.find((s) => s.day === day && s.mealType === mealType);
  if (!clicked) return null;

  const eligible = RECIPES.filter((r) => passesHardFilters(r, prefs));
  const pool = candidateRecipesFor(mealType, eligible);
  if (!pool.length) return null;

  const otherRecipeIds = new Set(
    currentSlots.filter((s) => s.batchId !== clicked.batchId).map((s) => s.recipe.id)
  );

  const unusedLeftovers = leftovers.filter((l) => l.status !== 'USED');
  const placeableLeftovers = unusedLeftovers.filter((l) => leftoverCandidates(l, pool).length > 0);

  const candidatePool = pool.filter((r) => r.id !== clicked.recipe.id);
  const freshPool = candidatePool.filter((r) => !otherRecipeIds.has(r.id));
  const searchPool = freshPool.length ? freshPool : candidatePool.length ? candidatePool : pool;

  let chosen = null;
  let usedNames = [];

  if (placeableLeftovers.length) {
    const best = pickBestLeftoverMatch(searchPool, placeableLeftovers);
    chosen = best.recipe;
    usedNames = best.usedNames;
  }

  if (!chosen) {
    chosen = searchPool[Math.floor(Math.random() * searchPool.length)];
  }

  return {
    batchId: clicked.batchId,
    slots: makeBatchSlots({
      mealType, startDay: clicked.batchStartDay, length: clicked.batchDays, recipe: chosen, prefs, usedNames,
    }),
  };
}
