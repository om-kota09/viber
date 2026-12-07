import type { Metadata } from "next";
import Link from "next/link";
import { MOODS } from "@/lib/moods";
import PageHeader from "../_components/PageHeader";
import SurpriseMe from "../_components/SurpriseMe";
import styles from "../ui.module.css";

export const metadata: Metadata = { title: "Explore · VooBer" };

/** Deezer genre ids, which don't change; the Genres page has all of them. */
const GENRES = [
  { id: 132, name: "Pop" },
  { id: 116, name: "Rap/Hip Hop" },
  { id: 165, name: "R&B" },
  { id: 152, name: "Rock" },
  { id: 85, name: "Alternative" },
  { id: 113, name: "Dance" },
  { id: 129, name: "Jazz" },
  { id: 84, name: "Country" },
  { id: 197, name: "Latin Music" },
  { id: 169, name: "Soul & Funk" },
];

export default function ExplorePage() {
  return (
    <main className={styles.page}>
      <PageHeader title="Explore">Not sure what you want? Tap a mood or a genre to get a playlist.</PageHeader>
      <div className={styles.surprise}>
        <SurpriseMe />
      </div>
      {MOODS.map((group) => (
        <section key={group.heading} className={styles.exploreGroup} aria-labelledby={`mood-${group.heading}`}>
          <h2 className={styles.exploreHeading} id={`mood-${group.heading}`}>
            {group.heading}
          </h2>
          <div className={styles.examples}>
            {group.vibes.map((vibe) => (
              <Link key={vibe} href={`/vibe?v=${encodeURIComponent(vibe)}`} className={styles.chipLink}>
                {vibe}
              </Link>
            ))}
          </div>
        </section>
      ))}
      <section className={styles.exploreGroup} aria-labelledby="explore-genres">
        <h2 className={styles.exploreHeading} id="explore-genres">
          Genres
        </h2>
        <div className={styles.examples}>
          {GENRES.map((genre) => (
            <Link key={genre.id} href={`/genres?genre=${genre.id}`} className={styles.chipLink}>
              {genre.name}
            </Link>
          ))}
          <Link href="/genres" className={styles.chipLink}>
            All genres →
          </Link>
        </div>
      </section>
    </main>
  );
}
