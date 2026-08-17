import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getHouseholdId } from "@/lib/household";
import { getConsolidatedShoppingList } from "@/lib/shoppingList/getForPlan";
import { normalizeIngredientName } from "@/lib/shoppingList/normalizeName";
import { retailerSearchUrl } from "@/lib/retailers/deepLinks";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const householdId = await getHouseholdId();
  const result = await getConsolidatedShoppingList(params.id, householdId);
  if (!result) {
    return NextResponse.json({ error: "Plan not found." }, { status: 404 });
  }
  const { plan, items, fullyCoveredByLeftovers } = result;

  const [preferences, checkedItems] = await Promise.all([
    prisma.preferences.upsert({ where: { householdId }, update: {}, create: { householdId } }),
    prisma.checkedItem.findMany({ where: { mealPlanId: plan.id } }),
  ]);

  const checkedKeys = new Set(checkedItems.map((c) => `${c.normalizedName}::${c.unit}`));
  const retailers: Array<"WOOLWORTHS" | "COLES"> = preferences.preferredRetailers.length
    ? (preferences.preferredRetailers as Array<"WOOLWORTHS" | "COLES">)
    : ["WOOLWORTHS", "COLES"];

  const responseItems = items.map((item) => ({
    ...item,
    checked: checkedKeys.has(`${item.normalizedName}::${item.unit}`),
    links: Object.fromEntries(retailers.map((r) => [r.toLowerCase(), retailerSearchUrl(r, item.displayName)])),
  }));

  return NextResponse.json({
    items: responseItems,
    fullyCoveredByLeftovers,
    retailers,
  });
}

const CheckInput = z.object({
  normalizedName: z.string().min(1),
  unit: z.string().min(1),
  checked: z.boolean(),
});

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const householdId = await getHouseholdId();
  const plan = await prisma.mealPlan.findFirst({ where: { id: params.id, householdId } });
  if (!plan) {
    return NextResponse.json({ error: "Plan not found." }, { status: 404 });
  }

  const body = await request.json();
  const parsed = CheckInput.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { normalizedName, unit, checked } = parsed.data;
  const normalized = normalizeIngredientName(normalizedName);

  if (checked) {
    await prisma.checkedItem.upsert({
      where: { mealPlanId_normalizedName_unit: { mealPlanId: plan.id, normalizedName: normalized, unit } },
      update: {},
      create: { mealPlanId: plan.id, normalizedName: normalized, unit },
    });
  } else {
    await prisma.checkedItem.deleteMany({
      where: { mealPlanId: plan.id, normalizedName: normalized, unit },
    });
  }

  return NextResponse.json({ ok: true });
}
