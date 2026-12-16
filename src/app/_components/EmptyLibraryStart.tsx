import Link from "next/link";
import styles from "../ui.module.css";
import SurpriseMe from "./SurpriseMe";

/** Under an empty Liked or Saved page: two quick ways to make a first playlist. */
export default function EmptyLibraryStart() {
  return (
    <div className={styles.playlistActions}>
      <SurpriseMe />
      <Link href="/vibe" className={styles.secondaryButton}>
        Describe a vibe
      </Link>
    </div>
  );
}
