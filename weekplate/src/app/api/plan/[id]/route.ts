import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getHouseholdId } from "@/lib/household";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const householdId = await getHouseholdId();
  const plan = await prisma.mealPlan.findFirst({
    where: { id: params.id, householdId },
    include: {
      slots: {
        include: { recipe: { include: { ingredients: true } } },
        orderBy: [{ day: "asc" }, { mealType: "asc" }],
      },
      leftovers: true,
    },
  });

  if (!plan) {
    return NextResponse.json({ error: "Plan not found." }, { status: 404 });
  }

  return NextResponse.json(plan);
}
