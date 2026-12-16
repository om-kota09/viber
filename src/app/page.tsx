import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import { EXAMPLE_VIBES } from "@/lib/moods";
import { MAX_VIBE_LENGTH } from "@/lib/recommend";
import * as Icons from "./_components/icons";
import RecentPlaylists from "./_components/RecentPlaylists";
import RightNowVibe from "./_components/RightNowVibe";
import SurpriseMe from "./_components/SurpriseMe";
import styles from "./ui.module.css";

/** The other ways to start a playlist, under the vibe box. */
const OTHER_STARTS: { href: string; title: string; icon: ReactNode }[] = [
  { href: "/songs", title: "Songs you love", icon: <Icons.Heart /> },
  { href: "/artists", title: "Artists", icon: <Icons.Mic /> },
  { href: "/genres", title: "A genre", icon: <Icons.MusicNote /> },
  { href: "/explore", title: "Explore all vibes", icon: <Icons.Compass /> },
];

export default function HomePage() {
  return (
    <main className={styles.page}>
      <header className={styles.homeHeader}>
        <h1 className={styles.headline}>Find the vibe, not just the genre.</h1>
        <p className={styles.lede}>
          Type how you want to feel. Get real songs listeners filed under it, each with a fit score.
        </p>
      </header>
      {/* data-tour: the tutorial lights up this whole block, the ways to start a playlist. */}
      <div data-tour="start">
        {/* A plain GET form, so it opens /vibe?v=… even before the page's scripts have loaded. */}
        <Form action="/vibe" className={styles.vibeBox}>
          <label htmlFor="home-vibe" className={styles.label}>
            What&apos;s the vibe?
          </label>
          <div className={styles.vibeBoxRow}>
            <input
              id="home-vibe"
              name="v"
              required
              // Spaces alone aren't a vibe; the browser asks for words instead.
              pattern=".*\S.*"
              title="Type a few words, like late night drive"
              maxLength={MAX_VIBE_LENGTH}
              className={`${styles.input} ${styles.vibeBoxInput}`}
              placeholder="late night drive, rainy sunday…"
              autoComplete="off"
            />
            <button type="submit" className={`${styles.button} ${styles.heroButton} ${styles.vibeBoxButton}`}>
              Make playlist
            </button>
          </div>
        </Form>
        <div className={styles.examples}>
          <span className={styles.examplesLabel}>Try:</span>
          {EXAMPLE_VIBES.map((example) => (
            <Link key={example} href={`/vibe?v=${encodeURIComponent(example)}`} className={styles.chipLink}>
              {example}
            </Link>
          ))}
        </div>
        <div className={styles.surprise}>
          <SurpriseMe secondary />
          <RightNowVibe />
        </div>
        <RecentPlaylists />
        <section aria-labelledby="other-starts">
          <h2 className={styles.exploreHeading} id="other-starts">
            Or start from
          </h2>
          <ul className={styles.startLinks}>
            {OTHER_STARTS.map((start) => (
              <li key={start.href}>
                <Link href={start.href} className={styles.startLink}>
                  {start.icon}
                  {start.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <p className={`${styles.lede} ${styles.newHere}`}>
        New here? <Link href="/how-it-works">See how Viber picks songs and what the fit score means.</Link>
      </p>
    </main>
  );
}
