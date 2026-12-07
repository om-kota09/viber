import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { fetchDeezer } from "@/lib/deezer";
import { artistsLinkName, feelingNote } from "@/lib/shareTitles";
import ArtistsBuilder from "../_components/ArtistsBuilder";
import PageHeader from "../_components/PageHeader";
import PerVisit from "../_components/PerVisit";
import styles from "../ui.module.css";

/** Shared links get a title saying what they're made from: "Artists like Frank Ocean + 1 more". */
export async function generateMetadata({ searchParams }: PageProps<"/artists">): Promise<Metadata> {
  // Deezer's answers are cached by time, which Next only allows per visit, not while prerendering.
  await connection();
  const { artists, vibe, feel } = await searchParams;
  const name = await artistsLinkName(artists, vibe, fetchDeezer);
  return { title: name ? `${name}${feelingNote(feel)} · VooBer` : "Artists · VooBer" };
}

export default function ArtistsPage() {
  return (
    <main className={styles.page}>
      <PageHeader title="Start from artists">
        Pick up to five artists and get songs from them and the artists their listeners also play.
      </PageHeader>
      {/* ArtistsBuilder reads the address bar (shared links), which only the browser knows. */}
      <Suspense fallback={<p className={styles.notice}>Loading…</p>}>
        <ArtistsBuilder />
      </Suspense>
      <PerVisit />
    </main>
  );
}
