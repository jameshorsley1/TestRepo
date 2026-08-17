import type { LeftoverItem, Preferences } from "@prisma/client";
import { MEAL_TYPES } from "./schema";

const DIET_FLAG_TEXT: Record<string, string> = {
  VEGETARIAN: "vegetarian",
  VEGAN: "vegan",
  GLUTEN_FREE: "gluten-free",
  DAIRY_FREE: "dairy-free",
  NUT_FREE: "nut-free (strict — no tree nuts or peanuts, including trace risk items like satay sauce)",
  HALAL: "halal",
  KOSHER: "kosher",
  LOW_CARB: "low-carb",
  PESCATARIAN: "pescatarian",
};

export function mealTypesToGenerate(prefs: Preferences): Array<"BREAKFAST" | "LUNCH" | "DINNER"> {
  const types: Array<"BREAKFAST" | "LUNCH" | "DINNER"> = [];
  if (prefs.planBreakfast) types.push("BREAKFAST");
  if (prefs.planLunch) types.push("LUNCH");
  if (prefs.planDinner) types.push("DINNER");
  return types.length ? types : ["DINNER"];
}

export function buildPreferencesSection(prefs: Preferences): string {
  const lines: string[] = [];
  lines.push(`Household size: ${prefs.householdSize} people.`);

  if (prefs.dietFlags.length) {
    lines.push(
      `Dietary requirements (hard constraints, every recipe must comply): ${prefs.dietFlags
        .map((f) => DIET_FLAG_TEXT[f] ?? f)
        .join(", ")}.`
    );
  }
  if (prefs.dislikedIngredients.length) {
    lines.push(`Never use these disliked ingredients: ${prefs.dislikedIngredients.join(", ")}.`);
  }
  if (prefs.cuisinePreferences.length) {
    lines.push(`Preferred cuisines (favour these, but variety across the week is good): ${prefs.cuisinePreferences.join(", ")}.`);
  }
  if (prefs.weeklyBudgetAudCents) {
    lines.push(
      `Weekly grocery budget target: approximately AUD $${(prefs.weeklyBudgetAudCents / 100).toFixed(2)} for all meals combined — favour everyday, reasonably priced Australian supermarket ingredients over expensive specialty items.`
    );
  }
  lines.push(`Each recipe's prep + cook time combined must not exceed ${prefs.maxMinutesPerMeal} minutes.`);

  const meals = mealTypesToGenerate(prefs);
  lines.push(`Plan these meal types for all 7 days: ${meals.join(", ")}.`);

  return lines.join("\n");
}

export function buildLeftoversSection(leftovers: LeftoverItem[]): string {
  if (!leftovers.length) {
    return "The user has not declared any leftover ingredients to use up this week.";
  }
  const list = leftovers.map((l) => `- ${l.rawText}`).join("\n");
  return [
    "The user has these leftover/on-hand ingredients they want prioritised this week — actively build one or more recipes around each of them rather than treating them as optional garnishes. For every item below, either use it in at least one recipe (list it verbatim in that recipe's usedLeftoverNames) or, only if it genuinely cannot be reasonably worked in, include it in unplaceableLeftovers with a specific reason (e.g. conflicts with a dietary requirement, or doesn't fit any sensible dish this week):",
    list,
  ].join("\n");
}

export const AU_NAMING_INSTRUCTION =
  "Use Australian grocery naming and units throughout (e.g. 'capsicum' not 'bell pepper', 'coriander' not 'cilantro', 'mince' not 'ground beef', 'zucchini', 'rocket'; metric units like g/kg/mL/L, not cups/oz/lb where a metric weight is more natural for a shopping list). Ingredient quantities should be per the recipe's stated servings, scaled so the recipe serves the household size given.";

export function buildWeeklyPlanPrompt(prefs: Preferences, leftovers: LeftoverItem[]): string {
  return [
    "You are generating a 7-day meal plan for an Australian household, to be turned into a supermarket shopping list.",
    buildPreferencesSection(prefs),
    "",
    buildLeftoversSection(leftovers),
    "",
    AU_NAMING_INSTRUCTION,
    "",
    "Call the return_meal_plan tool with the full structured plan. Include one entry in `meals` for every (day, mealType) combination across all 7 days (day 0-6) for each requested meal type — that's 7 x number-of-meal-types entries in total. Vary recipes across the week (don't repeat the same dish).",
  ].join("\n");
}

export function buildSwapPrompt(
  prefs: Preferences,
  leftovers: LeftoverItem[],
  day: number,
  mealType: string,
  restOfWeekRecipeNames: string[]
): string {
  return [
    `You are replacing a single meal slot in an Australian household's 7-day meal plan: day ${day} (0-indexed), meal type ${mealType}.`,
    buildPreferencesSection(prefs),
    "",
    buildLeftoversSection(leftovers),
    "",
    restOfWeekRecipeNames.length
      ? `The rest of the week already includes: ${restOfWeekRecipeNames.join(", ")}. Pick something different from these for variety.`
      : "",
    "",
    AU_NAMING_INSTRUCTION,
    "",
    "Call the return_swapped_meal tool with a single replacement recipe for just this slot.",
  ]
    .filter(Boolean)
    .join("\n");
}
