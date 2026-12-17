"use client";

import Link from "next/link";
import styles from "../ui.module.css";
import { useAccount } from "./accountSync";
import { OPEN_SYNC_EVENT, SYNC_PANEL_HREF } from "./SyncPanel";

/** The nav's "Sign in to sync" (or "Synced" once signed in), beside Liked and Saved. Nothing when sync is off. */
export default function SyncNavItem() {
  const account = useAccount();
  if (account.status !== "signedOut" && account.status !== "signedIn") return null;
  const signedIn = account.status === "signedIn";
  return (
    <li>
      <Link
        href={SYNC_PANEL_HREF}
        className={styles.navLink}
        onClick={() => window.dispatchEvent(new Event(OPEN_SYNC_EVENT))}
        title={signedIn ? `Signed in as ${account.email}` : "Keep your likes and saved playlists on every device"}
      >
        {/* One run of text, so the space before the phone-hidden words isn't dropped. */}
        <span>
          {signedIn ? "Synced" : "Sign in"}
          {!signedIn && <span className={styles.wideOnly}> to sync</span>}
        </span>
      </Link>
    </li>
  );
}
