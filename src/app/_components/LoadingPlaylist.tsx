"use client";

import { useEffect, useState } from "react";
import styles from "../ui.module.css";

/** After this long, the loading view says the search is still going. */
export const SLOW_AFTER_MS = 8000;

/** Placeholder rows, about as many as fit on a screen, so the page doesn't jump when songs arrive. */
const PLACEHOLDER_ROWS = 6;

/**
 * Shown while a playlist is made: what it's doing, then grey rows shaped like the songs to come.
 * Screen readers hear the label from the results' status line, so the rows are hidden from them.
 */
export default function LoadingPlaylist({ label }: { label: string }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className={styles.loadingPlaylist}>
      <p className={styles.notice}>
        <span className={styles.spinner} aria-hidden="true" /> {label}
      </p>
      {slow && (
        <p className={styles.notice}>
          Still looking. Big searches (and Feel) can take up to 20 seconds while Viber reads through
          listener playlists.
        </p>
      )}
      <ol className={styles.trackList} aria-hidden="true">
        {Array.from({ length: PLACEHOLDER_ROWS }, (_, row) => (
          <li key={row} className={styles.placeholderTrack}>
            <span className={styles.artwork} />
            <span className={styles.placeholderText}>
              <span style={{ width: `${70 - ((row * 13) % 30)}%` }} />
              <span style={{ width: `${45 - ((row * 7) % 20)}%` }} />
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
