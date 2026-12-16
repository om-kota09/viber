"use client";

import Link from "next/link";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import {
  cleanPlaylistTitle,
  formatPlaylistLength,
  formatSongList,
  MAX_PLAYLIST_TITLE_LENGTH,
  songCount,
} from "@/lib/format";
import { moveSong, withoutSong, withSongAt } from "@/lib/editPlaylist";
import { PLAYLIST_ORDERS, sortPlaylists, type PlaylistOrder } from "@/lib/librarySort";
import styles from "../ui.module.css";
import * as Icons from "./icons";
import { track } from "./analytics";
import { copyText } from "./clipboard";
import DownloadCsv from "./DownloadCsv";
import DownloadM3u from "./DownloadM3u";
import ExportToMusicApp from "./ExportToMusicApp";
import ShareMenu from "./ShareMenu";
import PlaylistCover from "./PlaylistCover";
import { useHasHydrated, useSavedPlaylists, type SavedPlaylist, type SongInfo } from "./library";
import SongList from "./SongList";
import SortPicker from "./SortPicker";
import { focusTarget, useFocusAfterRender } from "./useFocusAfterRender";

const savedDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

export default function SavedPlaylists() {
  const hydrated = useHasHydrated();
  const { playlists: newestFirst, remove, restore, rename, setSongs } = useSavedPlaylists();
  const [order, setOrder] = useState<PlaylistOrder>("newest");
  const playlists = sortPlaylists(newestFirst, order);
  const [openId, setOpenId] = useState<string | null>(null);
  const [deleted, setDeleted] = useState<SavedPlaylist | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  // The playlist whose song list couldn't be copied, so the message shows under that one only.
  const [copyFailedId, setCopyFailedId] = useState<string | null>(null);
  // The playlist being renamed and the name typed so far.
  const [renaming, setRenaming] = useState<{ id: string; draft: string } | null>(null);
  // Said when the browser wouldn't keep a new name (a nearly full storage refuses a longer one).
  const [renameNotKept, setRenameNotKept] = useState("");
  // The song just taken out of a playlist, with where it was, so Undo can put it back.
  const [removedSong, setRemovedSong] = useState<{ playlistId: string; song: SongInfo; index: number } | null>(
    null,
  );
  // Said under an open playlist after a change, or when the browser wouldn't keep one.
  const [editNote, setEditNote] = useState("");
  // Delete, Undo and the rename form remove the button that had focus; this moves it nearby.
  const focusAfterRender = useFocusAfterRender();

  function stopRenaming(id: string) {
    setRenaming(null);
    focusAfterRender(() => focusTarget(`rename-${id}`));
  }

  function saveRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!renaming) return;
    const title = cleanPlaylistTitle(renaming.draft);
    if (!title) return; // The Save button is disabled for blank names; Enter does nothing either.
    const kept = rename(renaming.id, title);
    setRenameNotKept(
      kept
        ? ""
        : `Renamed to “${title}” for this visit only. This browser isn't letting Viber keep it (its storage may be full or blocked), so the old name comes back when you close this tab.`,
    );
    stopRenaming(renaming.id);
  }

  function cancelOnEscape(event: KeyboardEvent<HTMLInputElement>, id: string) {
    if (event.key === "Escape") stopRenaming(id);
  }

  async function copySongList(playlist: SavedPlaylist) {
    const copied = await copyText(formatSongList(playlist.title, playlist.songs));
    if (copied) track("export");
    setCopiedId(copied ? playlist.id : null);
    setCopyFailedId(copied ? null : playlist.id);
  }

  function keepSongs(playlist: SavedPlaylist, songs: SongInfo[], note: string) {
    const kept = setSongs(playlist.id, songs);
    setEditNote(
      kept
        ? note
        : `${note} For this visit only: this browser isn't letting Viber keep changes (its storage may be full or blocked).`,
    );
  }

  function moveUpOrDown(playlist: SavedPlaylist, song: SongInfo, direction: -1 | 1) {
    const index = playlist.songs.findIndex((each) => each.id === song.id);
    const moved = moveSong(playlist.songs, index, direction);
    if (moved === playlist.songs) return;
    setRemovedSong(null);
    keepSongs(playlist, moved, `Moved “${song.title}” to number ${index + direction + 1}.`);
    // Keep focus on the button that was pressed, or its partner once the song reaches an end.
    const atEnd = index + direction === 0 || index + direction === playlist.songs.length - 1;
    const pressed = direction === -1 ? "up" : "down";
    const other = direction === -1 ? "down" : "up";
    focusAfterRender(() => focusTarget(`${atEnd ? other : pressed}-${song.id}`));
  }

  function removeSong(playlist: SavedPlaylist, song: SongInfo) {
    const index = playlist.songs.findIndex((each) => each.id === song.id);
    setRemovedSong({ playlistId: playlist.id, song, index });
    const remaining = withoutSong(playlist.songs, song.id);
    keepSongs(playlist, remaining, `Removed “${song.title}”.`);
    // Like Unlike on Liked songs: focus stays in the list, on the next song (or the new last one).
    // Undo waits under the list. With one song left it has no Remove (and Up and Down are off),
    // so focus goes to the note with Undo.
    const next = remaining[Math.min(index, remaining.length - 1)];
    focusAfterRender(() => focusTarget(`remove-${next.id}`) ?? focusTarget("song-note"));
  }

  function undoRemoveSong() {
    if (!removedSong) return;
    const playlist = playlists.find((each) => each.id === removedSong.playlistId);
    if (!playlist) return;
    const songs = withSongAt(playlist.songs, removedSong.song, removedSong.index);
    keepSongs(playlist, songs, `Put back “${removedSong.song.title}”.`);
    setRemovedSong(null);
    focusAfterRender(() => focusTarget(`remove-${removedSong.song.id}`));
  }

  function deletePlaylist(playlist: SavedPlaylist) {
    remove(playlist.id);
    setRenameNotKept("");
    setDeleted(playlist);
    if (openId === playlist.id) setOpenId(null);
    focusAfterRender(() => focusTarget("saved-undo"));
  }

  function undoDelete() {
    if (!deleted) return;
    restore(deleted);
    setDeleted(null);
    focusAfterRender(() => focusTarget(`open-${deleted.id}`));
  }

  // Saved playlists live in this browser, so the server can't know them; wait for the browser.
  if (!hydrated) return <p className={styles.notice}>Loading your saved playlists…</p>;

  return (
    <>
      <p className={styles.feedbackMessage} aria-live="polite">
        {renameNotKept}
        {deleted && (
          <>
            Deleted “{deleted.title}”.{" "}
            <button type="button" className={styles.linkButton} onClick={undoDelete} data-focus="saved-undo">
              Undo
            </button>
          </>
        )}
      </p>

      {playlists.length === 0 ? (
        <p className={styles.notice}>
          No saved playlists yet. Make one from a <Link href="/vibe">vibe</Link>,{" "}
          <Link href="/songs">songs</Link>, <Link href="/artists">artists</Link> or a{" "}
          <Link href="/genres">genre</Link>, then press Save playlist.
        </p>
      ) : (
        <>
          {playlists.length > 1 && (
            <p className={styles.savedSort}>
              <SortPicker orders={PLAYLIST_ORDERS} value={order} onChange={setOrder} />
            </p>
          )}
          <ul className={styles.savedList}>
            {playlists.map((playlist) => {
              const open = openId === playlist.id;
              const length = playlist.songs.reduce((sum, song) => sum + song.durationSeconds, 0);
              return (
                <li key={playlist.id} className={styles.savedItem}>
                  <div className={styles.savedHeader}>
                    <PlaylistCover songs={playlist.songs} size={56} />
                    {renaming?.id === playlist.id ? (
                      <form className={styles.renameForm} onSubmit={saveRename}>
                        <input
                          className={styles.input}
                          value={renaming.draft}
                          onChange={(event) => setRenaming({ id: playlist.id, draft: event.target.value })}
                          onKeyDown={(event) => cancelOnEscape(event, playlist.id)}
                          maxLength={MAX_PLAYLIST_TITLE_LENGTH}
                          aria-label="New name for this playlist"
                          autoFocus
                        />
                        <button
                          type="submit"
                          className={styles.secondaryButton}
                          disabled={!cleanPlaylistTitle(renaming.draft)}
                        >
                          Save
                        </button>
                        <button type="button" className={styles.linkButton} onClick={() => stopRenaming(playlist.id)}>
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={styles.savedToggle}
                          aria-expanded={open}
                          data-focus={`open-${playlist.id}`}
                          onClick={() => {
                            setOpenId(open ? null : playlist.id);
                            setEditNote("");
                            setRemovedSong(null);
                          }}
                        >
                          <span className={styles.cardTitle}>
                            {open ? "▾" : "▸"} {playlist.title.charAt(0).toUpperCase() + playlist.title.slice(1)}
                          </span>
                          <span className={styles.cardBlurb}>
                            {songCount(playlist.songs.length)} · {formatPlaylistLength(length)} · from{" "}
                            {playlist.basedOn} · saved {savedDate.format(playlist.updatedAt)}
                          </span>
                        </button>
                        <div className={styles.savedButtons}>
                          <button
                            type="button"
                            className={styles.action}
                            onClick={() => setRenaming({ id: playlist.id, draft: playlist.title })}
                            data-focus={`rename-${playlist.id}`}
                            aria-label={`Rename ${playlist.title}`}
                          >
                            <Icons.Pencil /> Rename
                          </button>
                          <button
                            type="button"
                            className={styles.action}
                            onClick={() => deletePlaylist(playlist)}
                            aria-label={`Delete ${playlist.title}`}
                          >
                            <Icons.Trash /> Delete
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                  {open && (
                    <>
                      <SongList
                        songs={playlist.songs}
                        actions={(song, leaving) => {
                          const index = playlist.songs.findIndex((each) => each.id === song.id);
                          return (
                            <>
                              <button
                                type="button"
                                className={`${styles.action} ${styles.moveButton}`}
                                onClick={() => moveUpOrDown(playlist, song, -1)}
                                disabled={index === 0}
                                data-focus={`up-${song.id}`}
                                aria-label={`Move ${song.title} up`}
                              >
                                ↑<span className={styles.wideOnly}> Up</span>
                              </button>
                              <button
                                type="button"
                                className={`${styles.action} ${styles.moveButton}`}
                                onClick={() => moveUpOrDown(playlist, song, 1)}
                                disabled={index === playlist.songs.length - 1}
                                data-focus={`down-${song.id}`}
                                aria-label={`Move ${song.title} down`}
                              >
                                ↓<span className={styles.wideOnly}> Down</span>
                              </button>
                              {/* The last song stays; Delete removes the whole playlist. */}
                              {playlist.songs.length > 1 && (
                                <button
                                  type="button"
                                  className={styles.action}
                                  onClick={() => {
                                    leaving();
                                    removeSong(playlist, song);
                                  }}
                                  data-focus={`remove-${song.id}`}
                                  aria-label={`Remove ${song.title} from this playlist`}
                                >
                                  <Icons.Close /> Remove
                                </button>
                              )}
                            </>
                          );
                        }}
                        toolbar={
                          <ShareMenu>
                            <button
                              type="button"
                              className={styles.secondaryButton}
                              onClick={() => copySongList(playlist)}
                            >
                              {copiedId === playlist.id ? (
                                "✓ Copied"
                              ) : (
                                <>
                                  <Icons.Clipboard /> Copy song list
                                </>
                              )}
                            </button>
                            {copyFailedId === playlist.id && (
                              <span className={styles.error} role="alert">
                                Couldn&apos;t copy here; your browser blocked it.
                              </span>
                            )}
                            <DownloadCsv title={playlist.title} songs={playlist.songs} />
                            <DownloadM3u title={playlist.title} songs={playlist.songs} />
                            <ExportToMusicApp songs={playlist.songs} />
                          </ShareMenu>
                        }
                      />
                      <p className={styles.feedbackMessage} aria-live="polite" tabIndex={-1} data-focus="song-note">
                        {editNote}
                        {removedSong?.playlistId === playlist.id && (
                          <>
                            {" "}
                            <button
                              type="button"
                              className={styles.linkButton}
                              onClick={undoRemoveSong}
                              data-focus="song-undo"
                            >
                              Undo
                            </button>
                          </>
                        )}
                      </p>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
