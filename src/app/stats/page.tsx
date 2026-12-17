import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { dayKey, EVENT_KINDS, EVENT_LABELS, recentDays, summarize, type AnalyticsSummary } from "@/lib/analytics";
import { analyticsStore } from "@/lib/analyticsStore";
import {
  LATENCY_STAGE_LABELS,
  LATENCY_STAGES,
  LATENCY_WINDOW_DAYS,
  MAX_LATENCY_SAMPLES_PER_DAY,
  summarizeLatency,
  type LatencySummary,
} from "@/lib/latency";
import { hasStatsCookie, STATS_COOKIE } from "@/lib/statsAccess";
import PageHeader from "../_components/PageHeader";
import styles from "../ui.module.css";
import { lockStats, unlockStats } from "./actions";

export const metadata: Metadata = { title: "Stats · Viber", robots: { index: false, follow: false } };

const WINDOW_DAYS = 30;

const PROBLEMS: Record<string, string> = {
  wrong: "That isn't the key. Check it and try again.",
  slow: "Too many tries. Wait a minute and try again.",
};

export default function StatsPage({ searchParams }: PageProps<"/stats">) {
  return (
    <main className={styles.page}>
      <PageHeader title="Usage stats">
        Anonymous counts of what people do in Viber, for its maker. Only someone with the key can see them.
      </PageHeader>
      <Suspense fallback={<p>Loading the numbers…</p>}>
        <StatsGate searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function StatsGate({ searchParams }: Pick<PageProps<"/stats">, "searchParams">) {
  const key = process.env.STATS_KEY;
  const cookie = (await cookies()).get(STATS_COOKIE)?.value;
  if (!key) return <p>Stats are switched off here: no STATS_KEY is set.</p>;
  if (!hasStatsCookie(cookie, key)) {
    const { problem } = await searchParams;
    return <UnlockForm problem={typeof problem === "string" ? PROBLEMS[problem] : undefined} />;
  }

  const today = dayKey(new Date());
  let summary: AnalyticsSummary;
  let latency: LatencySummary;
  try {
    const [snapshot, samples] = await Promise.all([
      analyticsStore.read(recentDays(today, WINDOW_DAYS)),
      analyticsStore.readLatency(recentDays(today, LATENCY_WINDOW_DAYS)),
    ]);
    summary = summarize(snapshot, today, WINDOW_DAYS);
    latency = summarizeLatency(samples);
  } catch (error) {
    console.error("Reading stats failed:", error instanceof Error ? error.message : error);
    return <p className={styles.error}>Couldn&apos;t read the numbers just now. Reload to try again.</p>;
  }
  return <StatsReport summary={summary} latency={latency} />;
}

function UnlockForm({ problem }: { problem?: string }) {
  return (
    <form action={unlockStats} className={styles.form}>
      <label htmlFor="stats-key" className={styles.label}>
        Stats key
      </label>
      <div className={styles.inputRow}>
        <input
          id="stats-key"
          name="key"
          type="password"
          autoComplete="current-password"
          required
          className={styles.input}
          aria-describedby={problem ? "stats-problem" : undefined}
        />
        <button type="submit" className={styles.button}>
          Show stats
        </button>
      </div>
      {problem && (
        <p id="stats-problem" className={styles.error} role="alert">
          {problem}
        </p>
      )}
    </form>
  );
}

/** "Mon, Dec 7" for "2026-12-07". */
function formatDay(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "120 ms", or "1.4 s" from a second up. */
function formatMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
}

function LatencyReport({ latency }: { latency: LatencySummary }) {
  if (latency.count === 0) {
    return <p>No playlists have been timed in the last {LATENCY_WINDOW_DAYS} days yet.</p>;
  }
  return (
    <>
      <p>
        From the last {plural(latency.count, "playlist")} made. Half took less than the p50 time; all but the
        slowest 1 in 20 took less than the p95 time.
      </p>
      <div className={styles.fitTableScroll}>
        <table className={styles.fitTable}>
          <thead>
            <tr>
              <th scope="col">Stage</th>
              <th scope="col">p50</th>
              <th scope="col">p95</th>
            </tr>
          </thead>
          <tbody>
            {LATENCY_STAGES.map((stage) => (
              <tr key={stage}>
                <th scope="row">{LATENCY_STAGE_LABELS[stage]}</th>
                <td>{formatMs(latency.stages[stage].p50)}</td>
                <td>{formatMs(latency.stages[stage].p95)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function StatsReport({ summary, latency }: { summary: AnalyticsSummary; latency: LatencySummary }) {
  const [today] = summary.days;
  const activeDays = summary.days.filter((day) => day.visitors > 0);
  const { cohort, returned } = summary.returnRate;

  return (
    <article className={styles.prose}>
      <h2>Today, {formatDay(today.day)}</h2>
      <p>
        {plural(today.visitors, "visitor")} ({today.newVisitors} new), {plural(today.counts.playlist, "playlist")}{" "}
        made, {plural(today.counts.save, "save")}.
      </p>

      <h2>Last {WINDOW_DAYS} days</h2>
      <ul>
        <li>{plural(summary.visitors, "different visitor")}</li>
        {EVENT_KINDS.map((kind) => (
          <li key={kind}>
            {EVENT_LABELS[kind]}: {summary.totals[kind]}
          </li>
        ))}
        <li>
          Came back within 7 days:{" "}
          {cohort === 0
            ? "not enough data yet (this counts visitors first seen at least 8 days ago)"
            : `${returned} of ${cohort} (${Math.round((returned / cohort) * 100)}%)`}
        </li>
      </ul>

      <h2>Day by day</h2>
      {activeDays.length === 0 ? (
        <p>Nobody has used Viber in the last {WINDOW_DAYS} days yet.</p>
      ) : (
        <div className={styles.fitTableScroll}>
          <table className={styles.fitTable}>
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Visitors (new)</th>
                {EVENT_KINDS.map((kind) => (
                  <th scope="col" key={kind}>
                    {EVENT_LABELS[kind]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeDays.map((day) => (
                <tr key={day.day}>
                  <th scope="row">{formatDay(day.day)}</th>
                  <td>
                    {day.visitors} ({day.newVisitors})
                  </td>
                  {EVENT_KINDS.map((kind) => (
                    <td key={kind}>{day.counts[kind]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>How long playlists take</h2>
      <LatencyReport latency={latency} />

      <h2>What these count</h2>
      <p>
        Only real events, counted from when this page was added; nothing earlier is estimated. Days run on
        Chicago time. A visitor is one browser: the same person on a phone and a laptop counts twice, and
        clearing site data makes them new again. Browsers that send Global Privacy Control or Do Not Track
        aren&apos;t counted at all. Each Tune it change that rebuilds a playlist counts as a playlist made.
        Exports include Copy song list, Export to a music app and Open in.
      </p>
      <p>
        Playlist times are measured on the server, from the request arriving to the playlist being ready, for
        the last {LATENCY_WINDOW_DAYS} days, keeping at most {MAX_LATENCY_SAMPLES_PER_DAY} a day. Each stage
        is how long at least one of its calls was running, so stages that overlap can add up to more than the
        whole request. Scoring and variety is the time nothing was being waited on. Answers Viber had kept
        from Deezer recently take almost no time. Failed requests aren&apos;t timed.
      </p>

      <form action={lockStats}>
        <button type="submit" className={styles.secondaryButton}>
          Lock stats on this browser
        </button>
      </form>
    </article>
  );
}
