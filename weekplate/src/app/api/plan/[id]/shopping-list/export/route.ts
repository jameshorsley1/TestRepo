import { NextResponse } from "next/server";
import { getHouseholdId } from "@/lib/household";
import { getConsolidatedShoppingList } from "@/lib/shoppingList/getForPlan";
import { toPlainText, toCsv, toRetailerPasteFormat } from "@/lib/retailers/deepLinks";

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const householdId = await getHouseholdId();
  const result = await getConsolidatedShoppingList(params.id, householdId);
  if (!result) {
    return NextResponse.json({ error: "Plan not found." }, { status: 404 });
  }

  const format = new URL(request.url).searchParams.get("format") ?? "txt";

  if (format === "csv") {
    return new NextResponse(toCsv(result.items), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="weekplate-shopping-list.csv"',
      },
    });
  }

  if (format === "paste") {
    return new NextResponse(toRetailerPasteFormat(result.items), {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new NextResponse(toPlainText(result.items), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": 'attachment; filename="weekplate-shopping-list.txt"',
    },
  });
}
