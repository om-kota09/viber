// Builds a playlist for a vibe from real songs on Deezer.
//
// Deezer has no "songs that feel like X" endpoint, but thousands of listeners
// have made playlists with names like "late night drive" or "rainy sunday".
// We search those playlists by the vibe text, then rank each song by how many
// of the matching playlists include it: a song that many people independently
// filed under the same feeling is a strong fit for it. Playlists named for the
// whole vibe count more than ones matching a single word. Everyone's likes and
// dislikes then move songs up or down (see feedback.ts), and the 12 shown are
// picked so they don't all sound alike (see diversify.ts).

import { deezerList, searchWords, type DeezerFetch, type DeezerList, type DeezerTrack } from "./deezer";
import { diversify, songSimilarity, type SongTraits } from "./diversify";
import { emptyFeedback, feedbackBoost, type FeedbackTotals } from "./feedback";
import { applyFeeling, fillMissingIsrcs, reccoBeatsLookup, type Feeling, type FeelLookup } from "./feelings";
import { applyMix, applyTuning, decadeLabel, isTuned, knownAlbumYear, NO_TUNING, type Tuning } from "./tune";
import { shortPhraseSearches, shorterSearches } from "./vibeSearch";

export type { DeezerFetch };

export const MAX_VIBE_LENGTH = 200;
export const PLAYLIST_LENGTH = 12;
/**
 * Extra songs sent along, best first, so "Add more songs", Trash and Redo can
 * use them without a new search. Enough for four rounds of 10 more plus swaps.
 */
const RESERVE_LENGTH = 48;
const SOURCE_PLAYLIST_COUNT = 15;
const TRACKS_PER_SOURCE = 100;
const MAX_TRACKS_PER_ARTIST = 2;
/**
 * Each matching playlist a song is in leaves this share of doubt that it fits,
 * so one playlist gives 50%, two give 75% and three give 88%.
 */
const DOUBT_PER_PLAYLIST = 0.5;
/** A playlist whose name matches none of the vibe's words still counts this much. */
const MIN_PLAYLIST_WEIGHT = 0.5;
/** Playlists sharing more than this share of all their songs are treated as copies of each other. */
const MAX_PLAYLIST_OVERLAP = 0.8;

export type FitLabel = "Strong fit" | "Good fit" | "Exploratory pick";

/** A listener playlist a song was found in, to show (and link to) as evidence. */
export interface SourcePlaylist {
  id: number;
  title: string;
  /** How many songs the playlist has on Deezer. */
  trackCount: number;
}

/**
 * One source a vibe or genre playlist was built from, for "Why these songs?"'s grid: a listener
 * playlist, or a genre's Deezer chart (`chart`, which has no page to link to). `weight` is "full"
 * when the playlist is named for the whole vibe, so it counts fully toward the fit score.
 */
export interface EvidenceSource extends SourcePlaylist {
  weight: "full" | "partial";
  chart?: true;
}

/** How many of a song's listener playlists are kept to show; the rest are counted in playlistHits. */
export const MAX_SOURCES_SHOWN = 3;

export interface RecommendedTrack {
  id: number;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string | null;
  previewUrl: string | null;
  deezerUrl: string;
  /** The standard song code when Deezer gave one, so "make it build" needn't ask Deezer for it again. */
  isrc?: string;
  durationSeconds: number;
  explicit: boolean;
  /** How many independent sources (listener playlists, or songs picked) point to this song. */
  playlistHits: number;
  /** How confident we are the song fits the vibe, from 0 to 1 (see fitScoreFor). */
  fitScore: number;
  fitLabel: FitLabel;
  reason: string;
  /** A few of the listener playlists it was found in, most relevant first (none for picks or charts). */
  sourcePlaylists?: SourcePlaylist[];
  /**
   * Vibe and genre playlists: which of the playlist's evidenceSources the song is in, one bit per
   * source (bit 0 is the first). Shown only; the fit score comes from evidence, not from this.
   */
  sourceBits?: number;
  /** Its place before this browser's likes reordered the playlist (see tuneToTaste). */
  tasteRank?: number;
  /** True when it moved up, or swapped in, because this listener liked songs by its artist. */
  likedArtistLift?: boolean;
}

