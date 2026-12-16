"use client";

import Link from "next/link";
import { useState } from "react";
import { filterSongs } from "@/lib/format";
import { SONG_ORDERS, sortSongs, type SongOrder } from "@/lib/librarySort";
import { MAX_SEEDS } from "@/lib/seeds";
import styles from "../ui.module.css";
import * as Icons from "./icons";
import { useHasHydrated, useLikedSongs, useVotes, type LikedSong } from "./library";
import PlaylistResults from "./PlaylistResults";
import SongList from "./SongList";
import SortPicker from "./SortPicker";
import { focusTarget, useFocusAfterRender } from "./useFocusAfterRender";
import { usePlaylist } from "./usePlaylist";

export default function LikedSongs() {
  const hydrated = useHasHydrated();
  const liked = useLikedSongs();
  const { setVote } = useVotes();
  const playlist = usePlaylist();
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState<SongOrder>("newest");
  const shown = sortSongs(filterSongs(liked, search), order);
  const focusAfterRender = useFocusAfterRender();

  async function unlike(song: LikedSong) {
    // The song's row goes, Unlike and all: focus the next song's Unlike (or the last one), or the
    // message under the list when a search shows none, or the note that there are no likes left.
    const index = shown.findIndex((shownSong) => shownSong.id === song.id);
    focusAfterRender(() => {
      const unlikes = [...document.querySelectorAll<HTMLElement>("[data-unlike]")];
      return unlikes[Math.min(index, unlikes.length - 1)] ?? focusTarget("liked-message") ?? focusTarget("liked-empty");
    });
    const problem = await setVote(song, null);
    setMessage(problem ?? `Removed “${song.title}” from Liked songs.`);
  }

  function playlistFromLikes() {
    // Marked unavailable while loading (not disabled, so it keeps keyboard focus); ignore presses.
    if (playlist.busy) return;
    const seeds = liked.slice(0, MAX_SEEDS);
    playlist.load(
      `seeds=${seeds.map((song) => song.id).join(",")}`,
      `Finding songs like your ${seeds.length === 1 ? "liked song" : `${seeds.length} newest likes`}…`,
    );
  }

  // Likes live in this browser, so the server can't know them; wait for the browser.
  if (!hydrated) return <p className={styles.notice}>Loading your liked songs…</p>;

  if (liked.length === 0) {
    return (
      <>
        {/* Unliking the last song still says it worked. */}
        {message && (
          <p className={styles.feedbackMessage} aria-live="polite">
            {message}
          </p>
        )}
        <p className={styles.notice} tabIndex={-1} data-focus="liked-empty">
          No liked songs yet. Make a playlist from a <Link href="/vibe">vibe</Link>,{" "}
          <Link href="/songs">songs</Link> or <Link href="/artists">artists</Link> and press Like on
          the ones you love. They&apos;ll show up here.
        </p>
      </>
    );
  }

  return (
    <>
      <p className={styles.playlistMeta}>
        {search.trim() ? `${shown.length} of ${liked.length}` : liked.length}{" "}
        {liked.length === 1 ? "song" : "songs"} · {SONG_ORDERS[order].toLowerCase()} · saved in this browser
      </p>
      <div className={styles.likedSearch}>
        <label htmlFor="liked-search" className={styles.label}>
          Search your liked songs
        </label>
        <div className={styles.inputRow}>
          <input
            id="liked-search"
            data-focus="liked-search"
            type="search"
            className={styles.input}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            maxLength={100}
            placeholder="Song, artist or album"
            autoComplete="off"
          />
          {liked.length > 1 && <SortPicker orders={SONG_ORDERS} value={order} onChange={setOrder} />}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className={styles.notice}>
          No liked songs match “{search.trim()}”.{" "}
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => {
              setSearch("");
              // The button goes with this note; put focus back in the search box.
              focusAfterRender(() => focusTarget("liked-search"));
            }}
          >
            Show all
          </button>
        </p>
      ) : (
        <SongList
          songs={shown}
          actions={(song, leaving) => (
            <button
              type="button"
              className={styles.action}
              data-unlike
              onClick={() => {
                leaving();
                unlike(song);
              }}
            >
              <Icons.Close /> Unlike<span className={styles.srOnly}> {song.title}</span>
            </button>
          )}
        />
      )}
      <p className={styles.feedbackMessage} aria-live="polite" tabIndex={-1} data-focus="liked-message">
        {message}
      </p>

      <div className={styles.likedPlaylist}>
        <button type="button" className={styles.button} onClick={playlistFromLikes} aria-disabled={playlist.busy || undefined}>
          {playlist.busy ? "Finding songs…" : "Make a playlist from my likes"}
        </button>
        <p className={styles.tuneNote}>
          Uses your {Math.min(liked.length, MAX_SEEDS)} newest likes as starting songs.
        </p>
      </div>
      <PlaylistResults
        status={playlist.status}
        onChange={playlist.updatePlaylist}
        onRefine={playlist.refine}
        onRetry={playlist.retry}
        refineNote={playlist.refineNote}
        emptyMessage={() => "Couldn’t find songs like your likes right now. Try again in a moment."}
        shareable={false}
      />
    </>
  );
}
