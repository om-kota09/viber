import Image from "next/image";
import styles from "../ui.module.css";

/** The album covers a playlist's cover is made of: up to four different ones, first songs first. */
export function coverUrls(songs: { artworkUrl: string | null }[]): string[] {
  // Different albums make a better cover than one album four times.
  return [...new Set(songs.map((song) => song.artworkUrl).filter((url): url is string => Boolean(url)))].slice(0, 4);
}

/** A playlist's cover: a 2×2 grid of its first album covers, like music apps make. */
export default function PlaylistCover({ songs, size = 72 }: { songs: { artworkUrl: string | null }[]; size?: number }) {
  const covers = coverUrls(songs);
  const tile = size / 2;

  if (covers.length === 0) {
    return <span className={styles.cover} style={{ width: size, height: size }} aria-hidden="true" />;
  }
  if (covers.length < 4) {
    return (
      <Image src={covers[0]} alt="" width={size} height={size} className={styles.cover} aria-hidden="true" />
    );
  }
  return (
    <span className={`${styles.cover} ${styles.coverGrid}`} style={{ width: size, height: size }} aria-hidden="true">
      {covers.map((url) => (
        <Image key={url} src={url} alt="" width={tile} height={tile} />
      ))}
    </span>
  );
}
