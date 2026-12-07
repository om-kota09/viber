"use client";

import { useState } from "react";
import styles from "../ui.module.css";
import { useDislikedSongs, useHasHydrated, useVotes, type DislikedSong } from "./library";
import { focusTarget, useFocusAfterRender } from "./useFocusAfterRender";

/**
 * The songs this browser disliked or trashed, which are left out of new
 * playlists, folded away under Liked songs, with Undo on each in case one
 * was a mistake.
 */
export default function DislikedSongs() {
  const hydrated = useHasHydrated();
  const { songs, unlisted, forgetUnlisted } = useDislikedSongs();
  const { setVote } = useVotes();
  const [message, setMessage] = useState("");
  // Once used, the section stays (open) after its last song goes, to show the confirmation.
  const [used, setUsed] = useState(false);
  const focusAfterRender = useFocusAfterRender();

  // Dislikes live in this browser, so there's nothing to show until it's read them.
  if (!hydrated || (songs.length === 0 && unlisted === 0 && !used)) return null;

  async function undo(song: DislikedSong) {
    setUsed(true);
    // The song's row goes, Undo and all: focus the next song's Undo (or the last one), or the
    // section's heading once none are left.
    const index = songs.findIndex((listed) => listed.id === song.id);
    focusAfterRender(() => {
      const undos = [...document.querySelectorAll<HTMLElement>("[data-undo-dislike]")];
      return undos[Math.min(index, undos.length - 1)] ?? focusTarget("disliked-summary");
    });
    const problem = await setVote(song, null);
    setMessage(problem ?? `“${song.title}” can show up in your playlists again.`);
  }

  function forget() {
    setUsed(true);
    focusAfterRender(() => focusTarget("disliked-summary"));
    const count = unlisted;
    forgetUnlisted();
    setMessage(
      count === 1
        ? "Forgot 1 older dislike; it can show up again."
        : `Forgot ${count} older dislikes; they can show up again.`,
    );
  }

  const total = songs.length + unlisted;
  return (
    <details className={styles.tune}>
      <summary className={styles.tuneSummary} data-focus="disliked-summary">
        Songs you disliked{total > 0 && ` (${total})`}
      </summary>
      <div className={styles.tuneBody}>
        <p className={styles.tuneNote}>
          {total > 0
            ? "These are left out of your new playlists. Undo one if it was a mistake."
            : "No disliked songs now. Every song can show up in your playlists."}
        </p>
        {songs.length > 0 && (
          <ul className={styles.dislikedList}>
            {songs.map((song) => (
              <li key={song.id}>
                <span>
                  <strong>{song.title}</strong> · {song.artist}
                </span>
                <button type="button" className={styles.action} onClick={() => undo(song)} data-undo-dislike>
                  ↩ Undo dislike
                </button>
              </li>
            ))}
          </ul>
        )}
        {unlisted > 0 && (
          <p className={styles.tuneNote}>
            {unlisted === 1 ? "1 older dislike" : `${unlisted} older dislikes`} from before VooBer
            kept song names can&apos;t be listed.{" "}
            <button type="button" className={styles.linkButton} onClick={forget}>
              Forget {unlisted === 1 ? "it" : "them"}
            </button>
          </p>
        )}
        <p className={styles.feedbackMessage} aria-live="polite">
          {message}
        </p>
      </div>
    </details>
  );
}
