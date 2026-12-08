"use client";

// Sends anonymous usage counts ("a playlist was made") to /api/events. The
// browser picks a random id once, so repeat visits can be told apart from new
// ones; nothing else about the visitor is sent. Browsers asking not to be
// tracked (Global Privacy Control or Do Not Track) send nothing at all.

import type { EventKind } from "@/lib/analytics";

const VISITOR_KEY = "viber.visitor";
const VISIT_COUNTED_KEY = "viber.visit-counted";

// Used when the browser won't store anything, so one visit still counts as one visitor.
let idForThisPage: string | null = null;

/** True when the browser asks sites not to track it. */
export function trackingDeclined(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.globalPrivacyControl === true || nav.doNotTrack === "1";
}

function browserId(): string {
  try {
    const saved = localStorage.getItem(VISITOR_KEY);
    if (saved) return saved;
    const made = crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, made);
    return made;
  } catch {
    idForThisPage ??= crypto.randomUUID();
    return idForThisPage;
  }
}

/** Counts one event. Never throws and never waits: counting must not get in the visitor's way. */
export function track(kind: EventKind): void {
  if (typeof window === "undefined" || trackingDeclined()) return;
  try {
    fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, visitor: browserId() }),
      // Still sent if the visitor leaves the page right away.
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Some browsers refuse keepalive requests; a lost count doesn't matter.
  }
}

/** Counts a visit once per tab, however many pages it opens. */
export function trackVisit(): void {
  try {
    if (sessionStorage.getItem(VISIT_COUNTED_KEY)) return;
    sessionStorage.setItem(VISIT_COUNTED_KEY, "1");
  } catch {
    // Without session storage each page load counts as a visit; still the same visitor.
  }
  track("visit");
}
