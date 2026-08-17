import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getHouseholdId } from "@/lib/household";

/** Returns the household's most recent meal plan (or null if none yet). */
export async function GET() {
  const householdId = await getHouseholdId();
  const plan = await prisma.mealPlan.findFirst({
    where: { householdId },
    orderBy: { createdAt: "desc" },
    select: { id: true, weekStartDate: true, createdAt: true },
  });
  return NextResponse.json(plan);
}
