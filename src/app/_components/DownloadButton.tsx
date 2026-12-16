"use client";

import { useState } from "react";
import styles from "../ui.module.css";
import { downloadFile } from "./downloadFile";
import * as Icons from "./icons";

interface DownloadButtonProps<Song> {
  /** What the file is, e.g. "CSV": the button says "Download CSV", then "✓ CSV downloaded". */
  kind: string;
  /** The songs shown; a new list (Trash, Add more) resets the button. */
  songs: Song[];
  /** Makes the file when pressed. */
  makeFile: (songs: Song[]) => { name: string; text: string; type: string };
}

/** A button that saves the songs shown as a file, then says it did (or that it couldn't). */
export default function DownloadButton<Song>({ kind, songs, makeFile }: DownloadButtonProps<Song>) {
  const [lastDownload, setLastDownload] = useState<{ from: Song[]; ok: boolean } | null>(null);
  const done = lastDownload?.from === songs ? lastDownload : null;

  function download() {
    try {
      const file = makeFile(songs);
      downloadFile(file.name, file.text, file.type);
      setLastDownload({ from: songs, ok: true });
    } catch {
      setLastDownload({ from: songs, ok: false });
    }
  }

  return (
    <>
      <button type="button" className={styles.secondaryButton} onClick={download}>
        {done?.ok ? (
          `✓ ${kind} downloaded`
        ) : (
          <>
            <Icons.Download /> Download {kind}
          </>
        )}
      </button>
      {done && !done.ok && (
        <span className={styles.error} role="alert">
          Couldn&apos;t download here; try Copy song list instead.
        </span>
      )}
    </>
  );
}
