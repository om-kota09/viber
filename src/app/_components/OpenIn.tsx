"use client";

import { musicAppLinks } from "@/lib/musicApps";
import styles from "../ui.module.css";
import { track } from "./analytics";
import * as Icons from "./icons";

/** "Open in…": a song's search page in Spotify, Apple Music or YouTube Music. */
export default function OpenIn({ title, artist }: { title: string; artist: string }) {
  return (
    <details className={styles.openIn}>
      <summary className={styles.action}>
        <Icons.Headphones /> Open in…<span className={styles.srOnly}> {title}</span>
      </summary>
      <span className={styles.openInLinks}>
        {musicAppLinks(title, artist).map((link) => (
          <a
            key={link.app}
            href={link.url}
            target="_blank"
            rel="noreferrer"
            onClick={() => track("export")}
            className={styles.action}
            aria-label={`Find ${title} by ${artist} on ${link.app} (opens a new tab)`}
          >
            {link.app}
          </a>
        ))}
      </span>
    </details>
  );
}
