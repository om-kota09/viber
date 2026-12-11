// "Refine it" phrases about which songs to keep or replace ("keep the first 5, replace the rest",
// "swap songs 4-6", "replace the second half"). Unlike the other Refine it words, these don't
// change Tune it settings: they say which songs on screen stay, and the rest get new picks.

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20,
};

const KEEP = "(?:keep|leave|hold|save)";
const REPLACE = "(?:replace|swap|change|redo|reroll|re-roll|refresh|new picks for)";
const SONGS = "(?:songs?|tracks?|#|numbers?|nos?\\.?)";
const NUM = "(\\d{1,3})";
const RANGE = `${NUM}\\s*(?:-|–|to|through|thru)\\s*${NUM}`;
const LIST = "(\\d{1,3}(?:\\s*(?:,|and|&)\\s*\\d{1,3})*)";

export interface SlotEdit {
  /** The positions (counting from 1) of the songs that stay; every other song gets a new pick. */
  keep: number[];
  /** True when none of the positions named is in the playlist ("swap songs 13-15" of 12). */
  noneThere?: true;
}

/** Lowercase, number words as digits, and no "please", "the" or trailing punctuation. */
function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/g, (word) => String(NUMBER_WORDS[word]))
    // "keep only 5" means the first five, not song number 5 alone ("keep only song 5").
    .replace(/\b(keep|leave|hold|save) (?:only|just) (\d{1,3})(?= songs?| tracks?|[.!?]*$)/, "$1 first $2")
    .replace(/\b(please|pls|just|only|the|of these|of them|of this playlist|in this playlist)\b/g, " ")
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function numbersIn(list: string): number[] {
  return list.split(/\s*(?:,|and|&)\s*/).map(Number);
}

function range(from: number, to: number): number[] {
  const numbers: number[] = [];
  for (let n = from; n <= to; n++) numbers.push(n);
  return numbers;
}

/**
 * Reads a keep-or-replace phrase for a playlist of `length` songs, or returns null when the words
 * aren't one (so they go to the usual Refine it reading). Positions past the end are ignored.
 */
export function parseSlotEdit(text: string, length: number): SlotEdit | null {
  const said = normalise(text)
    // "…, and replace the rest" adds nothing to "keep the first 5".
    .replace(new RegExp(`\\s*(?:,|and|&|then)?\\s*${REPLACE}\\s+(?:the )?(?:rest|others|everything else|all else|remaining(?: songs)?)$`), "")
    .trim();
  const all = range(1, length);
  const allBut = (swap: number[]) => all.filter((position) => !swap.includes(position));
  const half = Math.ceil(length / 2);
  let keep: number[] | null = null;
  /** The positions the words name: the ones to keep, or the ones to swap. */
  let named: number[] = [];
  const keeping = (positions: number[]) => {
    named = positions;
    return positions;
  };
  const swapping = (positions: number[]) => {
    named = positions;
    return allBut(positions);
  };
  let match: RegExpMatchArray | null;

  if ((match = said.match(new RegExp(`^${KEEP} (?:first|top) ${NUM}(?: ${SONGS})?$`)))) {
    keep = keeping(range(1, Number(match[1])));
  } else if ((match = said.match(new RegExp(`^${KEEP} (?:last|bottom) ${NUM}(?: ${SONGS})?$`)))) {
    keep = keeping(range(length - Number(match[1]) + 1, length));
  } else if ((match = said.match(new RegExp(`^${KEEP} (?:${SONGS} )?${RANGE}$`)))) {
    keep = keeping(range(Number(match[1]), Number(match[2])));
  } else if ((match = said.match(new RegExp(`^${KEEP} (?:${SONGS} )?${LIST}$`)))) {
    keep = keeping(numbersIn(match[1]));
  } else if ((match = said.match(new RegExp(`^${KEEP} (first|second) half$`)))) {
    keep = keeping(match[1] === "first" ? range(1, half) : range(half + 1, length));
  } else if ((match = said.match(new RegExp(`^${REPLACE} (?:everything|all|rest|songs?|all songs)? ?after (?:${SONGS} )?${NUM}$`)))) {
    keep = swapping(range(Number(match[1]) + 1, length));
  } else if ((match = said.match(new RegExp(`^${REPLACE} (?:first|top) ${NUM}(?: ${SONGS})?$`)))) {
    keep = swapping(range(1, Number(match[1])));
  } else if ((match = said.match(new RegExp(`^${REPLACE} (?:last|bottom) ${NUM}(?: ${SONGS})?$`)))) {
    keep = swapping(range(length - Number(match[1]) + 1, length));
  } else if ((match = said.match(new RegExp(`^${REPLACE} (first|second|last) half$`)))) {
    keep = swapping(match[1] === "first" ? range(1, half) : range(half + 1, length));
  } else if ((match = said.match(new RegExp(`^${REPLACE} (?:${SONGS} )?${RANGE}$`)))) {
    keep = swapping(range(Number(match[1]), Number(match[2])));
  } else if ((match = said.match(new RegExp(`^${REPLACE} ${SONGS} ${LIST}$`)))) {
    keep = swapping(numbersIn(match[1]));
  }

  if (keep === null) return null;
  const inPlaylist = (position: number) => position >= 1 && position <= length;
  if (!named.some(inPlaylist)) return { keep: all, noneThere: true };
  return { keep: [...new Set(keep)].filter(inPlaylist).sort((a, b) => a - b) };
}
