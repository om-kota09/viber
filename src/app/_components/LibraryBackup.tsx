"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { songCount } from "@/lib/format";
import {
  backupFileName,
  countLibrary,
  makeBackup,
  MAX_BACKUP_BYTES,
  readBackup,
  type LibraryCounts,
} from "@/lib/libraryBackup";
import styles from "../ui.module.css";
import * as Icons from "./icons";
import { downloadFile } from "./downloadFile";
import { readLibrary, restoreLibrary, useHasHydrated, useLibraryIsEmpty } from "./library";

function playlists(count: number, kind: string): string {
  return count === 1 ? `1 ${kind} playlist` : `${count} ${kind} playlists`;
}

/** What a library holds, in words: "12 liked songs", "3 saved playlists"… (none left out). */
function countsInWords(counts: LibraryCounts): string[] {
  return [
    counts.liked > 0 ? songCount(counts.liked).replace("song", "liked song") : "",
    counts.saved > 0 ? playlists(counts.saved, "saved") : "",
    counts.disliked > 0 ? songCount(counts.disliked).replace("song", "disliked song") : "",
  ].filter(Boolean);
}

/** "a, b and c". */
function listInWords(parts: string[]): string {
  return parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

/** The file's text. FileReader, not file.text(), so it works in every browser Viber supports. */
function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

/**
 * "Back up or move your library": everything Viber keeps lives in this browser only, so this
 * saves it as a file, and reads such a file back in here or in another browser or phone. With
 * nothing here yet there's nothing to download, so it only offers to restore a file.
 */
export default function LibraryBackup() {
  const hydrated = useHasHydrated();
  const empty = useLibraryIsEmpty();
  const [message, setMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  function downloadBackup() {
    const library = readLibrary();
    const counts = countLibrary(library);
    const now = new Date();
    try {
      downloadFile(backupFileName(now), makeBackup(library, now), "application/json");
      setMessage(`Downloaded ${backupFileName(now)} with ${listInWords(countsInWords(counts))}. Keep it somewhere safe.`);
    } catch {
      setMessage("Couldn't download here. Try another browser.");
    }
  }

  async function restoreBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // So picking the same file again still restores.
    if (!file) return;
    const notBackup = `“${file.name}” isn't a Viber backup, so nothing changed. Pick the viber-library file you downloaded.`;
    if (file.size > MAX_BACKUP_BYTES) {
      setMessage(notBackup);
      return;
    }
    let backup;
    try {
      backup = readBackup(await readFile(file));
    } catch {
      setMessage(`Couldn't read “${file.name}”. Try picking it again.`);
      return;
    }
    if (!backup) {
      setMessage(notBackup);
      return;
    }
    const { added, kept } = restoreLibrary(backup);
    const summary = listInWords([
      ...countsInWords(added),
      ...(added.updated > 0 ? [`a newer copy of ${playlists(added.updated, "saved")}`] : []),
    ]);
    setMessage(
      (summary ? `Added ${summary}.` : "Everything in that backup was already here.") +
        (kept ? "" : " This browser isn't letting Viber keep it (its storage may be full or blocked), so it'll be gone when you close this tab."),
    );
  }

  // Whether the library is empty is only known in the browser. Until then an invisible stand-in
  // of the same size holds its place, so the words and icon don't switch in front of the listener.
  if (!hydrated) {
    return (
      <div className={`${styles.tune} ${styles.placeholderHidden}`} aria-hidden="true">
        <div className={styles.tuneSummary}>
          <Icons.Save /> Back up or move your library
        </div>
      </div>
    );
  }

  return (
    <details className={styles.tune}>
      <summary className={styles.tuneSummary}>
        {empty ? (
          <>
            <Icons.Upload /> Have a backup file? Restore it
          </>
        ) : (
          <>
            <Icons.Save /> Back up or move your library
          </>
        )}
      </summary>
      <div className={styles.tuneBody}>
        <p className={styles.tuneNote}>
          {empty
            ? "Moving from another browser or phone? Restore the Viber backup file you downloaded there to bring its likes, dislikes and saved playlists here."
            : "Your likes, dislikes and saved playlists live only in this browser. Download a backup to keep them safe, then restore it here or in another browser or phone. Restoring adds to what's here and never deletes anything."}
        </p>
        <div className={styles.playlistActions}>
          {!empty && (
            <button type="button" className={styles.secondaryButton} onClick={downloadBackup}>
              <Icons.Download /> Download backup
            </button>
          )}
          <button type="button" className={styles.secondaryButton} onClick={() => fileInput.current?.click()}>
            <Icons.Upload /> Restore from a backup
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            aria-label="Backup file to restore"
            onChange={restoreBackup}
          />
        </div>
        <p className={styles.feedbackMessage} aria-live="polite">
          {message}
        </p>
      </div>
    </details>
  );
}
