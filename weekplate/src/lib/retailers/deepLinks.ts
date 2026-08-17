import type { ConsolidatedItem } from "@/lib/shoppingList/consolidate";

export type Retailer = "WOOLWORTHS" | "COLES";

export function woolworthsSearchUrl(itemName: string): string {
  return `https://www.woolworths.com.au/shop/search/products?searchTerm=${encodeURIComponent(itemName)}`;
}

export function colesSearchUrl(itemName: string): string {
  return `https://www.coles.com.au/search?q=${encodeURIComponent(itemName)}`;
}

export function retailerSearchUrl(retailer: Retailer, itemName: string): string {
  return retailer === "WOOLWORTHS" ? woolworthsSearchUrl(itemName) : colesSearchUrl(itemName);
}

function itemLine(item: ConsolidatedItem): string {
  return `${item.quantity}${item.unit} ${item.displayName}`;
}

/**
 * Plain-text export, grouped by aisle — matches the shape both retailers'
 * own list-paste / quick-add boxes expect (one item per line, quantity
 * and unit inline with the name rather than in separate columns).
 */
export function toPlainText(items: ConsolidatedItem[], title = "WeekPlate shopping list"): string {
  const grouped = groupByAisle(items);
  const lines: string[] = [title, ""];

  for (const [aisle, aisleItems] of grouped) {
    lines.push(`# ${aisleLabel(aisle)}`);
    for (const item of aisleItems) {
      const suffix = item.leftoverCoverageNote ? ` (${item.leftoverCoverageNote})` : "";
      lines.push(`- ${itemLine(item)}${suffix}`);
    }
    lines.push("");
  }

  return lines.join("\n").trim() + "\n";
}

/**
 * A denser, name-only-per-line variant for pasting straight into a
 * retailer's "paste your list" quick-add box, which typically expects one
 * searchable term per line without markdown bullets or headings.
 */
export function toRetailerPasteFormat(items: ConsolidatedItem[]): string {
  return items.map((item) => itemLine(item)).join("\n") + "\n";
}

export function toCsv(items: ConsolidatedItem[]): string {
  const header = ["Item", "Quantity", "Unit", "Aisle", "Source", "Note"];
  const rows = items.map((item) => [
    item.displayName,
    String(item.quantity),
    item.unit,
    aisleLabel(item.aisleCategory),
    item.source,
    item.leftoverCoverageNote ?? item.packSizeNote ?? "",
  ]);

  return [header, ...rows]
    .map((row) => row.map(csvEscape).join(","))
    .join("\n") + "\n";
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

const AISLE_ORDER = [
  "PRODUCE",
  "MEAT_SEAFOOD",
  "DAIRY_EGGS",
  "BAKERY",
  "PANTRY",
  "FROZEN",
  "DRINKS",
  "HOUSEHOLD",
  "OTHER",
] as const;

const AISLE_LABELS: Record<string, string> = {
  PRODUCE: "Fruit & Veg",
  MEAT_SEAFOOD: "Meat & Seafood",
  DAIRY_EGGS: "Dairy & Eggs",
  BAKERY: "Bakery",
  PANTRY: "Pantry",
  FROZEN: "Frozen",
  DRINKS: "Drinks",
  HOUSEHOLD: "Household & Other",
  OTHER: "Other",
};

export function aisleLabel(aisle: string): string {
  return AISLE_LABELS[aisle] ?? aisle;
}

export function groupByAisle<T extends { aisleCategory: string }>(items: T[]): Array<[string, T[]]> {
  const byAisle = new Map<string, T[]>();
  for (const item of items) {
    const list = byAisle.get(item.aisleCategory) ?? [];
    list.push(item);
    byAisle.set(item.aisleCategory, list);
  }

  return AISLE_ORDER.filter((aisle) => byAisle.has(aisle)).map((aisle) => [aisle, byAisle.get(aisle)!] as [string, T[]]);
}
