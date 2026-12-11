// "Make it build", "wind down" and "peak in the middle" in Refine it: putting a playlist in order
// of how energetic each song sounds.

export type EnergyArc = "build" | "wind down" | "peak";

const BUILD = [
  "make it build",
  "build",
  "build up",
  "build it up",
  "make it build up",
  "slow build",
  "start slow",
  "start calm",
  "start chill",
  "start slow and build",
  "start calm and build",
  "start slow then build",
  "calm to hype",
  "chill to hype",
  "calm to energetic",
  "chill to energetic",
  "slow to fast",
  "rising energy",
  "build energy",
  "ramp up",
  "ramp it up",
  "end with a bang",
  "end strong",
  "end hype",
];

const WIND_DOWN = [
  "wind down",
  "wind it down",
  "make it wind down",
  "cool it down",
  "cool down at the end",
  "come down",
  "slow down at the end",
  "end calm",
  "end chill",
  "end slow",
  "end quiet",
  "start strong",
  "start hype",
  "start energetic",
  "start hype and wind down",
  "hype to calm",
  "hype to chill",
  "energetic to calm",
  "energetic to chill",
  "fast to slow",
  "falling energy",
  "ramp down",
];

/** Lowercase, no filler ("please", "the", "playlist") or trailing punctuation. */
function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.!?]+$/g, "")
    .replace(/\b(please|pls|can you|could you|the|this|playlist|songs|it's|its|order|in order|so it)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(make|have|let)( it)? /, "make it ")
    .replace(/^make it /, "");
}

/** The words without a trailing "gradually" or "by the end", which add nothing to "build". */
function withoutEnding(said: string): string {
  return said.replace(/\s+(gradually|slowly|over time|as it goes|towards? end|at end|by end)$/, "");
}

const PEAK = [
  "peak in middle",
  "peak in the middle",
  "peak halfway",
  "peak halfway through",
  "build then wind down",
  "build up then wind down",
  "build up and wind down",
  "build up then cool down",
  "build and then wind down",
  "start and end calm",
  "start and end chill",
  "start slow end slow",
  "rise and fall",
  "up and down",
  "hype in middle",
  "hype in the middle",
  "climax in middle",
  "climax in the middle",
];

// Compared after the same clean-up. The endings stay on these, so "slow down at the end" matches
// but plain "slow down" (calmer songs, to the usual Refine it reading) doesn't.
const BUILD_SAID = new Set(BUILD.map(normalise));
const WIND_DOWN_SAID = new Set(WIND_DOWN.map(normalise));
const PEAK_SAID = new Set(PEAK.map(normalise));

/** The order "make it build" or "wind down" asks for, or null when the words are something else. */
export function parseEnergyArc(text: string): EnergyArc | null {
  const said = normalise(text);
  for (const words of [said, withoutEnding(said)]) {
    if (BUILD_SAID.has(words)) return "build";
    if (WIND_DOWN_SAID.has(words)) return "wind down";
    if (PEAK_SAID.has(words)) return "peak";
  }
  return null;
}

export interface EnergyOrder<T> {
  tracks: T[];
  /** How many songs couldn't be measured; they keep their order after the measured ones. */
  unmeasured: number;
}

/**
 * Calmest to most energetic songs laid out as a hill: every other song climbs from the start and
 * the rest come back down to the end, so the most energetic one lands in the middle.
 */
function asHill<T>(calmestFirst: T[]): T[] {
  const climb = calmestFirst.filter((_, index) => index % 2 === 0);
  const descend = calmestFirst.filter((_, index) => index % 2 === 1).reverse();
  return [...climb, ...descend];
}

/**
 * The songs from calmest to most energetic ("build"), the other way ("wind down"), or rising to
 * the most energetic in the middle and falling again ("peak"). Songs with no
 * energy known go at the end in their old order, rather than being guessed into place; songs
 * with equal energy keep their old order.
 */
export function orderByEnergy<T extends { id: number }>(
  tracks: T[],
  energies: ReadonlyMap<number, number>,
  arc: EnergyArc,
): EnergyOrder<T> {
  const measured = tracks.filter((track) => energies.has(track.id));
  const unmeasured = tracks.filter((track) => !energies.has(track.id));
  const direction = arc === "wind down" ? -1 : 1;
  const sorted = [...measured].sort((a, b) => direction * (energies.get(a.id)! - energies.get(b.id)!));
  const ordered = arc === "peak" ? asHill(sorted) : sorted;
  return { tracks: [...ordered, ...unmeasured], unmeasured: unmeasured.length };
}
