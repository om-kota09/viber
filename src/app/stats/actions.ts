"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { addressFromHeaders, statsKeyRateLimiter, visitorId } from "@/lib/rateLimit";
import { isStatsKey, STATS_COOKIE, statsCookieValue } from "@/lib/statsAccess";

/** Checks the key typed on the stats page and, if it's right, remembers this browser for 30 days. */
export async function unlockStats(form: FormData) {
  const key = process.env.STATS_KEY;
  const given = form.get("key");
  if (!(await statsKeyRateLimiter.allow(visitorId(addressFromHeaders(await headers()))))) {
    redirect("/stats?problem=slow");
  }
  if (!key || typeof given !== "string" || !isStatsKey(given, key)) redirect("/stats?problem=wrong");
  (await cookies()).set(STATS_COOKIE, statsCookieValue(key), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/stats",
    maxAge: 30 * 24 * 60 * 60,
  });
  redirect("/stats");
}

export async function lockStats() {
  (await cookies()).delete({ name: STATS_COOKIE, path: "/stats" });
  redirect("/stats");
}
