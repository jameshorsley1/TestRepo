# WeekPlate

Weekly Australian meal planning → Woolworths/Coles shopping list, built around
what's already in your kitchen.

**Flow:** set preferences + leftovers on `/setup` → Claude generates a 7-day
plan on `/plan` (swap any single meal without touching the rest) → a merged,
aisle-grouped, exportable shopping list on `/shopping-list` with Woolworths
and Coles deep links.

## Installable as an app

WeekPlate is a PWA, using the same hand-rolled pattern as the root site's
`manifest.json` / `service-worker.js` / `js/register-sw.js` (see
`public/manifest.json`, `public/service-worker.js`, `public/register-sw.js`).
Open it in a mobile browser and "Add to Home Screen" (iOS Safari) / "Install
app" (Android Chrome / desktop Chrome/Edge) gives it its own icon and a
standalone window with no browser chrome, just like HelloWorld/Trip Planner
do. One difference from the root site's service worker: it only precaches
the app shell (pages, manifest, icons) and static assets it happens to
fetch — anything under `/api/*`, and any non-GET request, is deliberately
**never** cached, since that's live personalized data (meal plans, LLM
calls) that must always hit the network. Bump `CACHE_NAME` in
`public/service-worker.js` when you want existing installs to pick up a new
release immediately.

## Stack

Next.js 14 (App Router, TypeScript) + Tailwind, Postgres via Prisma, the
Anthropic SDK for structured (tool-use) recipe generation, Vitest for the
pure ingredient-consolidation logic. No login — each browser gets an
anonymous household id (a cookie, see `src/middleware.ts`); the data model
supports real auth later without a rewrite.

## Running it locally

1. **Postgres.** Either:
   - `docker compose up -d` (uses the bundled `docker-compose.yml`), or
   - point `DATABASE_URL` at any Postgres instance you already have (a free
     Neon/Supabase database works fine too).
2. Copy `.env.example` to `.env` and fill in `DATABASE_URL` and
   `ANTHROPIC_API_KEY` (get a key at https://console.anthropic.com/). Recipe
   generation and swapping won't work without the API key — everything else
   (preferences, leftovers, extras CRUD) will.
3. Install & migrate:
   ```
   npm install
   npx prisma migrate dev --name init
   ```
4. `npm run dev` and open http://localhost:3000.
5. Optional: `npm run db:seed` creates a demo household (preferences +
   sample leftovers) you can inspect with `npx prisma studio` — it's a
   separate household from your browser's, useful for poking at the data
   model directly rather than for driving the UI.

Run the unit tests (unit conversion, ingredient consolidation, leftover
subtraction, leftover text parsing — all pure functions, no DB/API needed)
with `npm test`.

> This was built and type-checked (`tsc`, `next build`, `vitest`) in an
> environment without Docker or a live Postgres/Anthropic key available, so
> those checks are what's actually been verified here — a real end-to-end
> run (generate → swap → shopping list against a live DB and the Claude
> API) still needs to happen once you've got `.env` filled in locally.

## How the pieces fit together

- **`prisma/schema.prisma`** — the data model. `Household` is the anonymous
  anchor; `Preferences`, `LeftoverItem`, `MealPlan`/`MealSlot`/`Recipe`,
  `ExtraItem` (one-off "extras" added to a specific week), `UsualExtra`
  (recurring favourites), and `CheckedItem` (per-item "already have this at
  home" ticks against the *merged* list) all hang off it.
- **`src/lib/llm/`** — `schema.ts` defines both the Zod validation shape and
  the hand-authored JSON Schema handed to Claude as a forced tool call
  (`return_meal_plan` / `return_swapped_meal`), so responses are always
  structured JSON, never free text to parse. `generatePlan.ts` and
  `swapSlot.ts` build the prompt (from preferences + declared leftovers),
  call the model, validate, and persist. `persist.ts` reconciles each
  declared leftover against what the model says it used
  (`usedLeftoverNames`) or couldn't place (`unplaceableLeftovers`, always
  surfaced in the UI with the model's stated reason — nothing silently
  disappears).
- **`src/lib/shoppingList/`** — `units.ts` (mass/volume/count conversion +
  purchasable pack-size rounding, e.g. "2.3 servings of mince" → "500g
  mince"), `normalizeName.ts` (AU naming + basic pluralization so "onion"
  and "onions" merge), `consolidate.ts` (the pure merge/subtract/round
  function — see its Vitest suite for the exact behaviour, including "never
  buy negative quantities" and "fully covered by a leftover → drop it
  entirely").
- **`src/lib/retailers/deepLinks.ts`** — Woolworths/Coles search deep links
  per item, plus the plain-text, CSV, and retailer-paste export formats.

## Grocery ordering integration — current status and next phase

This ships **Tier 1 only**, per the plan: a clean categorised list, exported
as plain text / CSV / a paste-friendly format, with per-item Woolworths and
Coles search deep links. Neither retailer publishes a public cart/checkout
API, so there's no one-tap "send to cart" yet — the user taps through from
the deep link.

**Proposed Phase 2 (not built, decision points flagged rather than assumed):**

- **Tier 2 — investigate each retailer's own "Shopping Lists" feature** for
  a supported bulk-add path (e.g. a barcode/SKU CSV import), rather than
  scraping. Needs manual research against both apps since neither documents
  this publicly; may not exist for both retailers equally.
- **Tier 3 — programmatic add-to-cart via either retailer's undocumented
  internal API.** Flagging this explicitly as a decision point rather than
  building it: it would need to be opt-in and disclosed, rate-limited, and
  reviewed against each site's Terms of Service before shipping, and never
  used to store/resell scraped pricing at scale. Don't build this without
  an explicit go-ahead.
- Also post-MVP per the original brief: per-item price estimation (a
  seeded/user-editable price list — no live pricing without a retailer
  API), pantry inventory tracking, batch-cooking awareness, saved/repeat
  meal plans, and a weekly nutrition-vs-TDEE summary.
