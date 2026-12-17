// Measures how well Viber's vibe playlists agree with listeners it never saw.
//
// For each vibe, the listener playlists Deezer finds for it are split in two
// (alternating, best match first). Viber builds its 12 songs from one half only,
// exactly as the app does. The other half is held out: a song "checks out" if at
// least one held-out playlist has it, meaning someone Viber never read also
// filed it under that vibe. The same check is run on three baselines:
//
//   - Deezer search: the top 12 songs from Deezer's own song search for the words
//   - Most popular:  the 12 most-played songs among everything Viber read
//   - Random:        12 songs drawn at random from everything Viber read
//
// Uses live Deezer data, so results change over time; each run is dated.
//
//   npm run evaluate            (writes evaluation/results.json and evaluation/README.md)

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { dayKey } from "../src/lib/analytics";
import { fetchDeezer, searchWords, type DeezerList, type DeezerTrack } from "../src/lib/deezer";
import { MOODS } from "../src/lib/moods";
import { buildVibePlaylist, PLAYLIST_LENGTH, songKey } from "../src/lib/recommend";

/** Vibes Viber's Explore page offers (picked in October for having plenty of playlists). */
const EXPLORE_VIBES = MOODS.flatMap((group) => group.vibes);
/** Vibes dropped from Explore for weak results, and the examples on the Vibe page, so the set isn't only easy ones. */
const OTHER_VIBES = ["golden hour", "city lights", "focus", "rainy sunday morning", "chill study", "gym hype", "late night drive"];
const VIBES = [...new Set([...EXPLORE_VIBES, ...OTHER_VIBES])];

/** As many playlists as the app reads, for each half. */
const PLAYLISTS_PER_HALF = 15;
const MAX_PER_ARTIST = 2;
/** Same limits as the app (recommend.ts) for which listener playlists are worth reading. */
const MIN_TRACKS = 8;
const MAX_TRACKS = 1000;
/** A held-out playlist sharing more than this with one Viber read is a copy, not an independent listener. */
const MAX_OVERLAP = 0.8;

interface PlaylistSummary {
  id: number;
  title: string;
  nb_tracks: number;
}

type Method = "viber" | "deezerSearch" | "mostPopular" | "random";
const METHODS: Method[] = ["viber", "deezerSearch", "mostPopular", "random"];
const METHOD_NAMES: Record<Method, string> = {
  viber: "Viber",
  deezerSearch: "Deezer song search",
  mostPopular: "Most popular in the pool",
  random: "Random from the pool",
};

interface VibeResult {
  vibe: string;
  shownPlaylists: number;
  heldOutPlaylists: number;
  /** Share of each method's 12 songs found in at least one held-out playlist (null: no songs to check). */
  agreement: Record<Method, number | null>;
}

/** Deezer's answers, fetched once each: the split below asks for the same lists twice. */
async function listenerPlaylists(vibe: string): Promise<PlaylistSummary[]> {
  const page = (await fetchDeezer(
    `/search/playlist?q=${encodeURIComponent(searchWords(vibe))}&limit=60`,
  )) as DeezerList<PlaylistSummary>;
  return (page.data ?? []).filter((playlist) => playlist.nb_tracks >= MIN_TRACKS && playlist.nb_tracks <= MAX_TRACKS);
}

async function playlistSongs(id: number): Promise<Map<string, DeezerTrack>> {
  const page = (await fetchDeezer(`/playlist/${id}/tracks?limit=100`)) as DeezerList<DeezerTrack>;
  const songs = new Map<string, DeezerTrack>();
  for (const track of page.data ?? []) {
    if (track.readable !== false) songs.set(songKey(track), track);
  }
  return songs;
}

function overlap(a: Map<string, unknown>, b: Map<string, unknown>): number {
  let shared = 0;
  for (const key of a.keys()) if (b.has(key)) shared += 1;
  return shared / (a.size + b.size - shared || 1);
}

/** Up to 12 songs, at most two per artist, in the given order. */
function twelve(tracks: DeezerTrack[]): DeezerTrack[] {
  const perArtist = new Map<string, number>();
  const picked: DeezerTrack[] = [];
  const seen = new Set<string>();
  for (const track of tracks) {
    const key = songKey(track);
    const count = perArtist.get(track.artist.name) ?? 0;
    if (seen.has(key) || count >= MAX_PER_ARTIST) continue;
    seen.add(key);
    perArtist.set(track.artist.name, count + 1);
    picked.push(track);
    if (picked.length === PLAYLIST_LENGTH) break;
  }
  return picked;
}

