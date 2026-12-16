"use client";

import Image from "next/image";
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import type { SongEvidence } from "@/lib/evidence";
import { formatDuration } from "@/lib/format";
import type { FitLabel } from "@/lib/recommend";
import styles from "../ui.module.css";
import * as Icons from "./icons";
import type { SongInfo } from "./library";

/** "Strong fit" → "strong": the word a screen reader hears before the percentage, and the colour's class. */
const FIT_CLASS: Record<FitLabel, "strong" | "good" | "exploratory"> = {
  "Strong fit": "strong",
  "Good fit": "good",
  "Exploratory pick": "exploratory",
};

const FIT_STYLE = {
  strong: styles.fitStrong,
  good: styles.fitGood,
  exploratory: styles.fitExploratory,
};

/**
 * One song in a list: number, cover, title, artist line and (on playlists) the fit and why it was
 * picked, then a few buttons and play. Everything else waits under the song's More button, which
 * opens a panel in place under the row. The list keeps which row's panel is open, so only one is.
 */
export default function TrackRow({
  song,
  position,
  fit,
  reason,
  evidence,
  note,
  pinned = false,
  fresh = false,
  playing,
  paused,
  loading = false,
  onPlay,
  actions,
  moreActions,
  moreOpen,
  onMoreOpenChange,
  tutorialTarget = false,
}: {
  song: SongInfo;
  position: number;
  /** The song's fit, shown as a coloured percentage before the reason. Left out on Liked and Saved. */
  fit?: { label: FitLabel; score: number };
  /** Why the song was picked, kept to one line on phones (the full sentence is its tooltip). */
  reason?: string;
  /**
   * Vibe and genre playlists: how many sources the song is in, shown after the fit. The reason then
   * goes under it on wider screens and under More on phones.
   */
  evidence?: SongEvidence | null;
  /** A short extra line under the reason, such as "Moved up: you've liked …". */
  note?: ReactNode;
  pinned?: boolean;
  /** Marks a song that just took another's place (Trash, Swap, New picks), which glows for a moment. */
  fresh?: boolean;
  /** Whether this row's song is the one loaded in the preview player, and whether it's paused. */
  playing: boolean;
  paused: boolean;
  /** True while the playing song is loading or waiting for more of itself to arrive. */
  loading?: boolean;
  onPlay: () => void;
  /** The buttons always shown, before More (Like and Dislike, or a page's own like Unlike). */
  actions?: ReactNode;
  /** What More opens under the row. */
  moreActions: ReactNode;
  moreOpen: boolean;
  onMoreOpenChange: (open: boolean) => void;
  /** Marks this row's fit and buttons for the first-visit tutorial (the first song only). */
  tutorialTarget?: boolean;
}) {
  const panelId = useId();
  const moreRef = useRef<HTMLButtonElement>(null);

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !moreOpen) return;
    onMoreOpenChange(false);
    moreRef.current?.focus();
  }

  const fitClass = fit ? FIT_CLASS[fit.label] : null;
  const sounding = playing && !paused;
  const waiting = sounding && loading;

  return (
    <li
      className={`${styles.track} ${playing ? styles.nowPlaying : ""} ${pinned ? styles.pinnedTrack : ""}`}
      data-new={fresh || undefined}
    >
      <span className={styles.position}>{position}</span>
      {song.artworkUrl ? (
        <Image src={song.artworkUrl} alt="" width={56} height={56} className={styles.artwork} />
      ) : (
        <span className={styles.artwork} />
      )}
      <div className={styles.trackMain}>
        <div className={styles.trackText}>
          <span className={styles.trackTitleLine}>
            {pinned && (
              <span className={styles.pinMark} title="Pinned">
                <Icons.Pin />
                <span className={styles.srOnly}>Pinned: </span>
              </span>
            )}
            {playing && (
              // Three bars bouncing beside the playing song's name; they stand still while it's paused.
              <span className={styles.equaliser} data-paused={!sounding || undefined} aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            )}
            <a href={song.deezerUrl} target="_blank" rel="noreferrer" className={styles.trackTitle} title={song.title}>
              <bdi className={styles.trackName}>{song.title}</bdi>
              {song.explicit && (
                <>
                  <span className={styles.explicit} title="Explicit lyrics" aria-hidden="true">
                    E
                  </span>
                  <span className={styles.srOnly}>, explicit</span>
                </>
              )}
              <span className={styles.srOnly}> (opens on Deezer)</span>
            </a>
          </span>
          <span className={styles.trackArtist}>
            <bdi>{song.artist}</bdi> · {song.album} · {formatDuration(song.durationSeconds)}
          </span>
          {(fit || reason) && (
            <span className={styles.fitLine} title={evidence ? reason : undefined}>
              {fit && fitClass && (
                <span
                  className={`${styles.fitPill} ${FIT_STYLE[fitClass]}`}
                  data-tour={tutorialTarget ? "fit" : undefined}
                  title={fit.label}
                >
                  <span className={styles.srOnly}>Fit: {fitClass}, </span>
                  {Math.round(fit.score * 100)}%
                </span>
              )}
              {evidence ? (
                <>
                  <span className={styles.evidenceCount}>{evidence.text}</span>
                  {/* The words carry the meaning; the dots show it at a glance. */}
                  <span className={styles.evidenceDots} aria-hidden="true">
                    {Array.from({ length: evidence.total }, (_, index) => (
                      <span key={index} data-filled={index < evidence.filled || undefined} />
                    ))}
                  </span>
                </>
              ) : (
                reason && (
                  <span className={styles.reason} title={reason}>
                    {reason}
                  </span>
                )
              )}
            </span>
          )}
          {evidence && reason && (
            <span className={`${styles.reason} ${styles.reasonUnderCount}`} title={reason}>
              {reason}
            </span>
          )}
          {note}
        </div>
        <div className={styles.rowActions}>
          {actions}
          <button
            ref={moreRef}
            type="button"
            className={styles.rowAction}
            aria-label={`More for ${song.title}`}
            aria-expanded={moreOpen}
            aria-controls={panelId}
            data-focus={`more-${song.id}`}
            data-tour={tutorialTarget ? "votes" : undefined}
            title="More"
            onClick={() => onMoreOpenChange(!moreOpen)}
            onKeyDown={closeOnEscape}
          >
            <Icons.More />
          </button>
        </div>
      </div>
      {/* The panel comes before play so Tab goes More, then into the panel, then play; play keeps its
          grid area, so on screen it stays top right and the panel stays underneath. */}
      {moreOpen && (
        <div
          id={panelId}
          className={styles.morePanel}
          role="group"
          aria-label={`More for ${song.title}`}
          onKeyDown={closeOnEscape}
        >
          {reason && (
            // Phones cut the reason to one line, or leave it out for the count line, and touch has no
            // tooltip, so the panel shows it whole. Screen readers hear it in the row, unless the
            // count line took its place there.
            <p className={styles.panelReason} aria-hidden={evidence ? undefined : true}>
              {reason}
            </p>
          )}
          {moreActions}
        </div>
      )}
      <button
        type="button"
        className={styles.play}
        data-play={song.id}
        onClick={onPlay}
        disabled={!song.previewUrl}
        aria-busy={waiting}
        aria-label={
          song.previewUrl
            ? `${sounding ? "Pause" : "Play"} preview of ${song.title}`
            : `No preview available for ${song.title}`
        }
      >
        {waiting ? (
          <span className={styles.spinner} aria-hidden="true" />
        ) : sounding ? (
          <Icons.Pause />
        ) : (
          <Icons.Play />
        )}
      </button>
    </li>
  );
}
