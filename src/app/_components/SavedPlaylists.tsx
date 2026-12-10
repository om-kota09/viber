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
import { PLAYLIST_ORDERS, sortPlaylists, type PlaylistOrder } from "@/lib/librarySort";
import styles from "../ui.module.css";
import { track } from "./analytics";
import { copyText } from "./clipboard";
import DownloadCsv from "./DownloadCsv";
import ExportToMusicApp from "./ExportToMusicApp";
import ShareMenu from "./ShareMenu";
import PlaylistCover from "./PlaylistCover";
import { useHasHydrated, useSavedPlaylists, type SavedPlaylist } from "./library";
import SongList from "./SongList";
import SortPicker from "./SortPicker";
import { focusTarget, useFocusAfterRender } from "./useFocusAfterRender";

const savedDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

export default function SavedPlaylists() {
  const hydrated = useHasHydrated();
  const { playlists: newestFirst, remove, restore, rename } = useSavedPlaylists();
  const [order, setOrder] = useState<PlaylistOrder>("newest");
  const playlists = sortPlaylists(newestFirst, order);
  const [openId, setOpenId] = useState<string | null>(null);
  const [deleted, setDeleted] = useState<SavedPlaylist | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  // The playlist being renamed and the name typed so far.
  const [renaming, setRenaming] = useState<{ id: string; draft: string } | null>(null);
  // Said when the browser wouldn't keep a new name (a nearly full storage refuses a longer one).
  const [renameNotKept, setRenameNotKept] = useState("");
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
    setCopyFailed(!copied);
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
          <Link href="/genres">genre</Link>, then press 💾 Save playlist.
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
                          onClick={() => setOpenId(open ? null : playlist.id)}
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
                            ✏️ Rename
                          </button>
                          <button
                            type="button"
                            className={styles.action}
                            onClick={() => deletePlaylist(playlist)}
                            aria-label={`Delete ${playlist.title}`}
                          >
                            🗑 Delete
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                  {open && (
                    <SongList
                      songs={playlist.songs}
                      toolbar={
                        <ShareMenu>
                            <button
                              type="button"
                              className={styles.secondaryButton}
                              onClick={() => copySongList(playlist)}
                            >
                              {copiedId === playlist.id ? "✓ Copied" : "📋 Copy song list"}
                            </button>
                            {copyFailed && (
                              <span className={styles.error}>Couldn&apos;t copy here; your browser blocked it.</span>
                            )}
                            <DownloadCsv title={playlist.title} songs={playlist.songs} />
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
    </>
  );
}
