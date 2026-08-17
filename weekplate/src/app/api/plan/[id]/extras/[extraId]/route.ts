import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getHouseholdId } from "@/lib/household";

export async function DELETE(
  _request: Request,
  { params }: { params: { id: string; extraId: string } }
) {
  const householdId = await getHouseholdId();
  const plan = await prisma.mealPlan.findFirst({ where: { id: params.id, householdId } });
  if (!plan) return NextResponse.json({ error: "Plan not found." }, { status: 404 });

  await prisma.extraItem.deleteMany({ where: { id: params.extraId, mealPlanId: plan.id } });
  return NextResponse.json({ ok: true });
}
