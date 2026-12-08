// Anonymous usage counts: what people do in Viber, day by day, so Om can see
// whether anyone comes back. Nothing here names a person: a visitor is a random
// id their browser made up, hashed again on the server before it's stored.

export const EVENT_KINDS = ["visit", "playlist", "save", "share", "export", "like", "dislike"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const EVENT_LABELS: Record<EventKind, string> = {
  visit: "Visits",
  playlist: "Playlists made",
  save: "Saves",
  share: "Links copied",
  export: "Exports",
  like: "Likes",
  dislike: "Dislikes",
};

export function isEventKind(value: unknown): value is EventKind {
  return typeof value === "string" && (EVENT_KINDS as readonly string[]).includes(value);
}

/** Days are counted in Om's time zone, so "today" on the stats page is their today. */
export const STATS_TIME_ZONE = "America/Chicago";

/** The calendar day ("2026-12-07") a moment falls on, in Om's time zone. */
export function dayKey(moment: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: STATS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(moment);
}

/** The day `offset` days after `day` (negative for before). */
export function addDays(day: string, offset: number): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date + offset)).toISOString().slice(0, 10);
}

/** The `count` days ending with `today`, newest first. */
export function recentDays(today: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => addDays(today, -index));
}

export interface DayActivity {
  counts: Partial<Record<EventKind, number>>;
  /** Hashed ids of everyone who did anything that day. */
  visitors: string[];
}

/** What the store hands back: each day's activity, and the day each visitor was first seen. */
export interface AnalyticsSnapshot {
  days: Record<string, DayActivity>;
  firstSeen: Record<string, string>;
}

export interface DaySummary {
  day: string;
  visitors: number;
  newVisitors: number;
  counts: Record<EventKind, number>;
}

export interface ReturnRate {
  /** Visitors first seen on a day whose following week is over. */
  cohort: number;
  /** How many of them came back within 7 days. */
  returned: number;
}

export interface AnalyticsSummary {
  days: DaySummary[];
  totals: Record<EventKind, number>;
  /** Different visitors across the whole window. */
  visitors: number;
  returnRate: ReturnRate;
}

function zeroCounts(): Record<EventKind, number> {
  return Object.fromEntries(EVENT_KINDS.map((kind) => [kind, 0])) as Record<EventKind, number>;
}

/**
 * Turns raw activity into the numbers the stats page shows, for the `window`
 * days ending today. The 7-day return rate only counts visitors first seen
 * at least 8 days ago, so everyone in it has had a full week to come back.
 */
export function summarize(snapshot: AnalyticsSnapshot, today: string, window = 30): AnalyticsSummary {
  const days = recentDays(today, window);
  const totals = zeroCounts();
  const everyone = new Set<string>();

  const summaries = days.map((day): DaySummary => {
    const activity = snapshot.days[day];
    const counts = zeroCounts();
    for (const kind of EVENT_KINDS) {
      counts[kind] = Math.max(0, activity?.counts[kind] ?? 0);
      totals[kind] += counts[kind];
    }
    const visitors = activity?.visitors ?? [];
    visitors.forEach((visitor) => everyone.add(visitor));
    return {
      day,
      visitors: visitors.length,
      newVisitors: visitors.filter((visitor) => snapshot.firstSeen[visitor] === day).length,
      counts,
    };
  });

  const returnRate: ReturnRate = { cohort: 0, returned: 0 };
  for (const day of days) {
    if (day > addDays(today, -8)) continue;
    const newcomers = (snapshot.days[day]?.visitors ?? []).filter((visitor) => snapshot.firstSeen[visitor] === day);
    for (const visitor of newcomers) {
      returnRate.cohort += 1;
      const cameBack = [1, 2, 3, 4, 5, 6, 7].some((offset) =>
        snapshot.days[addDays(day, offset)]?.visitors.includes(visitor),
      );
      if (cameBack) returnRate.returned += 1;
    }
  }

  return { days: summaries, totals, visitors: everyone.size, returnRate };
}
