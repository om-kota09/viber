import Image from "next/image";
import styles from "../ui.module.css";

/** The album covers a playlist's cover is made of: up to four different ones, first songs first. */
export function coverUrls(songs: { artworkUrl: string | null }[]): string[] {
  // Different albums make a better cover than one album four times.
  return [...new Set(songs.map((song) => song.artworkUrl).filter((url): url is string => Boolean(url)))].slice(0, 4);
}

/**
 * A playlist's cover: a 2×2 grid of its first album covers, like music apps make. `size` is the
 * largest it's shown at; a `className` that sets its width and height can show it smaller (on
 * phones, say) without a second image.
 */
export default function PlaylistCover({
  songs,
  size = 72,
  className,
}: {
  songs: { artworkUrl: string | null }[];
  size?: number;
  className?: string;
}) {
  const covers = coverUrls(songs);
  const tile = size / 2;
  const classes = className ? `${styles.cover} ${className}` : styles.cover;
  // A className sizes the cover with CSS; an inline size would override it.
  const sized = className ? undefined : { width: size, height: size };

  if (covers.length === 0) {
    return <span className={classes} style={sized} aria-hidden="true" />;
  }
  if (covers.length < 4) {
    return <Image src={covers[0]} alt="" width={size} height={size} className={classes} aria-hidden="true" />;
  }
  return (
    <span className={`${classes} ${styles.coverGrid}`} style={sized} aria-hidden="true">
      {covers.map((url) => (
        <Image key={url} src={url} alt="" width={tile} height={tile} />
      ))}
    </span>
  );
}
