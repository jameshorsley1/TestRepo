import type Anthropic from "@anthropic-ai/sdk";
import { prisma } from "@/lib/db";
import { getAnthropicClient, ANTHROPIC_MODEL } from "./client";
import { SWAP_SLOT_TOOL, SwapSlotSchema } from "./schema";
import { buildSwapPrompt } from "./prompt";
import { createRecipe, reconcileLeftovers } from "./persist";

/**
 * Regenerates a single (day, mealType) slot in an existing plan, without
 * touching any other slot. Still tries to place any of the household's
 * leftovers that remain unused/unassigned.
 */
export async function swapMealSlot(mealPlanId: string, day: number, mealType: "BREAKFAST" | "LUNCH" | "DINNER") {
  const plan = await prisma.mealPlan.findUniqueOrThrow({
    where: { id: mealPlanId },
    include: { slots: { include: { recipe: true } } },
  });

  const [prefs, leftovers] = await Promise.all([
    prisma.preferences.upsert({
      where: { householdId: plan.householdId },
      update: {},
      create: { householdId: plan.householdId },
    }),
    prisma.leftoverItem.findMany({
      where: {
        householdId: plan.householdId,
        status: { in: ["UNUSED"] },
        OR: [{ mealPlanId: null }, { mealPlanId: plan.id }],
      },
    }),
  ]);

  const targetSlot = plan.slots.find((s) => s.day === day && s.mealType === mealType);
  const restOfWeekNames = plan.slots
    .filter((s) => !(s.day === day && s.mealType === mealType))
    .map((s) => s.recipe.name);

  const prompt = buildSwapPrompt(prefs, leftovers, day, mealType, restOfWeekNames);

  const anthropic = getAnthropicClient();
  const response = await anthropic.messages.create({
    model: ANTHROPIC_MODEL,
    max_tokens: 4000,
    tools: [SWAP_SLOT_TOOL as unknown as Anthropic.Tool],
    tool_choice: { type: "tool", name: SWAP_SLOT_TOOL.name },
    messages: [{ role: "user", content: prompt }],
  });

  const toolUse = response.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === "tool_use"
  );
  if (!toolUse) {
    throw new Error("Claude did not return a tool_use block for return_swapped_meal.");
  }

  const parsed = SwapSlotSchema.parse(toolUse.input);

  const newSlot = await prisma.$transaction(async (tx) => {
    const recipe = await createRecipe(tx, parsed.recipe);
    const previousRecipeId = targetSlot?.recipeId;

    const slot = targetSlot
      ? await tx.mealSlot.update({
          where: { id: targetSlot.id },
          data: { recipeId: recipe.id },
        })
      : await tx.mealSlot.create({
          data: { mealPlanId: plan.id, day, mealType, recipeId: recipe.id },
        });

    if (previousRecipeId) {
      // Safe to delete: MealSlot now points at the new recipe, and this
      // recipe id was only ever referenced by this one slot.
      await tx.recipe.delete({ where: { id: previousRecipeId } }).catch(() => {
        // Ignore if it was somehow already removed.
      });
    }

    await reconcileLeftovers(tx, leftovers, plan.id, parsed.recipe.usedLeftoverNames, parsed.unplaceableLeftovers);

    return slot;
  });

  return {
    slotId: newSlot.id,
    unplaceableLeftovers: parsed.unplaceableLeftovers,
  };
}
