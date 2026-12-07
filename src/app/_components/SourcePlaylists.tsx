import { Fragment } from "react";
import { shortPlaylistName } from "@/lib/format";
import type { SourcePlaylist } from "@/lib/recommend";
import styles from "../ui.module.css";

/** "In “night drive 🌙”, “drive”": the listener playlists behind a song, each linked on Deezer to check. */
export default function SourcePlaylists({ playlists }: { playlists?: SourcePlaylist[] }) {
  if (!playlists?.length) return null;
  return (
    <span className={styles.sources}>
      In{" "}
      {playlists.map((playlist, index) => (
        <Fragment key={playlist.id}>
          {index > 0 && ", "}
          <a
            href={`https://www.deezer.com/playlist/${playlist.id}`}
            target="_blank"
            rel="noreferrer"
            title={`${playlist.title} (opens on Deezer)`}
          >
            “{shortPlaylistName(playlist.title)}”
          </a>
        </Fragment>
      ))}
    </span>
  );
}
