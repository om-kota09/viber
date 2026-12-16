"use client";

import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import { formatDuration } from "@/lib/format";
import styles from "../ui.module.css";
import * as Icons from "./icons";
import type { SongInfo } from "./library";
import MoreLikeThis from "./MoreLikeThis";
import NowPlayingBar from "./NowPlayingBar";
import OpenIn from "./OpenIn";
import { useFocusAfterRender } from "./useFocusAfterRender";
import { usePreview } from "./usePreview";

/** A plain list of songs with previews, for liked songs and saved playlists. */
export default function SongList<T extends SongInfo>({
  songs,
  actions,
  toolbar,
}: {
  songs: T[];
  /**
   * Buttons shown under each song, such as Unlike. Call `leaving` before the song leaves the
   * list: it stops that song, or during Play all moves on to the next one.
   */
  actions?: (song: T, leaving: () => void) => ReactNode;
  /** More buttons beside Play all, such as Copy song list. */
  toolbar?: ReactNode;
}) {
  const preview = usePreview();
  const listRef = useRef<HTMLOListElement>(null);
  const focusAfterRender = useFocusAfterRender();
  // Play all reads the list through this, so it follows songs removed while playing.
  const songsRef = useRef(songs);
  useEffect(() => {
    songsRef.current = songs;
  }, [songs]);
  // A song hidden by a search (or gone some other way) takes its play button and the bar with
  // it, so it stops rather than play on with nothing to pause it. (Unlike moves on first.)
  const { playingId, stop } = preview;
  useEffect(() => {
    if (playingId !== null && !songs.some((song) => song.id === playingId)) stop();
  }, [playingId, songs, stop]);

  return (
    <>
      <div className={styles.playlistActions}>
        <button
          type="button"
          className={styles.button}
          onClick={() => (preview.playingAll ? preview.stop() : preview.playAll(() => songsRef.current))}
          disabled={!songs.some((song) => song.previewUrl)}
        >
          {preview.playingAll ? (
            <>
              <Icons.Stop /> Stop
            </>
          ) : (
            <>
              <Icons.Play /> Play all
            </>
          )}
        </button>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => preview.playAll(() => songsRef.current, { shuffle: true })}
          disabled={!songs.some((song) => song.previewUrl)}
        >
          <Icons.Shuffle /> Shuffle
        </button>
        {toolbar}
      </div>
      <ol className={styles.trackList} ref={listRef}>
        {songs.map((song) => (
          <li
            key={song.id}
            className={`${styles.likedTrack} ${preview.playingId === song.id ? styles.nowPlaying : ""}`}
          >
            {song.artworkUrl ? (
              <Image src={song.artworkUrl} alt="" width={56} height={56} className={styles.artwork} />
            ) : (
              <span className={styles.artwork} />
            )}
            <div className={styles.trackInfo}>
              <a href={song.deezerUrl} target="_blank" rel="noreferrer" className={styles.trackTitle}>
                <span className={styles.trackName}>{song.title}</span>
                {song.explicit && (
                  <span className={styles.explicit} title="Explicit lyrics">
                    E
                  </span>
                )}
              </a>
              <span className={styles.trackArtist}>
                {song.artist} · {song.album} · {formatDuration(song.durationSeconds)}
              </span>
              <div className={styles.actions}>
                {actions?.(song, () => preview.skip(song.id))}
                <MoreLikeThis songId={song.id} title={song.title} />
                <OpenIn title={song.title} artist={song.artist} />
              </div>
            </div>
            <button
              type="button"
              className={styles.play}
              data-play={song.id}
              onClick={() => preview.toggle(song)}
              disabled={!song.previewUrl}
              aria-label={
                song.previewUrl
                  ? `${preview.playingId === song.id && !preview.paused ? "Pause" : "Play"} preview of ${song.title}`
                  : `No preview available for ${song.title}`
              }
            >
              {preview.playingId === song.id && !preview.paused ? <Icons.Pause /> : <Icons.Play />}
            </button>
          </li>
        ))}
      </ol>
      <NowPlayingBar
        song={songs.find((song) => song.id === preview.playingId) ?? null}
        audio={preview.audio}
        playingAll={preview.playingAll}
        paused={preview.paused}
        onPauseResume={preview.pauseResume}
        onPrevious={preview.previous}
        onNext={preview.next}
        onSeek={preview.seek}
        onStop={() => {
          // The bar goes away with its Stop button; keep focus on the song that was playing.
          const playing = preview.playingId;
          preview.stop();
          focusAfterRender(() => listRef.current?.querySelector<HTMLElement>(`[data-play="${playing}"]`));
        }}
      />
    </>
  );
}
