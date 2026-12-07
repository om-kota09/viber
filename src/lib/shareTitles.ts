// Names for shared playlist links (/songs?seeds=..., /artists?artists=..., /genres?genre=...),
// used as the page title so a link pasted into a chat says what it is.

import { type DeezerFetch } from "./deezer";
import { FEELING_LABELS, FEELINGS, type Feeling } from "./feelings";
import { sharedVibe } from "./format";
import { listGenres } from "./genres";
import { parseIdList } from "./seeds";

/** Chat previews wait for the title, so a slow Deezer falls back to the plain one. */
const LOOKUP_TIME_LIMIT_MS = 3000;

type LinkValue = string | string[] | undefined;

function first(value: LinkValue): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** "Nightcall", "Nightcall + 1 more", plus ", but “sad”" when the link leans toward a vibe. */
function summarize(name: string, total: number, vibe: LinkValue): string {
  const more = total > 1 ? ` + ${total - 1} more` : "";
  const lean = sharedVibe(vibe);
  return `${name}${more}${lean ? `, but “${lean}”` : ""}`;
}

/** " (Calm)" when a link leans toward a feeling (?feel=calm), so its title says so; "" otherwise. */
export function feelingNote(feel: LinkValue): string {
  const value = first(feel);
  return (FEELINGS as readonly string[]).includes(value) ? ` (${FEELING_LABELS[value as Feeling]})` : "";
}

async function lookUp<T>(lookup: () => Promise<T | null>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeUp = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), LOOKUP_TIME_LIMIT_MS);
  });
  try {
    return await Promise.race([lookup(), timeUp]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** "Songs like Nightcall + 2 more", or null when the link has no valid songs or Deezer can't say. */
export function songsLinkName(seeds: LinkValue, vibe: LinkValue, deezer: DeezerFetch): Promise<string | null> {
  const ids = parseIdList(first(seeds));
  if (!ids) return Promise.resolve(null);
  return lookUp(async () => {
    const song = (await deezer(`/track/${ids[0]}`)) as { title?: string; error?: unknown };
    return !song.error && song.title ? `Songs like ${summarize(song.title, ids.length, vibe)}` : null;
  });
}

/** "Artists like Frank Ocean + 1 more", or null. */
export function artistsLinkName(artists: LinkValue, vibe: LinkValue, deezer: DeezerFetch): Promise<string | null> {
  const ids = parseIdList(first(artists));
  if (!ids) return Promise.resolve(null);
  return lookUp(async () => {
    const artist = (await deezer(`/artist/${ids[0]}`)) as { name?: string; error?: unknown };
    return !artist.error && artist.name ? `Artists like ${summarize(artist.name, ids.length, vibe)}` : null;
  });
}

/** "Rock playlist", or null when the link has no genre VooBer knows. */
export function genreLinkName(genre: LinkValue, deezer: DeezerFetch): Promise<string | null> {
  const id = Number(first(genre));
  if (!Number.isInteger(id) || id <= 0) return Promise.resolve(null);
  return lookUp(async () => {
    const match = (await listGenres(deezer)).find((choice) => choice.id === id);
    return match ? `${match.name} playlist` : null;
  });
}
