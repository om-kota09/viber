import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { fetchDeezer } from "@/lib/deezer";
import { feelingNote, genreLinkName } from "@/lib/shareTitles";
import GenresBuilder from "../_components/GenresBuilder";
import PageHeader from "../_components/PageHeader";
import PerVisit from "../_components/PerVisit";
import styles from "../ui.module.css";

/** Shared links get a title saying what they're made from: "Rock playlist". */
export async function generateMetadata({ searchParams }: PageProps<"/genres">): Promise<Metadata> {
  // Deezer's answers are cached by time, which Next only allows per visit, not while prerendering.
  await connection();
  const { genre, feel } = await searchParams;
  const name = await genreLinkName(genre, fetchDeezer);
  return { title: name ? `${name}${feelingNote(feel)} · VooBer` : "Genres · VooBer" };
}

export default function GenresPage() {
  return (
    <main className={styles.page}>
      <PageHeader title="Start from a genre">
        Pick a genre and get songs that are big in it right now and that listeners file under it.
      </PageHeader>
      {/* GenresBuilder reads the address bar (?genre=...), which only the browser knows. */}
      <Suspense fallback={<p className={styles.notice}>Loading…</p>}>
        <GenresBuilder />
      </Suspense>
      <PerVisit />
    </main>
  );
}
