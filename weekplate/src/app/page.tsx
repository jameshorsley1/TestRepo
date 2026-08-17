import Link from "next/link";

export default function HomePage() {
  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 p-6 text-white shadow-sm">
        <h1 className="text-2xl font-bold">Plan the week. Skip the re-buying.</h1>
        <p className="mt-2 text-brand-50">
          Tell WeekPlate what's already in your fridge, set your household's preferences, and get a
          7-day meal plan that actually uses it up — then a single Woolworths/Coles-ready shopping list.
        </p>
        <Link
          href="/setup"
          className="mt-4 inline-block rounded-lg bg-white px-4 py-2 font-semibold text-brand-700 shadow hover:bg-brand-50"
        >
          Get started
        </Link>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <StepCard step="1" title="Setup" body="Household size, diet needs, dislikes, budget, time limit — and what needs using up." href="/setup" />
        <StepCard step="2" title="Plan" body="A 7-day meal plan built around your leftovers. Swap any single meal without disturbing the rest." href="/plan" />
        <StepCard step="3" title="Shop" body="One consolidated, aisle-grouped list with Woolworths/Coles deep links, ready to export." href="/shopping-list" />
      </section>
    </div>
  );
}

function StepCard({ step, title, body, href }: { step: string; title: string; body: string; href: string }) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm transition hover:border-brand-300 hover:shadow dark:border-neutral-800 dark:bg-neutral-900"
    >
      <div className="mb-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700 dark:bg-brand-700 dark:text-brand-50">
        {step}
      </div>
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{body}</p>
    </Link>
  );
}
