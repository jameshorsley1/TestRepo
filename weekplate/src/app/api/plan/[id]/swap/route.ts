import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getHouseholdId } from "@/lib/household";
import { swapMealSlot } from "@/lib/llm/swapSlot";
import { MEAL_TYPES } from "@/lib/llm/schema";

const SwapInput = z.object({
  day: z.number().int().min(0).max(6),
  mealType: z.enum(MEAL_TYPES),
});

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const householdId = await getHouseholdId();
  const plan = await prisma.mealPlan.findFirst({ where: { id: params.id, householdId } });
  if (!plan) {
    return NextResponse.json({ error: "Plan not found." }, { status: 404 });
  }

  const body = await request.json();
  const parsed = SwapInput.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const result = await swapMealSlot(plan.id, parsed.data.day, parsed.data.mealType);
    return NextResponse.json(result);
  } catch (err) {
    console.error("swapMealSlot failed", err);
    const message = err instanceof Error ? err.message : "Failed to swap meal.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
