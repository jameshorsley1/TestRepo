import type Anthropic from "@anthropic-ai/sdk";
import { prisma } from "@/lib/db";
import { getAnthropicClient, ANTHROPIC_MODEL } from "./client";
import { WEEKLY_PLAN_TOOL, WeeklyPlanSchema } from "./schema";
import { buildWeeklyPlanPrompt, mealTypesToGenerate } from "./prompt";
import { createRecipe, reconcileLeftovers } from "./persist";

/**
 * Generates and persists a brand-new 7-day meal plan for a household,
 * built around its current preferences and any not-yet-assigned leftover
 * items (see reconcileLeftovers for how leftovers get tied to the plan
 * afterwards).
 */
export async function generateWeeklyPlan(householdId: string) {
  const [prefs, leftovers] = await Promise.all([
    prisma.preferences.upsert({
      where: { householdId },
      update: {},
      create: { householdId },
    }),
    prisma.leftoverItem.findMany({
      where: { householdId, mealPlanId: null, status: "UNUSED" },
    }),
  ]);

  const prompt = buildWeeklyPlanPrompt(prefs, leftovers);
  const expectedMealTypes = mealTypesToGenerate(prefs);

  const anthropic = getAnthropicClient();
  const response = await anthropic.messages.create({
    model: ANTHROPIC_MODEL,
    max_tokens: 8000,
    tools: [WEEKLY_PLAN_TOOL as unknown as Anthropic.Tool],
    tool_choice: { type: "tool", name: WEEKLY_PLAN_TOOL.name },
    messages: [{ role: "user", content: prompt }],
  });

  const toolUse = response.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === "tool_use"
  );
  if (!toolUse) {
    throw new Error("Claude did not return a tool_use block for return_meal_plan.");
  }

  const parsed = WeeklyPlanSchema.parse(toolUse.input);

  // Sanity-check coverage: warn (don't fail) if the model missed a slot —
  // the UI can still show what it got, and the user can swap the gap in.
  const missing = expectedMealTypes.filter(
    (mt) => ![0, 1, 2, 3, 4, 5, 6].every((day) => parsed.meals.some((m) => m.day === day && m.mealType === mt))
  );

  const weekStartDate = startOfNextMonday();

  const mealPlan = await prisma.$transaction(async (tx) => {
    const plan = await tx.mealPlan.create({
      data: { householdId, weekStartDate },
    });

    for (const meal of parsed.meals) {
      const recipe = await createRecipe(tx, meal.recipe);
      await tx.mealSlot.create({
        data: {
          mealPlanId: plan.id,
          day: meal.day,
          mealType: meal.mealType,
          recipeId: recipe.id,
        },
      });
    }

    const allUsedNames = parsed.meals.flatMap((m) => m.recipe.usedLeftoverNames);
    await reconcileLeftovers(tx, leftovers, plan.id, allUsedNames, parsed.unplaceableLeftovers);

    return plan;
  });

  return {
    mealPlanId: mealPlan.id,
    unplaceableLeftovers: parsed.unplaceableLeftovers,
    missingMealTypes: missing,
  };
}

function startOfNextMonday(): Date {
  const now = new Date();
  const day = now.getDay(); // 0 = Sunday .. 6 = Saturday
  const daysUntilMonday = (1 - day + 7) % 7; // 0 if today is already Monday
  const next = new Date(now);
  next.setDate(now.getDate() + daysUntilMonday);
  next.setHours(0, 0, 0, 0);
  return next;
}