export interface VibePlaylist {
  /** The playlist's title: the vibe typed, or the songs it started from. */
  vibe: string;
  /** How many sources songs came from (listener playlists, picks, a chart); 0 means none had songs to tune. */
  sourcePlaylistCount: number;
  /** What the picks are based on, shown under the title, e.g. "15 listener playlists". */
  basedOn: string;
  /** Vibe and genre playlists: the sources counted in sourcePlaylistCount, in the order of sourceBits. */
  evidenceSources?: EvidenceSource[];
  /** Vibe and genre playlists: listener playlists left out as near-copies of ones already read. */
  skippedCopies?: number;
  tracks: RecommendedTrack[];
  /** Next-best songs, in order, for replacing trashed or redone ones. */
  reserve: RecommendedTrack[];
  /** Whether "Tune it" settings narrowed the songs (so an empty playlist can say why). */
  tuned: boolean;
  /** True when a feeling was asked for but couldn't be looked up, so the songs weren't leaned toward it. */
  feelingUnchecked?: boolean;
  /** When nothing matched the typed vibe: the shorter version of it the songs were found for. */
  searchedInstead?: string;
  /** The feeling the songs were leaned toward, so the playlist can say so. */
  feeling?: Feeling;
  /** How many songs this listener had disliked were left out (added in their browser). */
  leftOutDisliked?: number;
  /** How many songs moved up because this listener liked their artists (added in their browser). */
  tunedToTaste?: number;
}

/**
 * Takes out songs this listener disliked or trashed before (their votes live
 * in their own browser), refilling from the reserve so the playlist keeps its
 * length. The refills go at the end, as they ranked lower.
 */
export function leaveOutDisliked(playlist: VibePlaylist, disliked: ReadonlySet<number>): VibePlaylist {
  const kept = playlist.tracks.filter((track) => !disliked.has(track.id));
  const reserve = playlist.reserve.filter((track) => !disliked.has(track.id));
  const leftOut = playlist.tracks.length - kept.length;
  const tracks = [...kept, ...reserve.slice(0, leftOut)];
  // Nothing changed, or nothing would be left: an empty playlist would wrongly say none were found.
  if ((leftOut === 0 && reserve.length === playlist.reserve.length) || tracks.length === 0) return playlist;
  return {
    ...playlist,
    tracks,
    reserve: reserve.slice(leftOut),
    leftOutDisliked: leftOut,
  };
}

/** What every playlist builder needs besides its own input. */
export interface BuildOptions {
  feedback?: FeedbackTotals;
  tuning?: Tuning;
  /** For songs and artists: a vibe to lean toward ("like these, but make it summer"). */
  vibe?: string;
  /** Where song feelings come from (ReccoBeats; replaced in tests). */
  feelLookup?: FeelLookup;
}

interface DeezerPlaylistSummary {
  id: number;
  title: string;
  nb_tracks: number;
}

/** Trims the vibe and checks it is usable; returns an error message, or null when valid. */
export function validateVibe(vibe: string): string | null {
  const trimmed = vibe.trim();
  if (trimmed.length === 0) {
    return "Describe a vibe first, like “late night drive” or “rainy sunday morning”.";
  }
  if (trimmed.length > MAX_VIBE_LENGTH) {
    return `Keep the vibe under ${MAX_VIBE_LENGTH} characters.`;
  }
  return null;
}

/**
 * Turns playlist evidence into a fit score. Being in one listener playlist named
 * for the vibe is already good evidence, and each more playlist removes most of
 * the remaining doubt, so the score climbs fast and never quite reaches 100%.
 */
export function fitScoreFor(evidence: number): number {
  return 1 - DOUBT_PER_PLAYLIST ** evidence;
}

export function fitLabelFor(fitScore: number): FitLabel {
  if (fitScore >= 0.85) return "Strong fit";
  if (fitScore >= 0.65) return "Good fit";
  return "Exploratory pick";
}

