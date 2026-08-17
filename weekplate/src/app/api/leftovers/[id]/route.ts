import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getHouseholdId } from "@/lib/household";

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const householdId = await getHouseholdId();
  // Scope the delete to this household so one browser can't delete
  // another's leftover rows by guessing an id.
  await prisma.leftoverItem.deleteMany({ where: { id: params.id, householdId } });
  return NextResponse.json({ ok: true });
}
