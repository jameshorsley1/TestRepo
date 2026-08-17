import { prisma } from "@/lib/db";
import { consolidate, type IngredientLine } from "./consolidate";

/**
 * Shared by the shopping-list JSON API and the plain-text/CSV export
 * route: loads a plan's recipe ingredients + extras + leftovers and runs
 * them through consolidate(). Returns null if the plan doesn't belong to
 * this household.
 */
export async function getConsolidatedShoppingList(planId: string, householdId: string) {
  const plan = await prisma.mealPlan.findFirst({
    where: { id: planId, householdId },
    include: {
      slots: { include: { recipe: { include: { ingredients: true } } } },
      extraItems: true,
    },
  });
  if (!plan) return null;

  const leftovers = await prisma.leftoverItem.findMany({
    where: { householdId, OR: [{ mealPlanId: null }, { mealPlanId: plan.id }] },
  });

  const recipeLines: IngredientLine[] = plan.slots.flatMap((slot) =>
    slot.recipe.ingredients.map((ing) => ({
      name: ing.name,
      quantity: ing.quantity,
      unit: ing.unit,
      aisleCategory: ing.aisleCategory,
      source: "RECIPE" as const,
    }))
  );

  const extraLines: IngredientLine[] = plan.extraItems.map((extra) => ({
    name: extra.name,
    quantity: extra.quantity,
    unit: extra.unit,
    aisleCategory: extra.aisleCategory,
    source: "EXTRA" as const,
  }));

  const leftoverLines = leftovers.map((l) => ({
    name: l.parsedName ?? l.rawText,
    quantity: l.parsedQuantity,
    unit: l.parsedUnit,
  }));

  return { plan, ...consolidate([...recipeLines, ...extraLines], leftoverLines) };
}
