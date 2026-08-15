// Ported from src/lib/retailers/deepLinks.ts — Woolworths/Coles search
// deep links plus plain-text/CSV/paste export formats.

export function woolworthsSearchUrl(itemName) {
  return `https://www.woolworths.com.au/shop/search/products?searchTerm=${encodeURIComponent(itemName)}`;
}

export function colesSearchUrl(itemName) {
  return `https://www.coles.com.au/search?q=${encodeURIComponent(itemName)}`;
}

export function retailerSearchUrl(retailer, itemName) {
  return retailer === 'WOOLWORTHS' ? woolworthsSearchUrl(itemName) : colesSearchUrl(itemName);
}

function itemLine(item) {
  return `${item.quantity}${item.unit} ${item.displayName}`;
}

const AISLE_ORDER = ['PRODUCE', 'MEAT_SEAFOOD', 'DAIRY_EGGS', 'BAKERY', 'PANTRY', 'FROZEN', 'DRINKS', 'HOUSEHOLD', 'OTHER'];

const AISLE_LABELS = {
  PRODUCE: 'Fruit & Veg',
  MEAT_SEAFOOD: 'Meat & Seafood',
  DAIRY_EGGS: 'Dairy & Eggs',
  BAKERY: 'Bakery',
  PANTRY: 'Pantry',
  FROZEN: 'Frozen',
  DRINKS: 'Drinks',
  HOUSEHOLD: 'Household & Other',
  OTHER: 'Other',
};

export function aisleLabel(aisle) {
  return AISLE_LABELS[aisle] ?? aisle;
}

export function groupByAisle(items) {
  const byAisle = new Map();
  for (const item of items) {
    const list = byAisle.get(item.aisleCategory) ?? [];
    list.push(item);
    byAisle.set(item.aisleCategory, list);
  }
  return AISLE_ORDER.filter((aisle) => byAisle.has(aisle)).map((aisle) => [aisle, byAisle.get(aisle)]);
}

export function toPlainText(items, title = 'WeekPlate shopping list') {
  const grouped = groupByAisle(items);
  const lines = [title, ''];
  for (const [aisle, aisleItems] of grouped) {
    lines.push(`# ${aisleLabel(aisle)}`);
    for (const item of aisleItems) {
      const suffix = item.leftoverCoverageNote ? ` (${item.leftoverCoverageNote})` : '';
      lines.push(`- ${itemLine(item)}${suffix}`);
    }
    lines.push('');
  }
  return lines.join('\n').trim() + '\n';
}

export function toRetailerPasteFormat(items) {
  return items.map((item) => itemLine(item)).join('\n') + '\n';
}

function csvEscape(value) {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function toCsv(items) {
  const header = ['Item', 'Quantity', 'Unit', 'Aisle', 'Source', 'Note'];
  const rows = items.map((item) => [
    item.displayName,
    String(item.quantity),
    item.unit,
    aisleLabel(item.aisleCategory),
    item.source,
    item.leftoverCoverageNote ?? item.packSizeNote ?? '',
  ]);
  return [header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n') + '\n';
}
