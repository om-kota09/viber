import type { Metadata } from "next";
import KeptWhere from "../_components/KeptWhere";
import LibraryBackup from "../_components/LibraryBackup";
import PageHeader from "../_components/PageHeader";
import SavedPlaylists from "../_components/SavedPlaylists";
import SyncPanel from "../_components/SyncPanel";
import styles from "../ui.module.css";

export const metadata: Metadata = { title: "Saved · Viber" };

export default function SavedPage() {
  return (
    <main className={styles.page}>
      <PageHeader title="Saved playlists">
        Playlists you saved, newest first. <KeptWhere />
      </PageHeader>
      <SavedPlaylists />
      <SyncPanel />
      <LibraryBackup />
    </main>
  );
}
