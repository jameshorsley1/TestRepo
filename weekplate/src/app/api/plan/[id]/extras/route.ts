import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getHouseholdId } from "@/lib/household";
import { AISLE_CATEGORIES } from "@/lib/llm/schema";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const householdId = await getHouseholdId();
  const plan = await prisma.mealPlan.findFirst({ where: { id: params.id, householdId } });
  if (!plan) return NextResponse.json({ error: "Plan not found." }, { status: 404 });

  const extras = await prisma.extraItem.findMany({ where: { mealPlanId: plan.id }, orderBy: { createdAt: "asc" } });
  return NextResponse.json(extras);
}

const CreateExtra = z.object({
  name: z.string().min(1).max(120),
  quantity: z.number().positive().default(1),
  unit: z.string().min(1).max(30).default("each"),
  aisleCategory: z.enum(AISLE_CATEGORIES).default("OTHER"),
  // When set, also saves/updates this as a recurring "usual extra" so it
  // can be one-tap re-added in future weeks.
  saveAsUsual: z.boolean().default(false),
});

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const householdId = await getHouseholdId();
  const plan = await prisma.mealPlan.findFirst({ where: { id: params.id, householdId } });
  if (!plan) return NextResponse.json({ error: "Plan not found." }, { status: 404 });

  const body = await request.json();
  const parsed = CreateExtra.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { saveAsUsual, ...data } = parsed.data;

  const extra = await prisma.extraItem.create({ data: { ...data, mealPlanId: plan.id } });

  if (saveAsUsual) {
    const existing = await prisma.usualExtra.findFirst({
      where: { householdId, name: { equals: data.name, mode: "insensitive" } },
    });
    if (existing) {
      await prisma.usualExtra.update({ where: { id: existing.id }, data: { lastUsedAt: new Date() } });
    } else {
      await prisma.usualExtra.create({
        data: {
          householdId,
          name: data.name,
          defaultQuantity: data.quantity,
          defaultUnit: data.unit,
          aisleCategory: data.aisleCategory,
          lastUsedAt: new Date(),
        },
      });
    }
  }

  return NextResponse.json(extra, { status: 201 });
}
