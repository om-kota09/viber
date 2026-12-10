"use client";

import { useState } from "react";
import { csvFileName, playlistCsv, type CsvSong } from "@/lib/csv";
import styles from "../ui.module.css";

/** "Download CSV": saves the songs shown (title, artist, album) as a spreadsheet file. */
export default function DownloadCsv({ title, songs }: { title: string; songs: CsvSong[] }) {
  // The songs last downloaded and whether it worked; a new list (Trash, Add more) resets the label.
  const [lastDownload, setLastDownload] = useState<{ from: CsvSong[]; ok: boolean } | null>(null);
  const done = lastDownload?.from === songs ? lastDownload : null;

  function download() {
    try {
      const url = URL.createObjectURL(new Blob([playlistCsv(songs)], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = csvFileName(title);
      document.body.append(link);
      link.click();
      link.remove();
      // Revoked a moment later, since some browsers start the download after click() returns.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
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
