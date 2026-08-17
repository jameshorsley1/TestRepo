import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getHouseholdId } from "@/lib/household";
import { DIET_FLAGS } from "@/lib/llm/schema";

export async function GET() {
  const householdId = await getHouseholdId();
  const preferences = await prisma.preferences.upsert({
    where: { householdId },
    update: {},
    create: { householdId },
  });
  return NextResponse.json(preferences);
}

const PreferencesInput = z.object({
  householdSize: z.number().int().min(1).max(20),
  dietFlags: z.array(z.enum(DIET_FLAGS)),
  dislikedIngredients: z.array(z.string()),
  cuisinePreferences: z.array(z.string()),
  weeklyBudgetAudCents: z.number().int().nonnegative().nullable(),
  maxMinutesPerMeal: z.number().int().min(5).max(240),
  planBreakfast: z.boolean(),
  planLunch: z.boolean(),
  planDinner: z.boolean(),
  preferredRetailers: z.array(z.enum(["WOOLWORTHS", "COLES"])),
});

export async function PUT(request: Request) {
  const householdId = await getHouseholdId();
  const body = await request.json();
  const parsed = PreferencesInput.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const preferences = await prisma.preferences.upsert({
    where: { householdId },
    update: parsed.data,
    create: { householdId, ...parsed.data },
  });

  return NextResponse.json(preferences);
}
