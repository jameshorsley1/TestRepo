import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getHouseholdId } from "@/lib/household";
import { AISLE_CATEGORIES } from "@/lib/llm/schema";

export async function GET() {
  const householdId = await getHouseholdId();
  const usualExtras = await prisma.usualExtra.findMany({
    where: { householdId },
    orderBy: [{ lastUsedAt: "desc" }, { name: "asc" }],
  });
  return NextResponse.json(usualExtras);
}

const CreateUsualExtra = z.object({
  name: z.string().min(1).max(120),
  defaultQuantity: z.number().positive().default(1),
  defaultUnit: z.string().min(1).max(30).default("each"),
  aisleCategory: z.enum(AISLE_CATEGORIES).default("OTHER"),
});

export async function POST(request: Request) {
  const householdId = await getHouseholdId();
  const body = await request.json();
  const parsed = CreateUsualExtra.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const usualExtra = await prisma.usualExtra.create({ data: { householdId, ...parsed.data } });
  return NextResponse.json(usualExtra, { status: 201 });
}
