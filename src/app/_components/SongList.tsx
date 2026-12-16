"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "../ui.module.css";
import * as Icons from "./icons";
import type { SongInfo } from "./library";
import MoreLikeThis from "./MoreLikeThis";
import NowPlayingBar from "./NowPlayingBar";
import OpenIn from "./OpenIn";
import TrackRow from "./TrackRow";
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
   * Buttons always shown on each song, before its More button, such as Unlike. Call `leaving` before the song leaves the
   * list: it stops that song, or during Play all moves on to the next one.
   */
  actions?: (song: T, leaving: () => void) => ReactNode;
  /** More buttons beside Play all, such as Copy song list. */
  toolbar?: ReactNode;
}) {
  const preview = usePreview();
  const listRef = useRef<HTMLOListElement>(null);
  const focusAfterRender = useFocusAfterRender();
  // The song whose More panel (More like this, Open in) is open; one at a time.
  const [openMoreId, setOpenMoreId] = useState<number | null>(null);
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

  const playingIndex = songs.findIndex((song) => song.id === playingId);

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
        {songs.map((song, index) => (
          <TrackRow
            key={song.id}
            song={song}
            position={index + 1}
            playing={preview.playingId === song.id}
            paused={preview.paused}
            loading={preview.loading}
            onPlay={() => preview.toggle(song)}
            actions={actions?.(song, () => preview.skip(song.id))}
            moreOpen={openMoreId === song.id}
            onMoreOpenChange={(open) => setOpenMoreId(open ? song.id : null)}
            moreActions={
              <>
                <MoreLikeThis songId={song.id} title={song.title} />
                <OpenIn title={song.title} artist={song.artist} />
              </>
            }
          />
        ))}
      </ol>
      <NowPlayingBar
        song={songs[playingIndex] ?? null}
        position={playingIndex + 1}
        total={songs.length}
        audio={preview.audio}
        playingAll={preview.playingAll}
        paused={preview.paused}
        loading={preview.loading}
        playButton={() => listRef.current?.querySelector<HTMLElement>(`[data-play="${preview.playingId}"]`)}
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
