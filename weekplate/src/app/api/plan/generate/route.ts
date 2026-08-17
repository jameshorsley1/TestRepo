import { NextResponse } from "next/server";
import { getHouseholdId } from "@/lib/household";
import { generateWeeklyPlan } from "@/lib/llm/generatePlan";

export async function POST() {
  const householdId = await getHouseholdId();
  try {
    const result = await generateWeeklyPlan(householdId);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("generateWeeklyPlan failed", err);
    const message = err instanceof Error ? err.message : "Failed to generate meal plan.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
