// "Not sure what to type?": turning two taps (what you're doing, how you feel)
// into a vibe for people who can't put theirs into words.
//
// Each choice maps to the short word listeners use in playlist names ("gym",
// not "working out"). Every pair was checked against Deezer on 2026-10-27:
// writing them out in full ("happy working out") often found no playlists at
// all, while the short words found 10-15 for nearly every pair. "Confident" and
// "cooking" were left out because most of their pairs found almost nothing.

export interface HelperChoice {
  /** What the button says. */
  label: string;
  /** The word that goes into the vibe. */
  word: string;
}

export const ACTIVITIES: HelperChoice[] = [
  { label: "driving", word: "drive" },
  { label: "studying", word: "study" },
  { label: "at the gym", word: "gym" },
  { label: "chilling", word: "chill" },
  { label: "at a party", word: "party" },
  { label: "going to sleep", word: "sleep" },
  { label: "on a walk", word: "walk" },
];

export const FEELINGS: HelperChoice[] = [
  { label: "happy", word: "happy" },
  { label: "sad", word: "sad" },
  { label: "hyped", word: "hype" },
  { label: "calm", word: "calm" },
  { label: "nostalgic", word: "nostalgic" },
  { label: "in love", word: "love" },
  { label: "angry", word: "angry" },
];

/** The vibe for what was picked so far, feeling first ("sad gym"), or "" when nothing is. */
export function composeVibe(activity: HelperChoice | null, feeling: HelperChoice | null): string {
  return [feeling?.word, activity?.word].filter(Boolean).join(" ");
}
