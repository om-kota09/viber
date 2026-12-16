"use client";

import Image from "next/image";
import { useEffect, useState, type CSSProperties } from "react";
import styles from "../ui.module.css";
import * as Icons from "./icons";

/** "0:07" for the time played and the slider's spoken position. */
function clock(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export interface NowPlayingSong {
  id: number;
  title: string;
  artist: string;
  artworkUrl: string | null;
}

/**
 * Pinned to the bottom of the screen while a preview plays: the song's cover and name (which
 * take you to it in the list), a slider showing (and moving) how far through it is, the time and
 * its place in the list, Like (on playlists), Pause or Resume, Previous and Next (during Play
 * all) and Stop, so the list can be scrolled freely.
 */
export default function NowPlayingBar({
  song,
  position,
  total,
  audio,
  playingAll,
  paused,
  loading,
  tint,
  liked = false,
  onToggleLike,
  playButton,
  onPauseResume,
  onPrevious,
  onNext,
  onSeek,
  onStop,
}: {
  song: NowPlayingSong | null;
  /** The song's place in the list (from 1) and the list's length, for "3 of 12". */
  position: number;
  total: number;
  audio: HTMLAudioElement | null;
  playingAll: boolean;
  paused: boolean;
  /** True while the song is loading or waiting for more of itself to arrive. */
  loading: boolean;
  /** The playlist's cover colour, for the progress line; left out, it's Viber's accent. */
  tint?: string | null;
  liked?: boolean;
  /** Likes or unlikes the song; left out (Liked songs, saved playlists), there's no heart. */
  onToggleLike?: () => void;
  /** The playing song's own play button in the list, which the song's name takes you to. */
  playButton: () => HTMLElement | null | undefined;
  onPauseResume: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (fraction: number) => void;
  onStop: () => void;
}) {
  const [progressAt, setProgressAt] = useState({ at: 0, length: 0 });
  // Screen readers hear each new song while playing all (otherwise nothing they hear changes).
  // Only a new song: pausing, resuming or playing one song by itself says nothing.
  const songId = song?.id ?? null;
  const [announcedId, setAnnouncedId] = useState(songId);
  const [announcement, setAnnouncement] = useState("");
  if (songId !== announcedId) {
    setAnnouncedId(songId);
    setAnnouncement(song && playingAll ? `Now playing: ${song.title} by ${song.artist}` : "");
  }

  // Follows the audio itself, so only this bar redraws as the song plays.
  useEffect(() => {
    if (!audio) return;
    const update = () => setProgressAt({ at: audio.currentTime, length: audio.duration || 0 });
    update();
    audio.addEventListener("timeupdate", update);
    audio.addEventListener("loadedmetadata", update);
    return () => {
      audio.removeEventListener("timeupdate", update);
      audio.removeEventListener("loadedmetadata", update);
    };
  }, [audio]);

  function showInList() {
    const target = playButton();
    if (!target) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    target.focus({ preventScroll: true });
  }

  // On the page before any song plays, so the first new song is read out too.
  const liveRegion = (
    <p className={styles.srOnly} aria-live="polite">
      {announcement}
    </p>
  );
  if (!song) return liveRegion;
  // No audio yet while the next song's link loads: start from 0, not the last song's place.
  const shown = audio ? progressAt : { at: 0, length: 0 };
  const progress = shown.length ? shown.at / shown.length : 0;
  const waiting = loading && !paused;

  return (
    <>
      {liveRegion}
      {/* Keeps the bar from covering the end of the list. */}
      <div className={styles.nowPlayingSpacer} aria-hidden="true" />
      <div
        className={styles.nowPlayingBar}
        role="region"
        aria-label="Now playing"
        style={tint ? ({ "--cover-tint": tint } as CSSProperties) : undefined}
      >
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
        {song.artworkUrl ? (
          <Image src={song.artworkUrl} alt="" width={40} height={40} className={styles.nowPlayingCover} />
        ) : (
          <span className={styles.nowPlayingCover} />
        )}
        <button type="button" className={styles.nowPlayingText} onClick={showInList} title="Show in the list">
          <strong>{song.title}</strong>
          <span>
            {song.artist} · {waiting ? "Loading…" : paused ? "paused" : "30-second preview"}
          </span>
        </button>
        <span className={styles.nowPlayingTime}>
          {clock(shown.at)} / {shown.length ? clock(shown.length) : "–:––"} · {position} of {total}
        </span>
        {onToggleLike && (
          <button
            type="button"
            className={`${styles.secondaryButton} ${styles.nowPlayingLike}`}
            aria-pressed={liked}
            onClick={onToggleLike}
            title="Like: rank this song higher for everyone"
          >
            <Icons.Heart />
            <span className={styles.srOnly}>Like {song.title}</span>
          </button>
        )}
        {/* On phones the buttons go on a line of their own, leaving the first to the song. */}
        <span className={styles.nowPlayingBreak} aria-hidden="true" />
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
          aria-busy={waiting}
        >
          {waiting ? <span className={styles.spinner} aria-hidden="true" /> : paused ? <Icons.Play /> : <Icons.Pause />}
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
