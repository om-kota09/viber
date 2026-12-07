import Link from "next/link";
import styles from "../ui.module.css";
import ReplayTutorialButton from "./ReplayTutorialButton";

export default function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <Link href="/how-it-works">How VooBer works</Link>
      <ReplayTutorialButton />
      <span>Music data and previews from Deezer.</span>
    </footer>
  );
}