function words(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** How much a playlist counts as evidence: 1 when its name has every word of the vibe, less for partial matches. */
export function playlistWeight(playlistTitle: string, vibe: string): number {
  const vibeWords = new Set(words(vibe));
  if (vibeWords.size === 0) return 1;
  const titleWords = new Set(words(playlistTitle));
  const matched = [...vibeWords].filter((word) => titleWords.has(word)).length;
  return MIN_PLAYLIST_WEIGHT + (1 - MIN_PLAYLIST_WEIGHT) * (matched / vibeWords.size);
}

function reasonFor(hits: number, total: number, vibe: string): string {
  if (total === 1) {
    return `Only one listener playlist matched “${vibe}”, so this is a guess. Try wording the vibe differently.`;
  }
  if (hits === 1) {
    return `One listener filed this under “${vibe}”, a less obvious pick.`;
  }
  return `${hits} different listeners filed this under “${vibe}”.`;
}

/** Songs both playlists have, as a share of all the songs in either one. */
function overlap(a: Map<string, unknown>, b: Map<string, unknown>): number {
  let shared = 0;
  for (const key of a.keys()) if (b.has(key)) shared += 1;
  return shared / (a.size + b.size - shared);
}

/** Treats "Song (Remastered)" and "song" by the same artist as one song. */
export function songKey(track: DeezerTrack): string {
  const title = track.title.toLowerCase().replace(/\s*[([].*?[)\]]/g, "").trim();
  return `${track.artist.name.toLowerCase()}::${title}`;
}

export async function buildVibePlaylist(
  vibe: string,
  deezer: DeezerFetch,
  options: BuildOptions = {},
): Promise<VibePlaylist> {
  const query = vibe.trim();
  const {
    searched,
    loadedCount,
    tally,
    sources,
    skippedCopies,
    shorter: searchedInstead,
  } = await evidenceOrShorter(query, deezer, options.tuning);

  const candidates = [...tally.values()].map((entry) => ({
    ...entry,
    reason: reasonFor(entry.hits, loadedCount, searched),
  }));

  return {
    vibe: query,
    sourcePlaylistCount: loadedCount,
    basedOn: loadedCount === 1 ? "1 listener playlist" : `${loadedCount} listener playlists`,
    evidenceSources: sources,
    skippedCopies,
    ...(searchedInstead ? { searchedInstead } : {}),
    ...(await pickTracks(candidates, deezer, options)),
  };
}

/**
 * Evidence for a vibe (see evidenceForTuning). Long or chatty vibes often match nothing, so then
 * a shorter version of the words is searched instead, named in `shorter`.
 */
export async function evidenceOrShorter(
  query: string,
  deezer: DeezerFetch,
  tuning: Tuning = NO_TUNING,
): Promise<PlaylistEvidence & { searched: string; shorter?: string }> {
  const found = await evidenceForTuning(query, deezer, tuning);
  if (found.loadedCount > 0) return found;
  const shorter = await findShorterVibe(query, deezer);
  if (!shorter) return found;
  const shorterFound = await evidenceForTuning(shorter, deezer, tuning);
  return shorterFound.loadedCount > 0 ? { ...shorterFound, shorter } : found;
}

/** A shorter version is used as soon as this many listener playlists match it. */
const MIN_SHORTER_PLAYLISTS = 3;

/**
 * The shorter version of a vibe to search for when the vibe itself matched nothing: the first
 * with a few matching listener playlists, or else the one with the most. Null when none match.
 */
export async function findShorterVibe(vibe: string, deezer: DeezerFetch): Promise<string | null> {
  const searches = shorterSearches(vibe);
  const found = await firstMatching(searches, deezer);
  if (found) return found;
  // Nothing at all: a long vibe's searches all went on long versions, so try short phrases of it.
  return firstMatching(shortPhraseSearches(vibe, searches), deezer);
}

/** The first search with a few listener playlists, or else the one with the most; null when none match. */
async function firstMatching(searches: string[], deezer: DeezerFetch): Promise<string | null> {
  // All at once (a few one-request searches stay well under Deezer's limit), then judged in order.
  const counts = await Promise.all(
    searches.map((search) =>
      usablePlaylists(search, deezer).then(
        (playlists) => playlists.length,
        () => 0,
      ),
    ),
  );
  let best: { search: string; count: number } | null = null;
  for (const [index, search] of searches.entries()) {
    const count = counts[index];
    if (count >= MIN_SHORTER_PLAYLISTS) return search;
    if (count > 0 && (!best || count > best.count)) best = { search, count };
  }
  return best?.search ?? null;
}

/** Fewer listener playlists than this for "vibe + decade or genre" means trying something else. */
const MIN_DECADE_PLAYLISTS = 3;
/** How many "vibe + decade or genre" searches to try, counting the whole vibe and shorter ones. */
const MAX_NARROWED_SEARCHES = 4;

/**
 * With a decade or a genre chosen, listener playlists named for it ("late night drive 80s",
 * "late night drive rock") find far more songs from it than filtering the plain search. Rare
 * pairs have no such playlists, so shorter versions of the vibe get the same words ("rainy
 * jazz"), and if none of those has enough either, it falls back to the plain search.
 */
export async function evidenceForTuning(
  query: string,
  deezer: DeezerFetch,
  tuning: Tuning = NO_TUNING,
): Promise<PlaylistEvidence & { searched: string }> {
  const genreName = tuning.onlyGenreId !== null ? await genreNameFor(tuning.onlyGenreId, deezer) : null;
  const extras = [tuning.decade !== null ? decadeLabel(tuning.decade) : null, genreName].filter(
    (word): word is string => word !== null,
  );
  if (extras.length > 0) {
    const searches = [query, ...shorterSearches(query)]
      .slice(0, MAX_NARROWED_SEARCHES)
      .map((vibe) => `${vibe} ${extras.join(" ")}`);
    // The whole vibe usually has enough, so it goes first on its own; the shorter versions are
    // searched all at once only when it doesn't, and the first in order with enough is read.
    const search = (searched: string) => usablePlaylists(searched, deezer).catch(() => []);
    const first = await search(searches[0]);
    const found =
      first.length >= MIN_DECADE_PLAYLISTS ? [first] : [first, ...(await Promise.all(searches.slice(1).map(search)))];
    for (const [index, searched] of searches.entries()) {
      // Not searched when the whole vibe was enough (then too many of its playlists failed to load).
      const playlists = found[index] ?? [];
      if (playlists.length >= MIN_DECADE_PLAYLISTS) {
        const narrowed = await listenerPlaylistEvidence(searched, deezer, playlists);
        if (narrowed.loadedCount >= MIN_DECADE_PLAYLISTS) return { ...narrowed, searched };
      }
    }
  }
  return { ...(await listenerPlaylistEvidence(query, deezer)), searched: query };
}

/** A genre's name as people write it in playlist names ("rock", "hip hop"), or null if unknown. */
async function genreNameFor(genreId: number, deezer: DeezerFetch): Promise<string | null> {
  try {
    const genres = await deezerList<{ id: number; name: string }>(deezer, "/genre");
    const genre = genres.find(({ id }) => id === genreId);
    return genre ? genre.name.split("/")[0].toLowerCase() : null;
  } catch {
    return null;
  }
}

/** Each song found in listener playlists for a search, keyed by songKey. */
export interface PlaylistEvidence {
  /** How many independent listener playlists were read. */
  loadedCount: number;
  /** `bits`: which of `sources` the song is in (see RecommendedTrack.sourceBits). */
  tally: Map<string, { track: DeezerTrack; hits: number; evidence: number; sources: SourcePlaylist[]; bits: number }>;
  /** The independent listener playlists read, loadedCount of them, in the order of the bits. */
  sources: EvidenceSource[];
  /** Playlists skipped as near-copies of earlier ones. */
  skippedCopies: number;
}

/** No listener playlists read, for when the search fails. */
export function noEvidence(): PlaylistEvidence {
  return { loadedCount: 0, tally: new Map(), sources: [], skippedCopies: 0 };
}

/** Listener playlists whose names match `query` and that are worth reading, best first. */
async function usablePlaylists(query: string, deezer: DeezerFetch): Promise<DeezerPlaylistSummary[]> {
  const words = searchWords(query);
  if (!words) return [];
  const search = (await deezer(
    `/search/playlist?q=${encodeURIComponent(words)}&limit=25`,
  )) as DeezerList<DeezerPlaylistSummary>;
  if (search.error) {
    throw new Error(`Deezer search failed: ${search.error.message ?? "unknown error"}`);
  }
  // Tiny playlists say little and huge ones are usually catch-all dumps.
  return (search.data ?? [])
    .filter((playlist) => playlist.nb_tracks >= 8 && playlist.nb_tracks <= 1000)
    .slice(0, SOURCE_PLAYLIST_COUNT);
}

/** Reads listener playlists whose names match `query` and counts how many include each song. */
export async function listenerPlaylistEvidence(
  query: string,
  deezer: DeezerFetch,
  found?: DeezerPlaylistSummary[],
): Promise<PlaylistEvidence> {
  // `found`: the search's playlists when the caller already has them, so it isn't searched twice.
  const sources = found ?? (await usablePlaylists(query, deezer));

  // One playlist failing to load should not sink the whole result.
  let failedLoads = 0;
  const trackLists = await Promise.all(
    sources.map(async (playlist) => {
      try {
        const page = (await deezer(
          `/playlist/${playlist.id}/tracks?limit=${TRACKS_PER_SOURCE}`,
        )) as DeezerList<DeezerTrack>;
        if (page.error) failedLoads++;
        return page.data ?? [];
      } catch {
        failedLoads++;
        return [];
      }
    }),
  );
  // Every one failing means Deezer is down or refusing, not that nobody made such a playlist:
  // say so, instead of an empty playlist that blames the words.
  if (sources.length > 0 && failedLoads === sources.length) {
    throw new Error(`Deezer couldn't load any of the ${sources.length} listener playlists for "${query}"`);
  }
  // Copies of one playlist (people re-save or duplicate them) are one person's
  // opinion, so a playlist that is nearly the same as an earlier one is skipped.
  const independent: { weight: number; songs: Map<string, DeezerTrack>; source: SourcePlaylist }[] = [];
  let skippedCopies = 0;
  for (const [index, tracks] of trackLists.entries()) {
    const songs = new Map<string, DeezerTrack>();
    for (const track of tracks) {
      if (track.readable === false) continue;
      const key = songKey(track);
      if (!songs.has(key)) songs.set(key, track);
    }
    if (songs.size === 0) continue;
    if (independent.some((earlier) => overlap(earlier.songs, songs) > MAX_PLAYLIST_OVERLAP)) {
      skippedCopies += 1;
      continue;
    }
    const { id, title, nb_tracks: trackCount } = sources[index];
    independent.push({ weight: playlistWeight(title, query), songs, source: { id, title, trackCount } });
  }
  const loadedCount = independent.length;

  const tally: PlaylistEvidence["tally"] = new Map();
  for (const [index, { weight, songs, source }] of independent.entries()) {
    const bit = 1 << index;
    for (const [key, track] of songs) {
      const entry = tally.get(key);
      if (entry) {
        entry.hits += 1;
        entry.evidence += weight;
        entry.bits |= bit;
        if (entry.sources.length < MAX_SOURCES_SHOWN) entry.sources.push(source);
      } else {
        tally.set(key, { track, hits: 1, evidence: weight, sources: [source], bits: bit });
      }
    }
  }

  return {
    loadedCount,
    tally,
    sources: independent.map(({ weight, source }) => ({ ...source, weight: weight === 1 ? "full" : "partial" })),
    skippedCopies,
  };
}

/** A song that might go in a playlist, with how much evidence says it fits. */
export interface Candidate {
  track: DeezerTrack;
  /** How many independent sources (playlists, or songs picked) point to this song. */
  hits: number;
  /** Those sources added up by how much each counts; turned into the fit score. */
  evidence: number;
  reason: string;
  /** Listener playlists it was found in, to show as evidence. */
  sources?: SourcePlaylist[];
  /** Which of the playlist's evidenceSources it is in (see RecommendedTrack.sourceBits). */
  bits?: number;
  /** Overrides evidence for ordering only (used to alternate between picked songs). */
  priority?: number;
}

/**
 * Ranks candidates by evidence, nudged by everyone's votes, keeps at most
 * MAX_TRACKS_PER_ARTIST per artist, narrows them by any "Tune it" settings, and
 * returns PLAYLIST_LENGTH songs picked for fit and variety (see diversify.ts)
 * plus the next-best as backups.
 */
export async function pickTracks(
  candidates: Candidate[],
  deezer: DeezerFetch,
  { feedback = emptyFeedback(), tuning = NO_TUNING, feelLookup = reccoBeatsLookup }: BuildOptions = {},
): Promise<Pick<VibePlaylist, "tracks" | "reserve" | "tuned" | "feelingUnchecked" | "feeling">> {
  // Among ties, the more widely played song first.
  const ranked = candidates
    .map((candidate) => ({
      ...candidate,
      score:
        (candidate.priority ?? candidate.evidence) +
        feedbackBoost(feedback, candidate.track.id, candidate.track.artist.name),
    }))
    .sort((a, b) => b.score - a.score || b.track.rank - a.track.rank);

  const perArtist = new Map<string, number>();
  const varied = ranked.filter(({ track }) => {
    const artistCount = perArtist.get(track.artist.name) ?? 0;
    perArtist.set(track.artist.name, artistCount + 1);
    return artistCount < MAX_TRACKS_PER_ARTIST;
  });
  const wanted = PLAYLIST_LENGTH + RESERVE_LENGTH;
  const mixed = applyMix(varied, tuning.mix);
  const measurable = tuning.feeling === null ? mixed : await fillMissingIsrcs(mixed, deezer);
  const felt = await applyFeeling(measurable, tuning.feeling, feelLookup);
  const tuned = await applyTuning(felt.songs, tuning, deezer, wanted);

  // Songs and artists playlists set `priority` to take turns between the picks on purpose, which
  // isn't a fit to weigh against variety, so their order is kept as it is.
  const shortlist = tuned.slice(0, wanted);
  const traitsOf = ({ track }: { track: DeezerTrack }): SongTraits => ({
    artist: track.artist.name,
    album: track.album.title,
    albumId: track.album.id,
    feel: track.isrc ? felt.feels?.get(track.isrc) : undefined,
    year: knownAlbumYear(track.album.id),
  });
  const chosen = candidates.some((candidate) => candidate.priority !== undefined)
    ? shortlist
    : diversify(
        shortlist.map((song) => ({ song, traits: traitsOf(song) })),
        PLAYLIST_LENGTH,
        // The fit votes would give it, on the same 0-to-1 scale as how alike two songs are.
        ({ song }) => fitScoreFor(Math.max(0, song.score)),
        (a, b) => songSimilarity(a.traits, b.traits),
      ).map(({ song }) => song);

  const picks: RecommendedTrack[] = [];
  for (const { track, hits, evidence, reason, sources, bits } of chosen) {
    const fitScore = fitScoreFor(evidence);
    picks.push({
      id: track.id,
      title: track.title,
      artist: track.artist.name,
      album: track.album.title,
      artworkUrl: track.album.cover_medium ?? null,
      previewUrl: track.preview || null,
      deezerUrl: track.link,
      ...(track.isrc ? { isrc: track.isrc } : {}),
      durationSeconds: track.duration,
      explicit: track.explicit_lyrics ?? false,
      playlistHits: hits,
      fitScore,
      fitLabel: fitLabelFor(fitScore),
      reason,
      ...(sources?.length ? { sourcePlaylists: sources } : {}),
      ...(bits !== undefined ? { sourceBits: bits } : {}),
    });
  }

  return {
    tracks: picks.slice(0, PLAYLIST_LENGTH),
    reserve: picks.slice(PLAYLIST_LENGTH),
    tuned: isTuned(tuning),
    ...(felt.checked ? {} : { feelingUnchecked: true }),
    ...(felt.checked && tuning.feeling !== null ? { feeling: tuning.feeling } : {}),
  };
}
