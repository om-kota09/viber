import Link from "next/link";
import styles from "../ui.module.css";
import * as Icons from "./icons";

/**
 * Opens a playlist built from this one song (the Songs page with it picked). The song's title is
 * read after the visible words, so each row's link says which song it starts from.
 */
export default function MoreLikeThis({ songId, title }: { songId: number; title: string }) {
  return (
    <Link href={`/songs?seeds=${songId}`} className={styles.action} title="Make a playlist from this song">
      <Icons.Sparkle /> More like this<span className={styles.srOnly}> {title}</span>
    </Link>
  );
}
