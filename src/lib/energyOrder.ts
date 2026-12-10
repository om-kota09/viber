// "Make it build" and "wind down" in Refine it: putting a playlist in order of how energetic each
// song sounds, calmest first or most energetic first.

export type EnergyArc = "build" | "wind down";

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
  "warm up",
];

const WIND_DOWN = [
  "wind down",
  "wind it down",
  "make it wind down",
  "cool down",
  "cool it down",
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
    .replace(/\s+(gradually|slowly|over time|as it goes|towards? end|at end|by end)$/, "")
    .replace(/^make it /, "");
}

// Compared after the same clean-up, so "slow down at the end" matches however it's typed.
const BUILD_SAID = new Set(BUILD.map(normalise));
const WIND_DOWN_SAID = new Set(WIND_DOWN.map(normalise));

/** The order "make it build" or "wind down" asks for, or null when the words are something else. */
export function parseEnergyArc(text: string): EnergyArc | null {
  const said = normalise(text);
  if (BUILD_SAID.has(said)) return "build";
  if (WIND_DOWN_SAID.has(said)) return "wind down";
  return null;
}

export interface EnergyOrder<T> {
  tracks: T[];
  /** How many songs couldn't be measured; they keep their order after the measured ones. */
  unmeasured: number;
}

/**
 * The songs from calmest to most energetic ("build") or the other way ("wind down"). Songs with no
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
  const direction = arc === "build" ? 1 : -1;
  const sorted = [...measured].sort((a, b) => direction * (energies.get(a.id)! - energies.get(b.id)!));
  return { tracks: [...sorted, ...unmeasured], unmeasured: unmeasured.length };
}
