"use client"; // Error screens must run in the browser so "Try again" can work.

import Link from "next/link";
import { useEffect } from "react";
import styles from "./ui.module.css";

/** Shown instead of a page that crashed, with a way to try again. */
export default function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    // Shows up in the browser console for whoever is debugging; visitors see the message below.
    console.error("VooBer page error:", error);
  }, [error]);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.headline}>Something went wrong.</h1>
        <p className={styles.lede}>
          This page hit a problem. Your liked songs and saved playlists are safe. Try again, or head
          back home.
        </p>
      </header>
      <div className={styles.examples}>
        <button type="button" className={styles.button} onClick={() => retry()}>
          Try again
        </button>
        <Link href="/" className={styles.chipLink}>
          Home
        </Link>
      </div>
    </main>
  );
}
