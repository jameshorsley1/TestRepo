"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import type { DietFlag, LeftoverItem, Preferences, Retailer } from "@/lib/client/types";
import { TagInput } from "@/components/TagInput";

const DIET_OPTIONS: { value: DietFlag; label: string }[] = [
  { value: "VEGETARIAN", label: "Vegetarian" },
  { value: "VEGAN", label: "Vegan" },
  { value: "GLUTEN_FREE", label: "Gluten-free" },
  { value: "DAIRY_FREE", label: "Dairy-free" },
  { value: "NUT_FREE", label: "Nut allergy" },
  { value: "HALAL", label: "Halal" },
  { value: "KOSHER", label: "Kosher" },
  { value: "LOW_CARB", label: "Low-carb" },
  { value: "PESCATARIAN", label: "Pescatarian" },
];

const DEFAULT_PREFS: Omit<Preferences, "id"> = {
  householdSize: 2,
  dietFlags: [],
  dislikedIngredients: [],
  cuisinePreferences: [],
  weeklyBudgetAudCents: null,
  maxMinutesPerMeal: 45,
  planBreakfast: false,
  planLunch: false,
  planDinner: true,
  preferredRetailers: ["WOOLWORTHS", "COLES"],
};

export default function SetupPage() {
  const router = useRouter();
  const [prefs, setPrefs] = useState<Omit<Preferences, "id">>(DEFAULT_PREFS);
  const [leftovers, setLeftovers] = useState<LeftoverItem[]>([]);
  const [leftoverDraft, setLeftoverDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [budgetDollars, setBudgetDollars] = useState("");

  useEffect(() => {
    Promise.all([api.getPreferences(), api.getLeftovers()])
      .then(([p, l]) => {
        const { id, ...rest } = p;
        setPrefs(rest);
        setBudgetDollars(p.weeklyBudgetAudCents ? (p.weeklyBudgetAudCents / 100).toFixed(0) : "");
        setLeftovers(l);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function savePreferences() {
    setSaving(true);
    setError(null);
    try {
      const weeklyBudgetAudCents = budgetDollars ? Math.round(parseFloat(budgetDollars) * 100) : null;
      await api.updatePreferences({ ...prefs, weeklyBudgetAudCents });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save preferences.");
    } finally {
      setSaving(false);
    }
  }

  async function addLeftover() {
    const text = leftoverDraft.trim();
    if (!text) return;
    setLeftoverDraft("");
    try {
      const created = await api.addLeftover(text);
      setLeftovers((prev) => [...prev, created]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to add leftover.");
    }
  }

  async function removeLeftover(id: string) {
    setLeftovers((prev) => prev.filter((l) => l.id !== id));
    await api.deleteLeftover(id).catch(() => {});
  }

  async function generate() {
    setGenerating(true);
    setError(null);
    try {
      await savePreferences();
      const result = await api.generatePlan();
      if (result.unplaceableLeftovers.length) {
        // Still navigate — the /plan page shows this banner too, but a
        // quick heads-up here avoids it feeling like items silently vanished.
        console.info("Some leftovers couldn't be placed:", result.unplaceableLeftovers);
      }
      router.push("/plan");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Failed to generate your meal plan. Check that ANTHROPIC_API_KEY is set on the server."
      );
    } finally {
      setGenerating(false);
    }
  }

  if (loading) {
    return <p className="text-neutral-500">Loading your preferences…</p>;
  }

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h1 className="text-xl font-bold">Household preferences</h1>
        <p className="text-sm text-neutral-500">This drives every recipe WeekPlate generates for you.</p>

        <div className="mt-4 grid gap-4">
          <Field label="Household size">
            <input
              type="number"
              min={1}
              max={20}
              value={prefs.householdSize}
              onChange={(e) => setPrefs({ ...prefs, householdSize: Number(e.target.value) })}
              className="input"
            />
          </Field>

          <Field label="Dietary requirements">
            <div className="flex flex-wrap gap-2">
              {DIET_OPTIONS.map((opt) => {
                const active = prefs.dietFlags.includes(opt.value);
                return (
                  <button
                    type="button"
                    key={opt.value}
                    onClick={() =>
                      setPrefs({
                        ...prefs,
                        dietFlags: active
                          ? prefs.dietFlags.filter((f) => f !== opt.value)
                          : [...prefs.dietFlags, opt.value],
                      })
                    }
                    className={`rounded-full border px-3 py-1.5 text-sm transition ${
                      active
                        ? "border-brand-600 bg-brand-500 text-white"
                        : "border-neutral-300 bg-white text-neutral-700 hover:border-brand-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Disliked ingredients">
            <TagInput
              value={prefs.dislikedIngredients}
              onChange={(v) => setPrefs({ ...prefs, dislikedIngredients: v })}
              placeholder="Type an ingredient and press Enter (e.g. mushrooms)"
            />
          </Field>

          <Field label="Cuisine preferences">
            <TagInput
              value={prefs.cuisinePreferences}
              onChange={(v) => setPrefs({ ...prefs, cuisinePreferences: v })}
              placeholder="e.g. Italian, Thai, Australian BBQ"
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Weekly budget (AUD, optional)">
              <input
                type="number"
                min={0}
                placeholder="e.g. 200"
                value={budgetDollars}
                onChange={(e) => setBudgetDollars(e.target.value)}
                className="input"
              />
            </Field>
            <Field label="Max minutes per meal">
              <input
                type="number"
                min={5}
                max={240}
                value={prefs.maxMinutesPerMeal}
                onChange={(e) => setPrefs({ ...prefs, maxMinutesPerMeal: Number(e.target.value) })}
                className="input"
              />
            </Field>
          </div>

          <Field label="Which meals should WeekPlate plan?">
            <div className="flex gap-4">
              <Checkbox label="Breakfast" checked={prefs.planBreakfast} onChange={(v) => setPrefs({ ...prefs, planBreakfast: v })} />
              <Checkbox label="Lunch" checked={prefs.planLunch} onChange={(v) => setPrefs({ ...prefs, planLunch: v })} />
              <Checkbox label="Dinner" checked={prefs.planDinner} onChange={(v) => setPrefs({ ...prefs, planDinner: v })} />
            </div>
          </Field>

          <Field label="Preferred supermarket(s)">
            <div className="flex gap-4">
              {(["WOOLWORTHS", "COLES"] as Retailer[]).map((r) => (
                <Checkbox
                  key={r}
                  label={r === "WOOLWORTHS" ? "Woolworths" : "Coles"}
                  checked={prefs.preferredRetailers.includes(r)}
                  onChange={(checked) =>
                    setPrefs({
                      ...prefs,
                      preferredRetailers: checked
                        ? [...prefs.preferredRetailers, r]
                        : prefs.preferredRetailers.filter((x) => x !== r),
                    })
                  }
                />
              ))}
            </div>
          </Field>
        </div>

        <button
          onClick={savePreferences}
          disabled={saving}
          className="mt-4 rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
        >
          {saving ? "Saving…" : "Save preferences"}
        </button>
      </section>

      <section>
        <h2 className="text-xl font-bold">Use up your leftovers</h2>
        <p className="text-sm text-neutral-500">
          List what you already have — WeekPlate will actively build meals around these rather than treating
          them as optional.
        </p>

        <div className="mt-3 flex gap-2">
          <input
            value={leftoverDraft}
            onChange={(e) => setLeftoverDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addLeftover()}
            placeholder='e.g. "half a cabbage", "400g mince", "3 zucchini"'
            className="input flex-1"
          />
          <button
            onClick={addLeftover}
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600"
          >
            Add
          </button>
        </div>

        <ul className="mt-3 flex flex-col gap-2">
          {leftovers.map((l) => (
            <li
              key={l.id}
              className="flex items-center justify-between rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm dark:border-neutral-800 dark:bg-neutral-900"
            >
              <div>
                <span>{l.rawText}</span>
                {l.status !== "UNUSED" && (
                  <span
                    className={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium ${
                      l.status === "USED"
                        ? "bg-brand-100 text-brand-700"
                        : l.status === "UNPLACEABLE"
                        ? "bg-amber-100 text-amber-700"
                        : "bg-neutral-100 text-neutral-600"
                    }`}
                  >
                    {l.status === "USED" ? "used in your plan" : l.status === "UNPLACEABLE" ? "couldn't be placed" : l.status}
                  </span>
                )}
                {l.unplaceableReason && <p className="mt-0.5 text-xs text-amber-700">{l.unplaceableReason}</p>}
              </div>
              <button
                onClick={() => removeLeftover(l.id)}
                className="text-neutral-400 hover:text-red-600"
                aria-label={`Remove ${l.rawText}`}
              >
                ✕
              </button>
            </li>
          ))}
          {!leftovers.length && <li className="text-sm text-neutral-400">No leftovers added yet.</li>}
        </ul>
      </section>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}

      <button
        onClick={generate}
        disabled={generating}
        className="rounded-lg bg-brand-600 px-4 py-3 text-base font-semibold text-white shadow hover:bg-brand-700 disabled:opacity-60"
      >
        {generating ? "Generating your week… this can take up to a minute" : "Generate meal plan →"}
      </button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-neutral-700 dark:text-neutral-300">{label}</span>
      {children}
    </label>
  );
}

function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-brand-600" />
      {label}
    </label>
  );
}
