"use client";

import { musicAppLinks } from "@/lib/musicApps";
import styles from "../ui.module.css";
import { track } from "./analytics";
import * as Icons from "./icons";

/** "Open in": a song's search page in Spotify, Apple Music or YouTube Music, in a song's More panel. */
export default function OpenIn({ title, artist }: { title: string; artist: string }) {
  return (
    <div className={styles.panelGroup}>
      <h3 className={styles.panelHeading}>
        <Icons.Headphones /> Open in
      </h3>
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
    </div>
  );
}
