"use client";

import { m3uFileName, playlistM3u, type M3uSong } from "@/lib/m3u";
import DownloadButton from "./DownloadButton";

/** "Download M3U": saves the songs shown as a playlist file music players and transfer sites read. */
export default function DownloadM3u({ title, songs }: { title: string; songs: M3uSong[] }) {
  return (
    <DownloadButton
      kind="M3U"
      songs={songs}
      makeFile={(shown) => ({
        name: m3uFileName(title),
        text: playlistM3u(title, shown),
        type: "audio/x-mpegurl;charset=utf-8",
      })}
    />
  );
}
