/**
 * Ready-made vibes, grouped. Each was checked against Deezer (2026-10-27) to
 * have plenty of listener playlists and a good spread of strong fits; vibes
 * that came back weak ("golden hour", "city lights", "focus") were left out.
 */
export const MOODS: { heading: string; vibes: string[] }[] = [
  { heading: "Time of day", vibes: ["early morning coffee", "sunday morning", "late night drive", "3am thoughts"] },
  {
    heading: "While you're…",
    vibes: ["gym hype", "chill study", "road trip", "cooking dinner", "cleaning the house", "pregame", "dinner party"],
  },
  { heading: "Feelings", vibes: ["feel good", "confidence boost", "heartbreak", "nostalgic", "sad rainy day"] },
  { heading: "Seasons & places", vibes: ["summer nights", "cozy fall", "beach day", "christmas"] },
];

/** Four vibes to try in one tap, under the vibe box on the home page and the Vibe page. */
export const EXAMPLE_VIBES = ["late night drive", "rainy sunday morning", "gym hype", "chill study"];

const ALL_VIBES = MOODS.flatMap((group) => group.vibes);

/** A random ready-made vibe, never the same as `previous` (so pressing again always changes it). */
export function randomVibe(previous: string | null = null, random: () => number = Math.random): string {
  const choices = ALL_VIBES.filter((vibe) => vibe !== previous);
  return choices[Math.floor(random() * choices.length)];
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * A ready-made vibe that suits a moment in the listener's own week, with the
 * moment in words ("Fri evening", short enough for a phone button), so the home page can offer it in one tap.
 */
export function vibeForTime(now: Date): { vibe: string; when: string } {
  const hour = now.getHours();
  const day = now.getDay();
  const today = DAY_NAMES[day];
  const weekend = day === 0 || day === 6;
  const partyNight = day === 5 || day === 6;

  if (hour < 5) return { vibe: "3am thoughts", when: "Late at night" };
  if (hour < 10) {
    return { vibe: weekend ? "sunday morning" : "early morning coffee", when: `${today} morning` };
  }
  if (hour < 17) {
    // From 10 the afternoon's vibe already fits, but before noon it's still called morning.
    return { vibe: weekend ? "feel good" : "chill study", when: `${today} ${hour < 12 ? "morning" : "afternoon"}` };
  }
  if (hour < 20) return { vibe: partyNight ? "pregame" : "cooking dinner", when: `${today} evening` };
  return { vibe: "late night drive", when: `${today} night` };
}
