import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getHouseholdId } from "@/lib/household";

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const householdId = await getHouseholdId();
  await prisma.usualExtra.deleteMany({ where: { id: params.id, householdId } });
  return NextResponse.json({ ok: true });
}
