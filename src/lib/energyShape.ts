// The energy shape over a playlist's header: one dot per song, higher for more energetic songs,
// and a sentence saying what the shape does. Songs that couldn't be measured are shown as such
// (a hollow dot on the baseline, the line broken around them), never guessed.

/** How one song sounds, or null when it couldn't be measured. */
export type EnergyReading = { energy: number; valence?: number } | null;

/** Fewer measured songs than this make no shape worth drawing or describing. */
export const MIN_MEASURED_FOR_SHAPE = 4;

export interface EnergyPoint {
  /** 0 (first song, left) to 1 (last song, right). */
  x: number;
  /** 0 (most energetic, top) to 1 (calmest, and the baseline for unmeasured songs). */
  y: number;
  measured: boolean;
  /** 0 (sad, tense) to 1 (happy); null when unmeasured or unknown. */
  valence: number | null;
}

/** Where each song's dot goes, in list order. */
export function energyPoints(readings: EnergyReading[]): EnergyPoint[] {
  const last = readings.length - 1;
  return readings.map((reading, index) => ({
    x: last === 0 ? 0.5 : index / last,
    y: reading ? 1 - reading.energy : 1,
    measured: reading !== null,
    valence: reading?.valence ?? null,
  }));
}

/**
 * The stretches of measured songs next to each other, which the line joins. An unmeasured song
 * breaks the line rather than being drawn through; a lone measured song is just its dot.
 */
export function lineRuns(points: EnergyPoint[]): EnergyPoint[][] {
  const runs: EnergyPoint[][] = [];
  let run: EnergyPoint[] = [];
  for (const point of points) {
    if (point.measured) {
      run.push(point);
      continue;
    }
    if (run.length > 1) runs.push(run);
    run = [];
  }
  if (run.length > 1) runs.push(run);
  return runs;
}

/** Less than this between the calmest and most energetic song reads as one level throughout. */
const FLAT_RANGE = 0.2;
/** How much the end must differ from the start to call it a build or a wind-down. */
const SLOPE = 0.2;

function levelOf(energy: number): string {
  if (energy < 0.4) return "calm";
  if (energy < 0.7) return "mid-energy";
  return "high-energy";
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * The shape of a playlist's energy in words, from its songs' energies in list order (null where
 * unmeasured): "Starts calm, peaks at song 7, ends mid-energy · 11 of 12 measured". Song numbers
 * are places in the list, unmeasured songs included.
 */
export function describeEnergyShape(energies: (number | null)[]): string {
  const measured = energies.flatMap((energy, index) => (energy === null ? [] : [{ energy, song: index + 1 }]));
  const counted = ` · ${measured.length} of ${energies.length} measured`;
  if (measured.length === 0) return `No songs measured${counted}`;
  const values = measured.map(({ energy }) => energy);
  if (Math.max(...values) - Math.min(...values) < FLAT_RANGE) return `Stays ${levelOf(average(values))} throughout${counted}`;

  const third = Math.max(1, Math.round(measured.length / 3));
  const start = average(values.slice(0, third));
  const end = average(values.slice(-third));
  const peakAt = values.indexOf(Math.max(...values));
  const peakSong = measured[peakAt].song;
  const peaksLate = peakAt >= measured.length - third;
  const peaksEarly = peakAt < third;

  let shape: string;
  if (end - start >= SLOPE && peaksLate) {
    shape =
      levelOf(start) === levelOf(end)
        ? `Builds steadily, peaking at song ${peakSong}`
        : `Builds from ${levelOf(start)} to ${levelOf(end)}`;
  } else if (start - end >= SLOPE && peaksEarly) {
    shape =
      levelOf(start) === levelOf(end)
        ? `Winds down steadily after song ${peakSong}`
        : `Winds down from ${levelOf(start)} to ${levelOf(end)}`;
  } else if (peakAt === 0) {
    shape = `Opens at its peak, ends ${levelOf(end)}`;
  } else if (peakAt === measured.length - 1) {
    shape = `Starts ${levelOf(start)}, peaks at song ${peakSong}`;
  } else {
    shape = `Starts ${levelOf(start)}, peaks at song ${peakSong}, ends ${levelOf(end)}`;
  }
  return `${shape}${counted}`;
}
