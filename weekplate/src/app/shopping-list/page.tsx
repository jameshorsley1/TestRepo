"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client/api";
import type { AisleCategory, ExtraItem, ShoppingListResponse, UsualExtra } from "@/lib/client/types";
import { groupByAisle, aisleLabel } from "@/lib/retailers/deepLinks";

const AISLE_OPTIONS: AisleCategory[] = [
  "PRODUCE",
  "MEAT_SEAFOOD",
  "DAIRY_EGGS",
  "BAKERY",
  "PANTRY",
  "FROZEN",
  "DRINKS",
  "HOUSEHOLD",
  "OTHER",
];

export default function ShoppingListPage() {
  const [planId, setPlanId] = useState<string | null>(null);
  const [list, setList] = useState<ShoppingListResponse | null>(null);
  const [extras, setExtras] = useState<ExtraItem[]>([]);
  const [usualExtras, setUsualExtras] = useState<UsualExtra[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const latest = await api.getLatestPlan();
      if (!latest) {
        setPlanId(null);
        return;
      }
      setPlanId(latest.id);
      const [listResult, extraItems, usual] = await Promise.all([
        api.getShoppingList(latest.id),
        api.getExtras(latest.id),
        api.getUsualExtras(),
      ]);
      setList(listResult);
      setExtras(extraItems);
      setUsualExtras(usual);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load your shopping list.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleChecked(normalizedName: string, unit: string, checked: boolean) {
    if (!planId || !list) return;
    setList({
      ...list,
      items: list.items.map((i) => (i.normalizedName === normalizedName && i.unit === unit ? { ...i, checked } : i)),
    });
    await api.toggleChecked(planId, normalizedName, unit, checked).catch(() => load());
  }

  async function refreshShoppingList() {
    if (!planId) return;
    const [listResult, extraItems] = await Promise.all([api.getShoppingList(planId), api.getExtras(planId)]);
    setList(listResult);
    setExtras(extraItems);
  }

  async function copyToClipboard() {
    if (!planId) return;
    try {
      const res = await fetch(`/api/plan/${planId}/shopping-list/export?format=paste`);
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      setCopyStatus("Copied!");
      setTimeout(() => setCopyStatus(null), 2000);
    } catch {
      setCopyStatus("Couldn't copy — select and copy manually from the export.");
    }
  }

  if (loading) return <p className="text-neutral-500">Loading your shopping list…</p>;

  if (!planId || !list) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-300 p-8 text-center dark:border-neutral-700">
        <p className="text-neutral-600 dark:text-neutral-400">No shopping list yet — generate a meal plan first.</p>
        <Link href="/setup" className="mt-3 inline-block font-semibold text-brand-600 hover:underline">
          Go to setup →
        </Link>
      </div>
    );
  }

  const grouped = groupByAisle(list.items);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Shopping list</h1>
        <div className="flex flex-wrap gap-2">
          <button onClick={copyToClipboard} className="btn-secondary">
            {copyStatus ?? "Copy to clipboard"}
          </button>
          <a href={`/api/plan/${planId}/shopping-list/export?format=csv`} className="btn-secondary">
            Export CSV
          </a>
          <a href={`/api/plan/${planId}/shopping-list/export?format=txt`} className="btn-secondary">
            Export text
          </a>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}

      {list.fullyCoveredByLeftovers.length > 0 && (
        <div className="rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800 dark:border-brand-800 dark:bg-brand-950 dark:text-brand-200">
          <span className="font-semibold">Already covered by your leftovers, not added to the list:</span>{" "}
          {list.fullyCoveredByLeftovers.map((i) => i.displayName).join(", ")}
        </div>
      )}

      <ExtrasPanel
        planId={planId}
        extras={extras}
        usualExtras={usualExtras}
        onChange={refreshShoppingList}
        onUsualExtrasChange={setUsualExtras}
      />

      <section className="flex flex-col gap-5">
        {grouped.map(([aisle, items]) => (
          <div key={aisle}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {aisleLabel(aisle)}
            </h2>
            <ul className="flex flex-col gap-1.5">
              {items.map((item) => (
                <li
                  key={`${item.normalizedName}-${item.unit}`}
                  className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm dark:border-neutral-800 dark:bg-neutral-900 ${
                    item.checked ? "border-neutral-200 bg-neutral-50 opacity-60 dark:bg-neutral-900/50" : "border-neutral-200 bg-white"
                  }`}
                >
                  <label className="flex flex-1 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => toggleChecked(item.normalizedName, item.unit, e.target.checked)}
                      className="h-4 w-4 accent-brand-600"
                    />
                    <span className={item.checked ? "line-through" : ""}>
                      {item.quantity}
                      {item.unit} {item.displayName}
                    </span>
                    {item.source === "MIXED" && <Badge>recipe + extra</Badge>}
                    {item.leftoverCoverageNote && <Badge tone="brand">{item.leftoverCoverageNote}</Badge>}
                    {item.packSizeNote && <span className="text-xs text-neutral-400">({item.packSizeNote})</span>}
                  </label>
                  <div className="flex shrink-0 gap-1">
                    {Object.entries(item.links).map(([retailer, url]) => (
                      <a
                        key={retailer}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-md border border-neutral-300 px-2 py-1 text-xs font-medium capitalize hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
                      >
                        {retailer}
                      </a>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}

function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "brand" }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
        tone === "brand" ? "bg-brand-100 text-brand-700" : "bg-neutral-100 text-neutral-600"
      }`}
    >
      {children}
    </span>
  );
}

function ExtrasPanel({
  planId,
  extras,
  usualExtras,
  onChange,
  onUsualExtrasChange,
}: {
  planId: string;
  extras: ExtraItem[];
  usualExtras: UsualExtra[];
  onChange: () => void;
  onUsualExtrasChange: (u: UsualExtra[]) => void;
}) {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState("each");
  const [aisleCategory, setAisleCategory] = useState<AisleCategory>("OTHER");
  const [saveAsUsual, setSaveAsUsual] = useState(false);

  async function add() {
    if (!name.trim()) return;
    await api.addExtra(planId, {
      name: name.trim(),
      quantity: parseFloat(quantity) || 1,
      unit: unit.trim() || "each",
      aisleCategory,
      saveAsUsual,
    });
    setName("");
    setQuantity("1");
    setUnit("each");
    setSaveAsUsual(false);
    onChange();
    if (saveAsUsual) {
      const refreshed = await api.getUsualExtras();
      onUsualExtrasChange(refreshed);
    }
  }

  async function removeExtra(id: string) {
    await api.deleteExtra(planId, id);
    onChange();
  }

  async function addUsual(u: UsualExtra) {
    await api.addUsualExtraToPlan(u.id, planId);
    onChange();
  }

  return (
    <section className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <h2 className="font-semibold">Extras</h2>
      <p className="text-sm text-neutral-500">
        Snacks, drinks, breakfast staples, household or pet items — anything not tied to a recipe. These merge
        straight into the list above.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="e.g. dishwashing liquid"
          className="input min-w-[10rem] flex-1"
        />
        <input
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          type="number"
          min={0}
          step="any"
          className="input w-20"
          aria-label="Quantity"
        />
        <input
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          className="input w-24"
          aria-label="Unit"
          placeholder="each"
        />
        <select
          value={aisleCategory}
          onChange={(e) => setAisleCategory(e.target.value as AisleCategory)}
          className="input"
        >
          {AISLE_OPTIONS.map((a) => (
            <option key={a} value={a}>
              {aisleLabel(a)}
            </option>
          ))}
        </select>
        <button onClick={add} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600">
          Add
        </button>
      </div>
      <label className="mt-2 flex items-center gap-2 text-xs text-neutral-500">
        <input type="checkbox" checked={saveAsUsual} onChange={(e) => setSaveAsUsual(e.target.checked)} className="h-3.5 w-3.5" />
        Save as a "usual extra" for one-tap re-adding next week
      </label>

      {extras.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {extras.map((e) => (
            <li key={e.id} className="flex items-center gap-1 rounded-full bg-neutral-100 px-3 py-1 text-sm dark:bg-neutral-800">
              {e.quantity}
              {e.unit} {e.name}
              <button onClick={() => removeExtra(e.id)} className="text-neutral-400 hover:text-red-600" aria-label={`Remove ${e.name}`}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {usualExtras.length > 0 && (
        <div className="mt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Your usual extras</h3>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {usualExtras.map((u) => (
              <li key={u.id}>
                <button
                  onClick={() => addUsual(u)}
                  className="rounded-full border border-brand-300 px-3 py-1 text-sm text-brand-700 hover:bg-brand-50 dark:border-brand-700 dark:text-brand-300 dark:hover:bg-brand-950"
                >
                  + {u.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
