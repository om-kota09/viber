// Who may see the stats page: whoever knows STATS_KEY, a secret set in Vercel's
// settings (and .env.local on a laptop). The browser keeps a cookie that proves
// it was given the key, never the key itself.

import { createHash, timingSafeEqual } from "node:crypto";

export const STATS_COOKIE = "viber-stats";

function digest(text: string): Buffer {
  return createHash("sha256").update(text).digest();
}

/** Compares in constant time, so how long a wrong guess takes says nothing about the key. */
function sameText(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

/** True when `given` is the stats key; always false when no key is set. */
export function isStatsKey(given: string, key: string | undefined): boolean {
  return Boolean(key) && sameText(given, key!);
}

/** What the cookie holds: derived from the key, so changing the key signs every browser out. */
export function statsCookieValue(key: string): string {
  return digest(`viber-stats-cookie:${key}`).toString("hex");
}

export function hasStatsCookie(cookie: string | undefined, key: string | undefined): boolean {
  return Boolean(key && cookie) && sameText(cookie!, statsCookieValue(key!));
}
