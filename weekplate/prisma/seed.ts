import { PrismaClient } from "@prisma/client";
import { parseLeftoverText } from "../src/lib/leftovers/parse";

const prisma = new PrismaClient();

/**
 * Seeds one demo household with preferences and a few leftover items, so
 * you can jump straight to `/plan` → "Generate meal plan" without filling
 * in the /setup form by hand. Doesn't seed any Recipes — those are always
 * LLM-generated (see src/lib/llm/generatePlan.ts) rather than pulled from
 * a static library.
 *
 * Run with: npm run db:seed
 *
 * The household id below is a fixed UUID purely so this script is
 * idempotent (safe to re-run) — it does NOT need to match any browser's
 * real `wp_household_id` cookie to be useful; it's a standalone demo
 * household you can inspect with `npx prisma studio`.
 */
const DEMO_HOUSEHOLD_ID = "00000000-0000-4000-8000-000000000001";

async function main() {
  const household = await prisma.household.upsert({
    where: { id: DEMO_HOUSEHOLD_ID },
    update: {},
    create: { id: DEMO_HOUSEHOLD_ID },
  });

  await prisma.preferences.upsert({
    where: { householdId: household.id },
    update: {},
    create: {
      householdId: household.id,
      householdSize: 4,
      dietFlags: ["NUT_FREE"],
      dislikedIngredients: ["mushrooms", "olives"],
      cuisinePreferences: ["Italian", "Thai", "Australian BBQ"],
      weeklyBudgetAudCents: 25000,
      maxMinutesPerMeal: 40,
      planDinner: true,
      preferredRetailers: ["WOOLWORTHS", "COLES"],
    },
  });

  const leftoverTexts = ["half a cabbage", "400g beef mince", "3 zucchini", "some coriander"];
  for (const rawText of leftoverTexts) {
    const exists = await prisma.leftoverItem.findFirst({ where: { householdId: household.id, rawText } });
    if (!exists) {
      const { quantity, unit, name } = parseLeftoverText(rawText);
      await prisma.leftoverItem.create({
        data: { householdId: household.id, rawText, parsedQuantity: quantity, parsedUnit: unit, parsedName: name },
      });
    }
  }

  console.log(`Seeded demo household ${household.id} — open Prisma Studio to inspect it:`);
  console.log("  npx prisma studio");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
