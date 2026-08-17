import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getHouseholdId } from "@/lib/household";
import { parseLeftoverText } from "@/lib/leftovers/parse";

export async function GET() {
  const householdId = await getHouseholdId();
  const leftovers = await prisma.leftoverItem.findMany({
    where: { householdId },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(leftovers);
}

const CreateLeftover = z.object({ text: z.string().min(1).max(200) });

export async function POST(request: Request) {
  const householdId = await getHouseholdId();
  const body = await request.json();
  const parsed = CreateLeftover.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { quantity, unit, name } = parseLeftoverText(parsed.data.text);

  const leftover = await prisma.leftoverItem.create({
    data: {
      householdId,
      rawText: parsed.data.text,
      parsedQuantity: quantity,
      parsedUnit: unit,
      parsedName: name,
    },
  });

  return NextResponse.json(leftover, { status: 201 });
}
