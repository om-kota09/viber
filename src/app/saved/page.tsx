import type { Metadata } from "next";
import PageHeader from "../_components/PageHeader";
import SavedPlaylists from "../_components/SavedPlaylists";
import styles from "../ui.module.css";

export const metadata: Metadata = { title: "Saved · VooBer" };

export default function SavedPage() {
  return (
    <main className={styles.page}>
      <PageHeader title="Saved playlists">
        Playlists you saved, newest first. They&apos;re kept in this browser.
      </PageHeader>
      <SavedPlaylists />
    </main>
  );
}
