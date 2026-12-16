import { type RefObject, useEffect, useId, useRef, useState } from "react";
import { inSource } from "@/lib/evidence";
import { shortPlaylistName } from "@/lib/format";
import type { EvidenceSource, VibePlaylist } from "@/lib/recommend";
import styles from "../ui.module.css";

/** A column's header: the source's number, with its name for screen readers and as a tooltip. */
function SourceHeader({ source, number }: { source: EvidenceSource; number: number }) {
  const name = source.chart ? source.title : `“${source.title}”`;
  return (
    <th scope="col" title={`${name} · ${source.trackCount} songs`}>
      {source.chart ? (
        <>
          {number}
          <span className={styles.srOnly}> {name}</span>
        </>
      ) : (
        <a href={`https://www.deezer.com/playlist/${source.id}`} target="_blank" rel="noreferrer">
          {number}
          <span className={styles.srOnly}> {name} (opens on Deezer)</span>
        </a>
      )}
    </th>
  );
}

/**
 * Which sources each song on screen turned up in, as a table of squares: a row per song, a column
 * per listener playlist (and a genre's chart), darker for playlists named for the whole vibe.
 * Scrolls sideways in its own box when it is wider than the screen.
 */
/**
 * Whether a box scrolling sideways has more to show: at all, and past its right edge now.
 * Checked when the box changes size and as it scrolls.
 */
function useSidewaysMore(box: RefObject<HTMLElement | null>) {
  const [more, setMore] = useState({ overflows: false, toTheRight: false });
  useEffect(() => {
    const element = box.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const overflows = element.scrollWidth > element.clientWidth + 1;
      const toTheRight = overflows && element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
      setMore((last) => (last.overflows === overflows && last.toTheRight === toTheRight ? last : { overflows, toTheRight }));
    };
    // It also reports once as soon as it starts watching.
    const observer = new ResizeObserver(update);
    observer.observe(element);
    element.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", update);
    };
  }, [box]);
  return more;
}

export default function EvidenceGrid({ playlist }: { playlist: VibePlaylist }) {
  const captionId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const more = useSidewaysMore(scrollRef);
  const sources = playlist.evidenceSources ?? [];
  const hasChart = sources.some((source) => source.chart);
  const hasPartial = sources.some((source) => source.weight === "partial");
  const copies = playlist.skippedCopies ?? 0;
  const caption = hasChart
    ? "Which listener playlists, and the chart, each song appears in"
    : "Which listener playlists each song appears in";
  return (
    <div className={styles.evidenceGrid}>
      {/* The caption is shown above the scrolling box too, so a phone wraps it instead of scrolling it. */}
      <p className={styles.evidenceCaption} aria-hidden="true">
        {caption}
      </p>
      {/* Focusable, so it can be scrolled sideways from the keyboard. */}
      <div
        ref={scrollRef}
        className={styles.evidenceScroll}
        role="region"
        aria-labelledby={captionId}
        tabIndex={0}
        data-more-right={more.toTheRight || undefined}
      >
        <table>
          <caption id={captionId} className={styles.srOnly}>
            {caption}
          </caption>
          <thead>
            <tr>
              <th scope="col">
                <span className={styles.srOnly}>Song</span>
              </th>
              {sources.map((source, index) => (
                <SourceHeader key={index} source={source} number={index + 1} />
              ))}
            </tr>
          </thead>
          <tbody>
            {playlist.tracks.map((track, row) => (
              <tr key={track.id}>
                <th scope="row" title={`${track.title} · ${track.artist}`}>
                  {row + 1}
                  <span className={styles.evidenceSongTitle}> {shortPlaylistName(track.title, 24)}</span>
                </th>
                {sources.map((source, index) => {
                  const isIn = inSource(track.sourceBits ?? 0, index);
                  return (
                    <td key={index} data-in={isIn || undefined} data-weight={source.weight}>
                      <span className={styles.srOnly}>{isIn ? "in" : "not in"}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* On a narrow screen, so the columns past the edge aren't missed (the table reads them all out). */}
      {more.overflows && (
        <p className={styles.evidenceScrollHint} aria-hidden="true">
          Scroll sideways to see all {sources.length} columns.
        </p>
      )}
      {hasPartial && (
        <p>Darker squares: the playlist&apos;s name has every word of the vibe. Lighter: only some, so it counts less.</p>
      )}
      {copies > 0 && (
        <p>
          {copies === 1
            ? "1 near-copy of another playlist was counted once."
            : `${copies} near-copies of other playlists were counted once.`}
        </p>
      )}
    </div>
  );
}
