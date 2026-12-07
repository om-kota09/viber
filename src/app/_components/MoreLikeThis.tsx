import Link from "next/link";
import styles from "../ui.module.css";

/** Opens a playlist built from this one song (the Songs page with it picked). */
export default function MoreLikeThis({ songId }: { songId: number }) {
  return (
    <Link href={`/songs?seeds=${songId}`} className={styles.action} title="Make a playlist from this song">
      ✨ More like this
    </Link>
  );
}
