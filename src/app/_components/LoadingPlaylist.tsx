"use client";

import { useEffect, useState } from "react";
import styles from "../ui.module.css";
import { EnergyShapePlaceholder } from "./EnergyShape";

/** After this long, the loading view says the search is still going. */
export const SLOW_AFTER_MS = 8000;

/** One placeholder row for each song a playlist starts with, so the page doesn't jump when they arrive. */
export const PLACEHOLDER_ROWS = 12;

/**
 * Shown while a playlist is made: what it's doing, then grey shapes laid out like the playlist to
 * come (its header with the cover, energy shape, "Why these songs?" and buttons, Refine it when the
 * page has it, and the song rows), so the songs land where the placeholders were. Screen readers hear the label from the results'
 * status line, so the shapes are hidden from them.
 */
export default function LoadingPlaylist({ label, refinable = false }: { label: string; refinable?: boolean }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div>
      {/* The header's box, cover and buttons, with what it's doing where the title's words go. */}
      <div className={`${styles.playlistHeader} ${styles.placeholderHeader}`}>
        <div className={styles.playlistHeading}>
          <span className={`${styles.cover} ${styles.heroCover}`} aria-hidden="true" />
          <div className={styles.playlistHeadingText}>
            <span className={styles.placeholderText} aria-hidden="true">
              <span className={styles.placeholderEyebrow} />
              <span className={styles.placeholderTitle} />
            </span>
            <p className={styles.notice}>
              <span className={styles.spinner} aria-hidden="true" /> {label}
            </p>
            {slow && (
              <p className={styles.notice}>
                Still looking. Big searches (and Feel) can take up to 20 seconds while Viber reads
                through listener playlists.
              </p>
            )}
          </div>
          <EnergyShapePlaceholder />
        </div>
        {/* Where "Why these songs?" will be: its own line across the header, as tall as its link. */}
        <div className={styles.whyPanel} aria-hidden="true">
          <span className={styles.placeholderWhy} />
        </div>
        {/* Play all, Shuffle, Save and Share & export. */}
        <div className={styles.playlistActions} aria-hidden="true">
          {Array.from({ length: 4 }, (_, pill) => (
            <span key={pill} className={styles.placeholderPill} />
          ))}
        </div>
      </div>
      {refinable && (
        <div className={styles.placeholderRefine} aria-hidden="true">
          <span className={styles.placeholderLabel} />
          <span className={styles.placeholderInput} />
        </div>
      )}
      <ol className={styles.trackList} aria-hidden="true">
        {Array.from({ length: PLACEHOLDER_ROWS }, (_, row) => (
          <li key={row} className={styles.placeholderTrack}>
            <span className={styles.artwork} />
            {/* Title, artist and reason, like a song's three lines, then (on phones) its buttons. */}
            <span className={styles.placeholderText}>
              <span style={{ width: `${70 - ((row * 13) % 30)}%` }} />
              <span style={{ width: `${45 - ((row * 7) % 20)}%` }} />
              <span style={{ width: `${60 - ((row * 11) % 25)}%` }} />
              <span className={styles.placeholderButtons} />
            </span>
            <span className={styles.placeholderPlay} />
          </li>
        ))}
      </ol>
    </div>
  );
}
