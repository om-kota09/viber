import type { Metadata } from "next";
import { Suspense } from "react";
import { sharedVibe } from "@/lib/format";
import { feelingNote } from "@/lib/shareTitles";
import PageHeader from "../_components/PageHeader";
import PerVisit from "../_components/PerVisit";
import VibeBuilder from "../_components/VibeBuilder";
import styles from "../ui.module.css";

/** A shared link (/vibe?v=late night drive) is titled after its vibe, in tabs and chat previews. */
export async function generateMetadata({ searchParams }: PageProps<"/vibe">): Promise<Metadata> {
  const { v, feel } = await searchParams;
  const vibe = sharedVibe(v);
  if (!vibe) return { title: "Vibe · VooBer" };
  return {
    title: `“${vibe}” playlist${feelingNote(feel)} · VooBer`,
    description: `Real songs listeners file under “${vibe}”, each with a fit score. Made with VooBer.`,
  };
}

export default function VibePage() {
  return (
    <main className={styles.page}>
      <PageHeader title="Describe a vibe">
        Say how you want to feel and get real songs that listeners have filed under that same
        feeling.
      </PageHeader>
      {/* VibeBuilder reads the address bar (?v=...), which only the browser knows. */}
      <Suspense fallback={<p className={styles.notice}>Loading…</p>}>
        <VibeBuilder />
      </Suspense>
      <PerVisit />
    </main>
  );
}
