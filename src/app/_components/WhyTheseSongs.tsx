import { useState } from "react";
import { hasEvidenceGrid } from "@/lib/evidence";
import { whyTheseSongs } from "@/lib/whyTheseSongs";
import type { VibePlaylist } from "@/lib/recommend";
import styles from "../ui.module.css";
import EvidenceGrid from "./EvidenceGrid";

/**
 * A closed-by-default "Why these songs?" that says, step by step, how this playlist was made, and
 * for vibe and genre playlists shows which listener playlists each song turned up in.
 * `changedHere`: songs were swapped, added or reordered on this page since it was made.
 */
export default function WhyTheseSongs({ playlist, changedHere = false }: { playlist: VibePlaylist; changedHere?: boolean }) {
  // The list is only built while open, so it always describes the songs as they are now.
  const [open, setOpen] = useState(false);
  return (
    <details className={styles.whyPanel} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Why these songs?</summary>
      {open && (
        <>
          <ul>
            {whyTheseSongs(playlist, { changedHere }).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {hasEvidenceGrid(playlist) && <EvidenceGrid playlist={playlist} />}
        </>
      )}
    </details>
  );
}
