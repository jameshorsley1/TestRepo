import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// MVP has no login flow. Every browser is assigned an anonymous household
// id (a cookie) on its first request, which every page/API route then
// uses to scope preferences, leftovers, plans, and usual-extras. This is
// the only place a fresh id is minted; everywhere else just reads the
// cookie (see src/lib/household.ts).
const HOUSEHOLD_COOKIE = "wp_household_id";

export function middleware(request: NextRequest) {
  const existing = request.cookies.get(HOUSEHOLD_COOKIE)?.value;
  if (existing) return NextResponse.next();

  const response = NextResponse.next();
  response.cookies.set(HOUSEHOLD_COOKIE, crypto.randomUUID(), {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
  return response;
}

export const config = {
  matcher: "/((?!_next/static|_next/image|favicon.ico).*)",
};
