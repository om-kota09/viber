import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { fetchDeezer } from "@/lib/deezer";
import { feelingNote, songsLinkName } from "@/lib/shareTitles";
import PageHeader from "../_components/PageHeader";
import PerVisit from "../_components/PerVisit";
import SongsBuilder from "../_components/SongsBuilder";
import styles from "../ui.module.css";

/** Shared links get a title saying what they're made from: "Songs like Nightcall + 2 more". */
export async function generateMetadata({ searchParams }: PageProps<"/songs">): Promise<Metadata> {
  // Deezer's answers are cached by time, which Next only allows per visit, not while prerendering.
  await connection();
  const { seeds, vibe, feel } = await searchParams;
  const name = await songsLinkName(seeds, vibe, fetchDeezer);
  return { title: name ? `${name}${feelingNote(feel)} · VooBer` : "Songs · VooBer" };
}

export default function SongsPage() {
  return (
    <main className={styles.page}>
      <PageHeader title="Start from songs">
        Pick up to five songs you love and get more that their listeners also play.
      </PageHeader>
      {/* SongsBuilder reads the address bar (shared links), which only the browser knows. */}
      <Suspense fallback={<p className={styles.notice}>Loading…</p>}>
        <SongsBuilder />
      </Suspense>
      <PerVisit />
    </main>
  );
}
