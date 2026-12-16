"use client";

import Link from "next/link";
import { vibeForTime } from "@/lib/moods";
import styles from "../ui.module.css";
import * as Icons from "./icons";
import { useHasHydrated } from "./library";

/** One tap to a mood that suits the listener's own clock: "Fri evening: pregame", after a clock. */
export default function RightNowVibe() {
  const hydrated = useHasHydrated();

  // The server doesn't know the listener's time zone (and Next won't let a page read the clock
  // while it's built ahead of time), so the clock is read only in the listener's browser. Until
  // then an invisible stand-in of the same size holds its place, so nothing below it moves.
  if (!hydrated) {
    return (
      <a className={`${styles.secondaryButton} ${styles.placeholderHidden}`} aria-hidden="true">
        <Icons.Clock />A vibe for right now
      </a>
    );
  }

  const { vibe, when } = vibeForTime(new Date());
  return (
    <Link
      href={`/vibe?v=${encodeURIComponent(vibe)}`}
      className={styles.secondaryButton}
      // Starts with the words on screen, so saying them (voice control) finds the link.
      aria-label={`${when}: ${vibe}, a playlist suggested for this time of day`}
    >
      <Icons.Clock />
      {when}: {vibe}
    </Link>
  );
}
