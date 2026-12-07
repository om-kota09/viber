import type { Metadata } from "next";
import Link from "next/link";
import styles from "./ui.module.css";

export const metadata: Metadata = { title: "Page not found · VooBer" };

/** Shown for any address VooBer doesn't have, such as a mistyped link. */
export default function NotFound() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.headline}>This page isn&apos;t here.</h1>
        <p className={styles.lede}>
          The link may be mistyped or old. Here are some ways to get to your music:
        </p>
      </header>
      <div className={styles.examples}>
        <Link href="/" className={styles.chipLink}>
          Home
        </Link>
        <Link href="/explore" className={styles.chipLink}>
          Explore moods and genres
        </Link>
        <Link href="/vibe" className={styles.chipLink}>
          Make a playlist from a mood
        </Link>
      </div>
    </main>
  );
}
