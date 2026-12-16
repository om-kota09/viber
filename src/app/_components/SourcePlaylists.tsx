import Link from "next/link";
import { shortPlaylistName } from "@/lib/format";
import type { SourcePlaylist } from "@/lib/recommend";
import styles from "../ui.module.css";

/**
 * "Found in “night drive” · 84 songs, “drive” · 40 songs, +3 more": the listener playlists behind a
 * song, each linked on Deezer to check. `listenerHits` is how many it is in altogether, when known.
 */
export default function SourcePlaylists({
  playlists,
  listenerHits,
}: {
  playlists?: SourcePlaylist[];
  listenerHits?: number;
}) {
  if (!playlists?.length) return null;
  const more = (listenerHits ?? 0) - playlists.length;
  return (
    <div className={styles.panelGroup}>
      <h3 className={styles.panelHeading}>Found in</h3>
      <ul className={styles.sources}>
        {playlists.map((playlist) => (
          <li key={playlist.id}>
            <a href={`https://www.deezer.com/playlist/${playlist.id}`} target="_blank" rel="noreferrer" title={playlist.title}>
              “{shortPlaylistName(playlist.title)}”<span className={styles.srOnly}> (opens on Deezer)</span>
            </a>{" "}
            · {playlist.trackCount} songs
          </li>
        ))}
        {more > 0 && <li>+{more} more</li>}
      </ul>
      <Link href="/how-it-works#fit-score" className={styles.sourcesHelp}>
        How fit works
      </Link>
    </div>
  );
}
