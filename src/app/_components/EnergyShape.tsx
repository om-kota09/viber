"use client";

import { useId, useState, type CSSProperties } from "react";
import type { EnergyArc } from "@/lib/energyOrder";
import { describeEnergyShape, energyPoints, lineRuns, MIN_MEASURED_FOR_SHAPE, type EnergyReading } from "@/lib/energyShape";
import type { RecommendedTrack } from "@/lib/recommend";
import styles from "../ui.module.css";
import type { SongSounds } from "./useSongSounds";

const ARCS: { arc: EnergyArc; label: string; title: string }[] = [
  { arc: "build", label: "Build", title: "Order the songs from calmest to most energetic" },
  { arc: "wind down", label: "Wind down", title: "Order the songs from most energetic to calmest" },
  { arc: "peak", label: "Peak", title: "Build to the most energetic songs in the middle, then wind down" },
];

/** "7 · Runaway · energy 0.62 · 85 BPM", for the dot under the pointer. */
function dotLabel(position: number, song: RecommendedTrack, sounds: SongSounds): string {
  const sound = sounds.status === "done" ? sounds.sounds.get(song.id) : undefined;
  if (!sound || sound === "unmeasured") return `${position} · ${song.title} · not measured`;
  const tempo = sound.tempo ? ` · ${Math.round(sound.tempo)} BPM` : "";
  return `${position} · ${song.title} · energy ${sound.energy.toFixed(2)}${tempo}`;
}

/**
 * Grey stand-ins for the energy shape while a playlist loads: the same boxes (plot, a two-line
 * caption and the three buttons, at their real widths), so the songs under the header land where
 * the loading rows were.
 */
export function EnergyShapePlaceholder() {
  return (
    <div className={`${styles.energyShape} ${styles.placeholderEnergy}`} aria-hidden="true">
      <div className={styles.energyPlot} />
      <p className={styles.energyCaption}>
        <span className={styles.placeholderCaption} />
      </p>
      <div className={styles.energyArcs}>
        {ARCS.map((option) => (
          <span key={option.arc} className={`${styles.chip} ${styles.energyArc}`}>
            {option.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * How the playlist's energy runs from first song to last, drawn as dots on a line in the header,
 * with a sentence saying its shape and Build, Wind down and Peak to reorder it. It fills in after
 * the songs are on screen; the songs list stays the keyboard path, so the dots aren't tab stops.
 */
export default function EnergyShape({
  songs,
  sounds,
  playingId,
  onPlay,
  arc,
  onArc,
  disabled = false,
}: {
  songs: RecommendedTrack[];
  sounds: SongSounds;
  playingId: number | null;
  /** Plays a song's preview, for a click on its dot. */
  onPlay: (song: RecommendedTrack) => void;
  /** The order the songs are in now, if Build, Wind down or Peak made it. */
  arc: EnergyArc | null;
  onArc: (arc: EnergyArc) => void;
  disabled?: boolean;
}) {
  const captionId = useId();
  const [pointedAt, setPointedAt] = useState<number | null>(null);

  const readings: EnergyReading[] = songs.map((song) => {
    const sound = sounds.status === "done" ? sounds.sounds.get(song.id) : undefined;
    return sound && sound !== "unmeasured" ? sound : null;
  });
  const measuredCount = readings.filter(Boolean).length;
  const failed = sounds.status === "error" || (sounds.status === "done" && measuredCount < MIN_MEASURED_FOR_SHAPE);
  if (failed) {
    // The same boxes as while measuring, with the buttons' room kept but empty, so the songs
    // under it don't jump up when measuring fails.
    return (
      <div className={styles.energyShape} data-failed>
        <div className={styles.energyPlot} aria-hidden="true" />
        <p className={styles.energyCaption}>Couldn&apos;t measure these songs right now</p>
        <div className={styles.energyArcs} aria-hidden="true" data-placeholder>
          {ARCS.map((option) => (
            <span key={option.arc} className={`${styles.chip} ${styles.energyArc}`}>
              {option.label}
            </span>
          ))}
        </div>
      </div>
    );
  }

  const loading = sounds.status === "loading";
  const points = energyPoints(readings);
  const pointed = pointedAt === null ? null : songs[pointedAt];
  return (
    <div className={styles.energyShape} data-loading={loading || undefined}>
      <div className={styles.energyPlot}>
        {loading ? (
          <svg className={styles.energyLines} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <line className={styles.energyBaseline} x1="0" y1="100" x2="100" y2="100" vectorEffect="non-scaling-stroke" />
            <path className={styles.energyPlaceholder} d="M0 70 C25 40 50 75 75 45 S100 50 100 50" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : (
          <svg
            className={styles.energyLines}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            role="img"
            aria-labelledby={captionId}
            focusable="false"
          >
            <line className={styles.energyBaseline} x1="0" y1="100" x2="100" y2="100" vectorEffect="non-scaling-stroke" />
            {lineRuns(points).map((run) => (
              <polyline
                key={run[0].x}
                className={styles.energyLine}
                points={run.map((point) => `${point.x * 100},${point.y * 100}`).join(" ")}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
        )}
        {/* The dots are HTML over the stretched SVG, so they stay round at any width. Mouse only:
            the same songs are in the list below for keyboards and screen readers. */}
        {!loading && (
          <div className={styles.energyDots} aria-hidden="true" onMouseLeave={() => setPointedAt(null)}>
            {points.map((point, index) => {
              const song = songs[index];
              const style = {
                left: `${point.x * 100}%`,
                top: `${point.y * 100}%`,
                ...(point.valence !== null && { "--dot-happy": `${Math.round(point.valence * 100)}%` }),
              } as CSSProperties;
              return (
                <span
                  key={song.id}
                  className={styles.energyDot}
                  style={style}
                  data-unmeasured={!point.measured || undefined}
                  data-playing={song.id === playingId || undefined}
                  onMouseEnter={() => setPointedAt(index)}
                  onClick={() => onPlay(song)}
                />
              );
            })}
            {pointed && pointedAt !== null && (
              // Slid left by as much as the dot is along, so the first and last songs' tips stay
              // over the shape instead of hanging off the header's edge.
              <span
                className={styles.energyTip}
                style={{ left: `${points[pointedAt].x * 100}%`, transform: `translateX(-${points[pointedAt].x * 100}%)` }}
              >
                {dotLabel(pointedAt + 1, pointed, sounds)}
              </span>
            )}
          </div>
        )}
      </div>
      <p id={captionId} className={styles.energyCaption}>
        {loading ? "Measuring how these songs sound…" : describeEnergyShape(readings.map((reading) => reading?.energy ?? null))}
      </p>
      <div className={styles.energyArcs} role="group" aria-label="Order by energy">
        {ARCS.map((option) => (
          <button
            key={option.arc}
            type="button"
            className={`${styles.chip} ${styles.energyArc}`}
            aria-pressed={arc === option.arc}
            data-focus={`arc-${option.arc}`}
            title={option.title}
            disabled={disabled}
            onClick={() => onArc(option.arc)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
