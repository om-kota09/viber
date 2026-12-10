"use client";

import { csvFileName, playlistCsv, type CsvSong } from "@/lib/csv";
import DownloadButton from "./DownloadButton";

/** "Download CSV": saves the songs shown (title, artist, album) as a spreadsheet file. */
export default function DownloadCsv({ title, songs }: { title: string; songs: CsvSong[] }) {
  return (
    <DownloadButton
      kind="CSV"
      songs={songs}
      makeFile={(shown) => ({ name: csvFileName(title), text: playlistCsv(shown), type: "text/csv;charset=utf-8" })}
    />
  );
}
