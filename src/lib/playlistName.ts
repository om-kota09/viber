// The name a playlist gets when it's saved: the vibe written like a title, plus a short phrase for
// its Feel ("Rainy Sunday Morning, Unplugged"). It only uses what the playlist records, so it never
// promises something the songs weren't picked for. People can rename it on the Saved page.

import type { Feeling } from "./feelings";

/** How each Feel reads after the title. */
const FEEL_PHRASES: Record<Feeling, string> = {
  upbeat: "Turned Up",
  calm: "Mellow",
  happy: "Feel-Good",
  sad: "In Blue",
  danceable: "Dance Floor",
  acoustic: "Unplugged",
};

/** Words that stay lowercase inside a title. */
const SMALL_WORDS = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "in", "of", "on", "or", "the", "to", "with"]);

/**
 * "late night drive" → "Late Night Drive". Text that already has capitals ("Drake + SZA",
 * "lofi for DnD") is left as typed, since its capitals are probably names.
 */
export function titleCase(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (trimmed !== trimmed.toLowerCase()) return trimmed;
  return trimmed
    .split(" ")
    .map((word, index, words) => {
      const middle = index > 0 && index < words.length - 1;
      if (middle && SMALL_WORDS.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

/** The name to save a playlist under. */
export function playlistName(playlist: { vibe: string; feeling?: Feeling }): string {
  const title = titleCase(playlist.vibe);
  return playlist.feeling ? `${title}, ${FEEL_PHRASES[playlist.feeling]}` : title;
}
