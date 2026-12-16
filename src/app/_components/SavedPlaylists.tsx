"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  cleanPlaylistTitle,
  formatPlaylistLength,
  formatSongList,
  MAX_PLAYLIST_TITLE_LENGTH,
  songCount,
} from "@/lib/format";
import { moveSong, withoutSong, withSongAt } from "@/lib/editPlaylist";
import { makePlaylistCard } from "@/lib/playlistCard";
import { PLAYLIST_ORDERS, sortPlaylists, type PlaylistOrder } from "@/lib/librarySort";
import styles from "../ui.module.css";
import ActionToast, { useToast } from "./ActionToast";
import EmptyLibraryStart from "./EmptyLibraryStart";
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
  const [copiedId, setCopiedId] = useState<string | null>(null);
  // The playlist whose song list couldn't be copied, so the message shows under that one only.
  const [copyFailedId, setCopyFailedId] = useState<string | null>(null);
  // The playlist being renamed and the name typed so far.
  const [renaming, setRenaming] = useState<{ id: string; draft: string } | null>(null);
  // What the last change did (a delete, a move, a removed song, a name the browser wouldn't keep),
  // with Undo for a delete or a removed song, in a message at the bottom of the screen.
  const { toast, show, clear } = useToast();
  // Undo reads the playlists through this, so it puts a song back into the list as it is by then.
  const playlistsRef = useRef(playlists);
  useEffect(() => {
    playlistsRef.current = playlists;
  }, [playlists]);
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
    if (!kept) {
      show(
        `Renamed to “${title}” for this visit only. This browser isn't letting Viber keep it (its storage may be full or blocked), so the old name comes back when you close this tab.`,
      );
    }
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

  function keepSongs(playlist: SavedPlaylist, songs: SongInfo[], note: string, undo: (() => void) | null = null) {
    const kept = setSongs(playlist.id, songs);
    show(
      kept
        ? note
        : `${note} For this visit only: this browser isn't letting Viber keep changes (its storage may be full or blocked).`,
      undo,
    );
  }

  function moveUpOrDown(playlist: SavedPlaylist, song: SongInfo, direction: -1 | 1) {
    const index = playlist.songs.findIndex((each) => each.id === song.id);
    const moved = moveSong(playlist.songs, index, direction);
    if (moved === playlist.songs) return;
    keepSongs(playlist, moved, `Moved “${song.title}” to number ${index + direction + 1}.`);
    // Keep focus on the button that was pressed, or its partner once the song reaches an end.
    const atEnd = index + direction === 0 || index + direction === playlist.songs.length - 1;
    const pressed = direction === -1 ? "up" : "down";
    const other = direction === -1 ? "down" : "up";
    focusAfterRender(() => focusTarget(`${atEnd ? other : pressed}-${song.id}`));
  }

  function removeSong(playlist: SavedPlaylist, song: SongInfo) {
    const index = playlist.songs.findIndex((each) => each.id === song.id);
    const remaining = withoutSong(playlist.songs, song.id);
    keepSongs(playlist, remaining, `Removed “${song.title}”.`, () => putBackSong(playlist.id, song, index));
    // Like Unlike on Liked songs: focus stays in the list, on the next song (or the new last one).
    // With one song left it has no Remove (and Up and Down are off), so focus goes to Undo.
    const next = remaining[Math.min(index, remaining.length - 1)];
    focusAfterRender(() => focusTarget(`remove-${next.id}`) ?? focusTarget("saved-undo"));
  }

  /** Undo for Remove: puts the song back where it was, in the playlist as it is now. */
  function putBackSong(playlistId: string, song: SongInfo, index: number) {
    const playlist = playlistsRef.current.find((each) => each.id === playlistId);
    if (!playlist) return;
    keepSongs(playlist, withSongAt(playlist.songs, song, index), `Put back “${song.title}”.`);
    focusAfterRender(() => focusTarget(`remove-${song.id}`));
  }

  function deletePlaylist(playlist: SavedPlaylist) {
    remove(playlist.id);
    show(`Deleted “${playlist.title}”.`, () => undoDelete(playlist));
    if (openId === playlist.id) setOpenId(null);
    focusAfterRender(() => focusTarget("saved-undo"));
  }

  function undoDelete(playlist: SavedPlaylist) {
    restore(playlist);
    clear();
    focusAfterRender(() => focusTarget(`open-${playlist.id}`));
  }

  // Saved playlists live in this browser, so the server can't know them; wait for the browser.
  if (!hydrated) return <p className={styles.notice}>Loading your saved playlists…</p>;

  return (
    <>
      {playlists.length === 0 ? (
        <>
          <p className={styles.notice}>No saved playlists yet. Press Save on any playlist to keep it here.</p>
          <EmptyLibraryStart />
        </>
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
                        <ShareMenu
                          // No link makes a saved playlist, so Send to… sends its songs as text.
                          send={() => ({
                            title: playlist.title,
                            text: formatSongList(playlist.title, playlist.songs),
                            onFallback: () => copySongList(playlist),
                          })}
                          card={() => makePlaylistCard({ title: playlist.title, songs: playlist.songs })}
                        >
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
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <ActionToast toast={toast} onDismiss={clear} name="saved" />
    </>
  );
}
