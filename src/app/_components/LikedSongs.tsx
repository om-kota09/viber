"use client";

import Link from "next/link";
import { useState } from "react";
import { filterSongs } from "@/lib/format";
import { SONG_ORDERS, sortSongs, type SongOrder } from "@/lib/librarySort";
import { MAX_SEEDS } from "@/lib/seeds";
import styles from "../ui.module.css";
import ActionToast, { useToast } from "./ActionToast";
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
  // What Unlike did, with Undo, in a message at the bottom of the screen.
  const { toast, show, clear } = useToast();
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState<SongOrder>("newest");
  const shown = sortSongs(filterSongs(liked, search), order);
  const focusAfterRender = useFocusAfterRender();

  async function unlike(song: LikedSong) {
    // The song's row goes, Unlike and all: focus the next song's Unlike (or the last one), or the
    // search box when a search shows none, or the note that there are no likes left.
    const index = shown.findIndex((shownSong) => shownSong.id === song.id);
    const lastShown = shown.length === 1;
    focusAfterRender(() => {
      const unlikes = [...document.querySelectorAll<HTMLElement>("[data-unlike]")];
      return unlikes[Math.min(index, unlikes.length - 1)] ?? focusTarget("liked-empty") ?? focusTarget("liked-search");
    });
    const problem = await setVote(song, null);
    if (problem) {
      show(problem);
      return;
    }
    show(`Removed “${song.title}” from Liked songs.`, () => likeAgain(song));
    // With no song left to move on to, Undo is the nearest thing to press.
    if (lastShown) focusAfterRender(() => focusTarget("liked-undo"));
  }

  /** Undo for Unlike: likes the song again from what was kept about it, and focuses its Unlike. */
  async function likeAgain(song: LikedSong) {
    focusAfterRender(() => focusTarget(`unlike-${song.id}`) ?? focusTarget("liked-search"));
    const problem = await setVote(song, "like");
    show(problem ?? `Put “${song.title}” back in Liked songs.`);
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

  // Kept in the same place whether or not any likes are left, so unliking the last song is still
  // announced, with its Undo (the key keeps it the same element in both layouts below).
  const toastBar = <ActionToast key="toast" toast={toast} onDismiss={clear} name="liked" />;

  if (liked.length === 0) {
    return (
      <>
        <p className={styles.notice} tabIndex={-1} data-focus="liked-empty">
          No liked songs yet. Make a playlist from a <Link href="/vibe">vibe</Link>,{" "}
          <Link href="/songs">songs</Link> or <Link href="/artists">artists</Link> and press Like on
          the ones you love. They&apos;ll show up here.
        </p>
        {toastBar}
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
              data-focus={`unlike-${song.id}`}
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
      <div className={styles.likedPlaylist}>
        <button type="button" className={styles.button} onClick={playlistFromLikes} aria-disabled={playlist.busy || undefined}>
          {playlist.busy ? "Finding songs…" : "Make a playlist from my likes"}
        </button>
        <p className={styles.tuneNote}>
          Uses your {Math.min(liked.length, MAX_SEEDS)} newest likes as starting songs.
        </p>
      </div>
      <PlaylistResults
        madeFrom="likes"
        status={playlist.status}
        onChange={playlist.updatePlaylist}
        onRefine={playlist.refine}
        onRetry={playlist.retry}
        refineNote={playlist.refineNote}
        onRefineUndo={playlist.undoRefine}
        emptyMessage={() => "Couldn’t find songs like your likes right now. Try again in a moment."}
        shareable={false}
      />
      {toastBar}
    </>
  );
}
