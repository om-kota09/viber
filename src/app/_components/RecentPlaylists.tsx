"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { HAS_RECENT_ATTRIBUTE, type RecentPlaylist } from "@/lib/recent";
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

  // The script in layout.tsx marks the page with how many recent playlists this browser has
  // before it's drawn, so the empty slot below keeps their room until the list is read (no jump).
  // Kept in step here, so Clear and Undo (or a list changed in another tab) update the mark.
  const hasRecent = recent.length > 0;
  useEffect(() => {
    if (!hydrated) return;
    if (hasRecent) document.documentElement.setAttribute(HAS_RECENT_ATTRIBUTE, String(recent.length));
    else document.documentElement.removeAttribute(HAS_RECENT_ATTRIBUTE);
  }, [hydrated, hasRecent, recent.length]);

  if (!hydrated) return <div className={styles.recentSlot} />;
  // Nothing to show on a first visit.
  if (!hasRecent && !cleared) return null;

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
      {hasRecent && (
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
