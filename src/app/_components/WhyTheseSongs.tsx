import { useState } from "react";
import { whyTheseSongs } from "@/lib/whyTheseSongs";
import type { VibePlaylist } from "@/lib/recommend";
import styles from "../ui.module.css";

/** A closed-by-default "Why these songs?" that says, step by step, how this playlist was made. */
export default function WhyTheseSongs({ playlist }: { playlist: VibePlaylist }) {
  // The list is only built while open, so it always describes the songs as they are now.
  const [open, setOpen] = useState(false);
  return (
    <details className={styles.whyPanel} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Why these songs?</summary>
      {open && (
        <ul>
          {whyTheseSongs(playlist).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </details>
  );
}
