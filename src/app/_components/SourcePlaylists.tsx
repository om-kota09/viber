import { shortPlaylistName } from "@/lib/format";
import type { SourcePlaylist } from "@/lib/recommend";
import styles from "../ui.module.css";

/** "Found in “night drive 🌙”, “drive”": the listener playlists behind a song, each linked on Deezer to check. */
export default function SourcePlaylists({ playlists }: { playlists?: SourcePlaylist[] }) {
  if (!playlists?.length) return null;
  return (
    <div className={styles.panelGroup}>
      <h3 className={styles.panelHeading}>Found in</h3>
      <ul className={styles.sources}>
        {playlists.map((playlist) => (
          <li key={playlist.id}>
            <a
              href={`https://www.deezer.com/playlist/${playlist.id}`}
              target="_blank"
              rel="noreferrer"
              title={`${playlist.title} (opens on Deezer)`}
            >
              “{shortPlaylistName(playlist.title)}”
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
