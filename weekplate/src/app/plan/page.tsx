"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client/api";
import type { MealPlan, MealSlot, MealType } from "@/lib/client/types";

const MEAL_TYPE_ORDER: MealType[] = ["BREAKFAST", "LUNCH", "DINNER"];
const MEAL_TYPE_LABEL: Record<MealType, string> = { BREAKFAST: "Breakfast", LUNCH: "Lunch", DINNER: "Dinner" };

export default function PlanPage() {
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [swapping, setSwapping] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const latest = await api.getLatestPlan();
      if (!latest) {
        setPlan(null);
        return;
      }
      const full = await api.getPlan(latest.id);
      setPlan(full);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load your plan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function swap(day: number, mealType: MealType) {
    if (!plan) return;
    const key = `${day}-${mealType}`;
    setSwapping((prev) => new Set(prev).add(key));
    setError(null);
    try {
      await api.swapSlot(plan.id, day, mealType);
      const full = await api.getPlan(plan.id);
      setPlan(full);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to swap this meal.");
    } finally {
      setSwapping((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }

  if (loading) return <p className="text-neutral-500">Loading your plan…</p>;

  if (!plan) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-300 p-8 text-center dark:border-neutral-700">
        <p className="text-neutral-600 dark:text-neutral-400">You don't have a meal plan yet.</p>
        <Link href="/setup" className="mt-3 inline-block font-semibold text-brand-600 hover:underline">
          Set your preferences and generate one →
        </Link>
      </div>
    );
  }

  const unplaceable = plan.leftovers.filter((l) => l.status === "UNPLACEABLE");
  const weekStart = new Date(plan.weekStartDate);
  const slotsByDay = new Map<number, MealSlot[]>();
  for (const slot of plan.slots) {
    slotsByDay.set(slot.day, [...(slotsByDay.get(slot.day) ?? []), slot]);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Your week</h1>
        <Link href="/shopping-list" className="text-sm font-semibold text-brand-600 hover:underline">
          View shopping list →
        </Link>
      </div>

      {unplaceable.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <p className="font-semibold">Couldn't work everything in:</p>
          <ul className="mt-1 list-inside list-disc">
            {unplaceable.map((l) => (
              <li key={l.id}>
                <strong>{l.rawText}</strong> — {l.unplaceableReason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}

      {[0, 1, 2, 3, 4, 5, 6].map((day) => {
        const daySlots = (slotsByDay.get(day) ?? []).sort(
          (a, b) => MEAL_TYPE_ORDER.indexOf(a.mealType) - MEAL_TYPE_ORDER.indexOf(b.mealType)
        );
        if (!daySlots.length) return null;
        const date = new Date(weekStart);
        date.setDate(weekStart.getDate() + day);

        return (
          <section key={day}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {date.toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "short" })}
            </h2>
            <div className="flex flex-col gap-3">
              {daySlots.map((slot) => (
                <MealCard
                  key={slot.id}
                  slot={slot}
                  swapping={swapping.has(`${day}-${slot.mealType}`)}
                  onSwap={() => swap(day, slot.mealType)}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function MealCard({ slot, swapping, onSwap }: { slot: MealSlot; swapping: boolean; onSwap: () => void }) {
  const r = slot.recipe;
  return (
    <article className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-brand-600">
            {MEAL_TYPE_LABEL[slot.mealType]}
          </span>
          <h3 className="text-lg font-bold">{r.name}</h3>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{r.description}</p>
        </div>
        <button
          onClick={onSwap}
          disabled={swapping}
          className="shrink-0 rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
        >
          {swapping ? "Swapping…" : "Swap"}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <Pill>{r.prepMinutes + r.cookMinutes} min total</Pill>
        <Pill>{r.servings} servings</Pill>
        {r.cuisine && <Pill>{r.cuisine}</Pill>}
        <Pill>{r.caloriesPerServe} cal/serve</Pill>
        {r.usesLeftovers && (
          <span className="rounded-full bg-brand-500 px-2.5 py-1 font-semibold text-white">
            🥕 uses your leftovers
          </span>
        )}
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-medium text-brand-700 dark:text-brand-400">
          Ingredients & method
        </summary>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <div>
            <h4 className="mb-1 font-semibold">Ingredients</h4>
            <ul className="list-inside list-disc space-y-0.5 text-neutral-700 dark:text-neutral-300">
              {r.ingredients.map((ing) => (
                <li key={ing.id}>
                  {ing.quantity}
                  {ing.unit} {ing.name}
                  {ing.notes ? ` (${ing.notes})` : ""}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-neutral-500">
              {r.proteinGramsPerServe}g protein · {r.carbsGramsPerServe}g carbs · {r.fatGramsPerServe}g fat per serve
            </p>
          </div>
          <div>
            <h4 className="mb-1 font-semibold">Method</h4>
            <ol className="list-inside list-decimal space-y-0.5 text-neutral-700 dark:text-neutral-300">
              {r.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      </details>
    </article>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
      {children}
    </span>
  );
}