/** A repeatable shuffle (mulberry32), so the random baseline is the same every run on the same data. */
function seededShuffle<T>(items: T[], seed: number): T[] {
  let state = seed;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

function agreement(keys: string[], heldOut: Set<string>): number | null {
  if (keys.length === 0) return null;
  return keys.filter((key) => heldOut.has(key)).length / keys.length;
}

async function evaluateVibe(vibe: string, index: number): Promise<VibeResult | null> {
  const found = await listenerPlaylists(vibe);
  const shown = found.filter((_, position) => position % 2 === 0).slice(0, PLAYLISTS_PER_HALF);
  const hidden = found.filter((_, position) => position % 2 === 1).slice(0, PLAYLISTS_PER_HALF);
  if (shown.length < 3 || hidden.length < 3) return null;

  // Viber, exactly as the app runs it, except its playlist search only ever sees the shown half.
  const shownOnly = async (requestPath: string) =>
    requestPath.startsWith("/search/playlist?")
      ? { data: shown }
      : fetchDeezer(requestPath);
  const viber = await buildVibePlaylist(vibe, shownOnly, { feelLookup: async () => new Map() });

  // Everything Viber read, for the pool baselines.
  const shownSongs = await Promise.all(shown.map((playlist) => playlistSongs(playlist.id)));
  const pool = new Map<string, DeezerTrack>();
  for (const songs of shownSongs) for (const [key, track] of songs) pool.set(key, track);

  // The held-out listeners, minus copies of playlists Viber read.
  const heldOut = new Set<string>();
  let heldOutPlaylists = 0;
  for (const playlist of hidden) {
    const songs = await playlistSongs(playlist.id);
    if (songs.size === 0 || shownSongs.some((read) => overlap(read, songs) > MAX_OVERLAP)) continue;
    heldOutPlaylists += 1;
    for (const key of songs.keys()) heldOut.add(key);
  }
  if (heldOutPlaylists === 0) return null;

  const searchPage = (await fetchDeezer(
    `/search/track?q=${encodeURIComponent(searchWords(vibe))}&limit=50`,
  )) as DeezerList<DeezerTrack>;
  const poolTracks = [...pool.values()];

  const picks: Record<Method, string[]> = {
    viber: viber.tracks.map((track) => songKey({ title: track.title, artist: { name: track.artist } } as DeezerTrack)),
    deezerSearch: twelve(searchPage.data ?? []).map(songKey),
    mostPopular: twelve([...poolTracks].sort((a, b) => b.rank - a.rank)).map(songKey),
    random: twelve(seededShuffle(poolTracks, 2026 + index)).map(songKey),
  };

  return {
    vibe,
    shownPlaylists: viber.sourcePlaylistCount,
    heldOutPlaylists,
    agreement: Object.fromEntries(METHODS.map((method) => [method, agreement(picks[method], heldOut)])) as Record<
      Method,
      number | null
    >,
  };
}

function average(values: (number | null)[]): number {
  const real = values.filter((value): value is number => value !== null);
  return real.reduce((sum, value) => sum + value, 0) / (real.length || 1);
}

const percent = (value: number | null) => (value === null ? "–" : `${Math.round(value * 100)}%`);

async function main() {
  const results: VibeResult[] = [];
  const skipped: string[] = [];
  for (const [index, vibe] of VIBES.entries()) {
    process.stdout.write(`${vibe}… `);
    const result = await evaluateVibe(vibe, index);
    if (result) {
      results.push(result);
      console.log(METHODS.map((method) => `${METHOD_NAMES[method]} ${percent(result.agreement[method])}`).join(", "));
    } else {
      skipped.push(vibe);
      console.log("skipped (too few listener playlists to split)");
    }
  }

  const summary = Object.fromEntries(
    METHODS.map((method) => [method, average(results.map((result) => result.agreement[method]))]),
  ) as Record<Method, number>;
  const viberWins = results.filter((result) =>
    METHODS.slice(1).every((method) => (result.agreement.viber ?? 0) >= (result.agreement[method] ?? 0)),
  ).length;
  // Om's calendar day (Chicago), not UTC, which is already tomorrow by evening.
  const date = dayKey(new Date());

  const folder = path.join(process.cwd(), "evaluation");
  await mkdir(folder, { recursive: true });
  await writeFile(
    path.join(folder, "results.json"),
    `${JSON.stringify({ date, vibes: results.length, skipped, summary, viberWins, results }, null, 2)}\n`,
  );

  const rows = results
    .map(
      (result) =>
        `| ${result.vibe} | ${result.shownPlaylists} / ${result.heldOutPlaylists} | ${METHODS.map((method) => percent(result.agreement[method])).join(" | ")} |`,
    )
    .join("\n");
  const markdown = `# How well Viber's picks hold up

Run on ${date} with live Deezer data, by \`npm run evaluate\` (\`scripts/evaluate.ts\`).

For each vibe, the listener playlists Deezer finds are split in two. Viber builds its 12 songs from
one half, exactly as the app does. The other half is held out. A pick **agrees** if at least one
held-out playlist, made by a listener Viber never read, also has it. Held-out playlists that are
copies of one Viber read (over 80% the same songs) are dropped.

The same check is run on three baselines: Deezer's own song search for the words, the 12 most
popular songs among everything Viber read, and 12 random songs from that same pool. All four lists
are capped at two songs per artist, like the app.

## Results

Average share of the 12 songs that held-out listeners agree with, over ${results.length} vibes:

| Method | Agreement |
| --- | --- |
${METHODS.map((method) => `| ${METHOD_NAMES[method]} | ${percent(summary[method])} |`).join("\n")}

Viber matched or beat every baseline on ${viberWins} of ${results.length} vibes.${skipped.length ? ` Skipped for too few playlists to split: ${skipped.join(", ")}.` : ""}

## What this does and doesn't show

- It checks agreement with other listeners, not whether a person would enjoy the playlist.
- Popular songs are in more playlists, so "most popular" is a strong baseline, not a straw man.
- Most vibes come from Viber's Explore page, which were picked in October for having plenty of
  playlists. Three vibes taken off Explore then for weak results (golden hour, city lights, focus) are
  still included here, as are the Vibe page's examples.
- Deezer's data changes, so numbers move a little between runs. Each run is dated, and earlier
  runs are listed in [HISTORY.md](HISTORY.md).

## Per vibe

| Vibe | Playlists (Viber read / held out) | ${METHODS.map((method) => METHOD_NAMES[method]).join(" | ")} |
| --- | --- | ${METHODS.map(() => "---").join(" | ")} |
${rows}
`;
  await writeFile(path.join(folder, "README.md"), markdown);
  console.log(
    `\n${METHODS.map((method) => `${METHOD_NAMES[method]}: ${percent(summary[method])}`).join("\n")}\nViber matched or beat every baseline on ${viberWins} of ${results.length} vibes.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
