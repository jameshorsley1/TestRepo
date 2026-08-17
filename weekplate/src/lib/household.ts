import { cookies } from "next/headers";
import { prisma } from "@/lib/db";

const HOUSEHOLD_COOKIE = "wp_household_id";

/**
 * Reads the anonymous household id minted by middleware.ts and ensures a
 * matching Household row exists (idempotent upsert), creating a fresh
 * default Preferences row alongside it the first time. Safe to call from
 * any Route Handler or Server Component.
 */
export async function getOrCreateHousehold() {
  const id = cookies().get(HOUSEHOLD_COOKIE)?.value;
  if (!id) {
    // Should not happen once middleware has run, but fail safe rather than
    // silently scoping data to "undefined".
    throw new Error(
      "No household cookie found. Is middleware.ts configured for this route?"
    );
  }

  const household = await prisma.household.upsert({
    where: { id },
    update: {},
    create: {
      id,
      preferences: {
        create: {},
      },
    },
  });

  return household;
}

export async function getHouseholdId() {
  const household = await getOrCreateHousehold();
  return household.id;
}
