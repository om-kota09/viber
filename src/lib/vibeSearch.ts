// When a typed vibe matches no listener playlists ("songs for a late night drive in
// the rain"), shorter versions of it usually do ("late night drive rain", "late night
// drive"). These are the versions to try, best first. Only the playlist search is tried
// for each, so it costs one Deezer request per version.

/** Words that describe the request rather than the vibe, left out of shorter searches. */
const FILLER_WORDS = new Set([
  "a", "about", "am", "an", "and", "are", "at", "be", "been", "feel", "feeling", "for", "from", "get", "got",
  "i", "i'm", "im", "in", "into", "is", "it", "just", "kind", "like", "me", "music", "my", "of", "on", "playlist",
  "playlists", "really", "so", "some", "song", "songs", "that", "the", "this", "to", "tracks", "very", "when",
  "while", "with",
]);

/** How many shorter versions to try at most. */
export const MAX_SHORTER_SEARCHES = 6;
/** How many short phrases to try at most, when none of the shorter versions found anything. */
export const MAX_SHORT_PHRASE_SEARCHES = 8;

/** A vibe's words, lower-cased and without punctuation, and the ones that aren't filler. */
function vibeWords(vibe: string): { words: string[]; kept: string[] } {
  const words = vibe
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 0);
  return { words, kept: words.filter((word) => !FILLER_WORDS.has(word)) };
}

/**
 * A second round for long vibes whose shorter versions all found nothing: the first round spends
 * its searches on long versions ("road trip friends across desert"), while playlists are named
 * in two or three words. These are the three-word, then two-word runs of the vibe's words,
 * leaving out ones already tried.
 */
export function shortPhraseSearches(vibe: string, alreadyTried: string[]): string[] {
  const { kept } = vibeWords(vibe);
  const searches: string[] = [];
  for (const length of [3, 2]) {
    for (let start = 0; start + length <= kept.length; start++) {
      const search = kept.slice(start, start + length).join(" ");
      if (!alreadyTried.includes(search) && !searches.includes(search)) searches.push(search);
    }
  }
  return searches.slice(0, MAX_SHORT_PHRASE_SEARCHES);
}

/**
 * Shorter searches for a vibe, best first: its words without filler, then runs of fewer of
 * those words, longest first. Empty when there's nothing shorter worth trying.
 */
export function shorterSearches(vibe: string): string[] {
  const { words, kept } = vibeWords(vibe);
  const original = words.join(" ");
  const searches: string[] = [];
  const add = (search: string) => {
    if (search && search !== original && !searches.includes(search)) searches.push(search);
  };
  add(kept.join(" "));
  for (let length = kept.length - 1; length >= 1; length--) {
    for (let start = 0; start + length <= kept.length; start++) add(kept.slice(start, start + length).join(" "));
  }
  return searches.slice(0, MAX_SHORTER_SEARCHES);
}
