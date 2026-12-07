"use client";

import Link from "next/link";
import { useState } from "react";
import type { RecentPlaylist } from "@/lib/recent";
import styles from "../ui.module.css";
import { useHasHydrated, useRecentPlaylists } from "./library";
import { focusTarget, useFocusAfterRender } from "./useFocusAfterRender";

/** "Pick up where you left off": the last few playlists made on this browser, one tap to make again. */
export default function RecentPlaylists() {
  const hydrated = useHasHydrated();
  const { recent, clear, restore } = useRecentPlaylists();
  // The list just cleared, so one mistaken tap on Clear can be undone.
  const [cleared, setCleared] = useState<RecentPlaylist[] | null>(null);
  const focusAfterRender = useFocusAfterRender();

  // Nothing to show on a first visit, or before the browser's list has been read.
  if (!hydrated || (recent.length === 0 && !cleared)) return null;

  function clearList() {
    setCleared(recent);
    clear();
    // Clear goes away with the list; keep focus here, on Undo.
    focusAfterRender(() => focusTarget("recent-undo"));
  }

  function undoClear() {
    if (!cleared) return;
    restore(cleared);
    setCleared(null);
    focusAfterRender(() => focusTarget("recent-first"));
  }

  return (
    <section className={styles.exploreGroup} aria-labelledby="recent-heading">
      <h2 className={styles.exploreHeading} id="recent-heading">
        Pick up where you left off
      </h2>
      {recent.length > 0 && (
        <div className={styles.examples}>
          {recent.map((playlist, index) => (
            <Link
              key={playlist.href}
              href={playlist.href}
              className={styles.chipLink}
              data-focus={index === 0 ? "recent-first" : undefined}
            >
              {playlist.title.charAt(0).toUpperCase() + playlist.title.slice(1)}
            </Link>
          ))}
          <button type="button" className={styles.linkButton} onClick={clearList}>
            Clear
          </button>
        </div>
      )}
      <p className={styles.feedbackMessage} aria-live="polite">
        {cleared && recent.length === 0 && (
          <>
            Cleared your recent playlists.{" "}
            <button type="button" className={styles.linkButton} onClick={undoClear} data-focus="recent-undo">
              Undo
            </button>
          </>
        )}
      </p>
    </section>
  );
}
