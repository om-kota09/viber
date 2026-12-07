"use client";

import { useEffect, useState } from "react";
import styles from "../ui.module.css";

/**
 * Pinned to the bottom of the screen while a preview plays: the song, how far
 * through it is, and Next (during Play all) and Stop, so the list can be
 * scrolled freely.
 */
export default function NowPlayingBar({
  song,
  audio,
  playingAll,
  onNext,
  onStop,
}: {
  song: { title: string; artist: string } | null;
  audio: HTMLAudioElement | null;
  playingAll: boolean;
  onNext: () => void;
  onStop: () => void;
}) {
  const [progress, setProgress] = useState(0);

  // Follows the audio itself, so only this bar redraws as the song plays.
  useEffect(() => {
    if (!audio) return;
    const update = () => setProgress(audio.duration ? audio.currentTime / audio.duration : 0);
    update();
    audio.addEventListener("timeupdate", update);
    return () => audio.removeEventListener("timeupdate", update);
  }, [audio]);

  if (!song) return null;

  return (
    <>
      {/* Keeps the bar from covering the end of the list. */}
      <div className={styles.nowPlayingSpacer} aria-hidden="true" />
      <div className={styles.nowPlayingBar} role="region" aria-label="Now playing">
        <div
          className={styles.nowPlayingProgress}
          style={{ transform: `scaleX(${progress})` }}
          aria-hidden="true"
        />
        <div className={styles.nowPlayingText}>
          <strong>{song.title}</strong>
          <span>{song.artist} · 30-second preview</span>
        </div>
        {playingAll && (
          <button type="button" className={styles.secondaryButton} onClick={onNext} aria-label="Next song">
            ⏭
          </button>
        )}
        <button type="button" className={styles.button} onClick={onStop} aria-label="Stop">
          ❚❚
        </button>
      </div>
    </>
  );
}
