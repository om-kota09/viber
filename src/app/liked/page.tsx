import type { Metadata } from "next";
import DislikedSongs from "../_components/DislikedSongs";
import LikedSongs from "../_components/LikedSongs";
import PageHeader from "../_components/PageHeader";
import styles from "../ui.module.css";

export const metadata: Metadata = { title: "Liked songs · VooBer" };

export default function LikedPage() {
  return (
    <main className={styles.page}>
      <PageHeader title="Liked songs">Every song you&apos;ve pressed 👍 Like on, newest first.</PageHeader>
      <LikedSongs />
      <DislikedSongs />
    </main>
  );
}
