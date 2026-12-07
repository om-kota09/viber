import Link from "next/link";
import RecentPlaylists from "./_components/RecentPlaylists";
import RightNowVibe from "./_components/RightNowVibe";
import SurpriseMe from "./_components/SurpriseMe";
import styles from "./ui.module.css";

/** Each way to start a playlist, shown as a card on the home page. */
const STARTING_POINTS = [
  {
    href: "/explore",
    title: "Explore",
    blurb: "Not sure what you want? Tap a ready-made mood or genre, no typing.",
  },
  {
    href: "/vibe",
    title: "Describe a vibe",
    blurb: "“late night drive”, “rainy sunday morning”: songs listeners file under that feeling.",
  },
  {
    href: "/songs",
    title: "Start from songs",
    blurb: "Pick songs you love and get more that their listeners also play.",
  },
  {
    href: "/artists",
    title: "Start from artists",
    blurb: "Pick artists you love and get them plus the artists their listeners play.",
  },
  {
    href: "/genres",
    title: "Start from a genre",
    blurb: "R&B, jazz, rock…: what's big in it now and what listeners file under it.",
  },
];

export default function HomePage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.headline}>Find the vibe, not just the genre.</h1>
        <p className={styles.lede}>
          VooBer makes playlists of real songs from how you want to feel or what you already love.
          Pick a way to start, or let VooBer pick a mood for you.
        </p>
      </header>
      <div className={styles.surprise}>
        <SurpriseMe />
        <RightNowVibe />
      </div>
      <RecentPlaylists />
      <ul className={styles.cards}>
        {STARTING_POINTS.map((start) => (
          <li key={start.href}>
            <Link href={start.href} className={styles.card}>
              <span className={styles.cardTitle}>{start.title} →</span>
              <span className={styles.cardBlurb}>{start.blurb}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className={styles.lede}>
        New here? <Link href="/how-it-works">See how VooBer picks songs and what the fit score means.</Link>
      </p>
    </main>
  );
}
