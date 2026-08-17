import type { Prisma, LeftoverItem } from "@prisma/client";
import type { Recipe as RecipeInput } from "./schema";
import { matchesLeftover } from "./leftoverMatch";

type Tx = Prisma.TransactionClient;

export function recipeCreateData(recipe: RecipeInput): Prisma.RecipeCreateInput {
  return {
    name: recipe.name,
    description: recipe.description,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    servings: recipe.servings,
    cuisine: recipe.cuisine,
    dietFlags: recipe.dietFlags,
    steps: recipe.steps,
    caloriesPerServe: recipe.nutrition.caloriesPerServe,
    proteinGramsPerServe: Math.round(recipe.nutrition.proteinGramsPerServe),
    carbsGramsPerServe: Math.round(recipe.nutrition.carbsGramsPerServe),
    fatGramsPerServe: Math.round(recipe.nutrition.fatGramsPerServe),
    usesLeftovers: recipe.usesLeftovers,
    usedLeftoverNames: recipe.usedLeftoverNames,
    ingredients: {
      create: recipe.ingredients.map((ing) => ({
        name: ing.name,
        normalizedName: ing.name.trim().toLowerCase(),
        quantity: ing.quantity,
        unit: ing.unit,
        aisleCategory: ing.aisleCategory,
        notes: ing.notes,
      })),
    },
  };
}

export async function createRecipe(tx: Tx, recipe: RecipeInput) {
  return tx.recipe.create({ data: recipeCreateData(recipe) });
}

/**
 * After a generation/swap call, reconcile the household's declared
 * leftovers against what the model said it used or couldn't place:
 * - referenced in a recipe's usedLeftoverNames -> USED, tied to this plan
 * - listed in unplaceableLeftovers -> UNPLACEABLE, with the model's reason
 * - otherwise left untouched (still available for a future swap/plan)
 */
export async function reconcileLeftovers(
  tx: Tx,
  leftovers: LeftoverItem[],
  mealPlanId: string,
  usedLeftoverNames: string[],
  unplaceable: Array<{ item: string; reason: string }>
) {
  for (const leftover of leftovers) {
    const usedMatch = usedLeftoverNames.find((n) => matchesLeftover(n, leftover.rawText));
    if (usedMatch) {
      await tx.leftoverItem.update({
        where: { id: leftover.id },
        data: { status: "USED", mealPlanId },
      });
      continue;
    }

    const unplaceableMatch = unplaceable.find((u) => matchesLeftover(u.item, leftover.rawText));
    if (unplaceableMatch) {
      await tx.leftoverItem.update({
        where: { id: leftover.id },
        data: {
          status: "UNPLACEABLE",
          unplaceableReason: unplaceableMatch.reason,
          mealPlanId,
        },
      });
    }
  }
}
