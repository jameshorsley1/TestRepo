import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getHouseholdId } from "@/lib/household";

const AddInput = z.object({ mealPlanId: z.string().min(1) });

/** One-tap re-add of a saved "usual extra" onto the given week's list. */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const householdId = await getHouseholdId();
  const usualExtra = await prisma.usualExtra.findFirst({ where: { id: params.id, householdId } });
  if (!usualExtra) return NextResponse.json({ error: "Usual extra not found." }, { status: 404 });

  const body = await request.json();
  const parsed = AddInput.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const plan = await prisma.mealPlan.findFirst({ where: { id: parsed.data.mealPlanId, householdId } });
  if (!plan) return NextResponse.json({ error: "Plan not found." }, { status: 404 });

  const [extra] = await prisma.$transaction([
    prisma.extraItem.create({
      data: {
        mealPlanId: plan.id,
        name: usualExtra.name,
        quantity: usualExtra.defaultQuantity,
        unit: usualExtra.defaultUnit,
        aisleCategory: usualExtra.aisleCategory,
      },
    }),
    prisma.usualExtra.update({ where: { id: usualExtra.id }, data: { lastUsedAt: new Date() } }),
  ]);

  return NextResponse.json(extra, { status: 201 });
}
