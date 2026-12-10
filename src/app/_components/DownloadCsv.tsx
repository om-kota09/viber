"use client";

import { useState } from "react";
import { csvFileName, playlistCsv, type CsvSong } from "@/lib/csv";
import styles from "../ui.module.css";
import { downloadFile } from "./downloadFile";

/** "Download CSV": saves the songs shown (title, artist, album) as a spreadsheet file. */
export default function DownloadCsv({ title, songs }: { title: string; songs: CsvSong[] }) {
  // The songs last downloaded and whether it worked; a new list (Trash, Add more) resets the label.
  const [lastDownload, setLastDownload] = useState<{ from: CsvSong[]; ok: boolean } | null>(null);
  const done = lastDownload?.from === songs ? lastDownload : null;

  function download() {
    try {
      downloadFile(csvFileName(title), playlistCsv(songs), "text/csv;charset=utf-8");
      setLastDownload({ from: songs, ok: true });
    } catch {
      setLastDownload({ from: songs, ok: false });
    }
  }

  return (
    <>
      <button type="button" className={styles.secondaryButton} onClick={download}>
        {done?.ok ? "✓ Downloaded" : "⬇ Download CSV"}
      </button>
      {done && !done.ok && (
        <span className={styles.error} role="alert">
          Couldn&apos;t download here; try 📋 Copy song list instead.
        </span>
      )}
    </>
  );
}
