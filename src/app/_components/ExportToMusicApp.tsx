"use client";

import { useState } from "react";
import { songCount } from "@/lib/format";
import { EXPORT_PAGES, importList } from "@/lib/musicApps";
import styles from "../ui.module.css";
import * as Icons from "./icons";
import { track } from "./analytics";
import { copyText } from "./clipboard";

/**
 * "Export to a music app": copies the songs in the form TuneMyMusic reads, then links to its free
 * page for each app, where people paste them and sign in to their own music app (not Viber).
 * The links open from a tap of their own, so browsers don't block the new tab.
 */
export default function ExportToMusicApp({ songs }: { songs: { title: string; artist: string }[] }) {
  // What was last copied, and whether copying worked; null until the button is pressed.
  const [lastExport, setLastExport] = useState<{
    from: typeof songs;
    text: string;
    count: number;
    copied: boolean;
    /** Counts presses, so pressing again redraws the message and screen readers read it again. */
    press: number;
  } | null>(null);
  // Once the songs change (Trash, Add more, a refined playlist), the copied list is out of date.
  const exported = lastExport?.from === songs ? lastExport : null;

  async function exportSongs() {
    const text = importList(songs);
    const copied = await copyText(text);
    if (copied) track("export");
    setLastExport({ from: songs, text, count: songs.length, copied, press: (lastExport?.press ?? 0) + 1 });
  }

  return (
    <>
      <button type="button" className={styles.secondaryButton} onClick={exportSongs}>
        <Icons.MusicNote /> Export to a music app
      </button>
      {/* Always there, so screen readers are listening before the message arrives. */}
      <div aria-live="polite">
        {exported && (
          <div className={styles.exportHelp} key={exported.press}>
            <p className={styles.notice}>
              {exported.copied
                ? `Copied ${songCount(exported.count)}. Paste them on TuneMyMusic, a free site that makes the playlist in your music app (you sign in to your app there, not on Viber):`
                : "Couldn't copy automatically. Copy these songs, then paste them on TuneMyMusic, a free site that makes the playlist in your music app (you sign in to your app there, not on Viber):"}
            </p>
            {!exported.copied && (
              <textarea
                className={styles.input}
                readOnly
                value={exported.text}
                rows={Math.min(exported.count, 6)}
                aria-label="Songs to copy"
                onFocus={(event) => event.currentTarget.select()}
              />
            )}
            <span className={styles.openInLinks}>
              {EXPORT_PAGES.map((page) => (
                <a
                  key={page.app}
                  href={page.url}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.action}
                  aria-label={`Paste them on TuneMyMusic for ${page.app} (opens a new tab)`}
                >
                  {page.app} ↗
                </a>
              ))}
            </span>
          </div>
        )}
      </div>
    </>
  );
}
