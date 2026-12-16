"use client";

import { useEffect, useState, type CSSProperties } from "react";
import styles from "../ui.module.css";
import * as Icons from "./icons";

/** "0:07" for the slider's spoken position. */
function clock(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * Pinned to the bottom of the screen while a preview plays: the song, a slider showing (and
 * moving) how far through it is, Pause or Resume, Previous and Next (during Play all) and Stop,
 * so the list can be scrolled freely.
 */
export default function NowPlayingBar({
  song,
  audio,
  playingAll,
  paused,
  onPauseResume,
  onPrevious,
  onNext,
  onSeek,
  onStop,
}: {
  song: { title: string; artist: string } | null;
  audio: HTMLAudioElement | null;
  playingAll: boolean;
  paused: boolean;
  onPauseResume: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (fraction: number) => void;
  onStop: () => void;
}) {
  const [position, setPosition] = useState({ at: 0, length: 0 });

  // Follows the audio itself, so only this bar redraws as the song plays.
  useEffect(() => {
    if (!audio) return;
    const update = () => setPosition({ at: audio.currentTime, length: audio.duration || 0 });
    update();
    audio.addEventListener("timeupdate", update);
    audio.addEventListener("loadedmetadata", update);
    return () => {
      audio.removeEventListener("timeupdate", update);
      audio.removeEventListener("loadedmetadata", update);
    };
  }, [audio]);

  if (!song) return null;
  // No audio yet while the next song's link loads: start from 0, not the last song's place.
  const shown = audio ? position : { at: 0, length: 0 };
  const progress = shown.length ? shown.at / shown.length : 0;

  return (
    <>
      {/* Keeps the bar from covering the end of the list. */}
      <div className={styles.nowPlayingSpacer} aria-hidden="true" />
      <div className={styles.nowPlayingBar} role="region" aria-label="Now playing">
        <input
          type="range"
          className={styles.nowPlayingSeek}
          min={0}
          max={1000}
          step={10}
          value={Math.round(progress * 1000)}
          onChange={(event) => onSeek(Number(event.target.value) / 1000)}
          disabled={!shown.length}
          aria-label="Position in song"
          aria-valuetext={`${clock(shown.at)} of ${clock(shown.length)}`}
          style={{ "--progress": `${progress * 100}%` } as CSSProperties}
        />
        <div className={styles.nowPlayingText}>
          <strong>{song.title}</strong>
          <span>
            {song.artist} · {paused ? "paused" : "30-second preview"}
          </span>
        </div>
        {playingAll && (
          <button type="button" className={styles.secondaryButton} onClick={onPrevious} aria-label="Previous song">
            <Icons.Prev />
          </button>
        )}
        <button
          type="button"
          className={styles.button}
          onClick={onPauseResume}
          aria-label={paused ? "Resume" : "Pause"}
        >
          {paused ? <Icons.Play /> : <Icons.Pause />}
        </button>
        {playingAll && (
          <button type="button" className={styles.secondaryButton} onClick={onNext} aria-label="Next song">
            <Icons.Next />
          </button>
        )}
        <button type="button" className={styles.secondaryButton} onClick={onStop} aria-label="Stop">
          <Icons.Close />
        </button>
      </div>
    </>
  );
}
