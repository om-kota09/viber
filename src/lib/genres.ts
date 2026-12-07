// Builds a playlist for a music genre from two signals: the songs on Deezer's
// chart for that genre (what's popular in it right now) and listener playlists
// named after the genre (what people file under it). Songs backed by both rank
// highest.

import { deezerList, type DeezerFetch, type DeezerTrack } from "./deezer";
import {
  evidenceForTuning,
  pickTracks,
  songKey,
  type BuildOptions,
  type Candidate,
  type PlaylistEvidence,
  type VibePlaylist,
} from "./recommend";

export interface Genre {
  id: number;
  name: string;
  artworkUrl: string | null;
}

const CHART_LENGTH = 100;
/** Deezer's catch-all "All" genre, which isn't a genre to pick. */
const ALL_GENRES_ID = 0;

/** Some genre names make poor playlist searches; these read the way listeners name playlists. */
const SEARCH_TERMS: Record<string, string> = {
  "Rap/Hip Hop": "hip hop",
  "Films/Games": "soundtrack",
  "Soul & Funk": "soul funk",
};

export function genreSearchTerm(name: string): string {
  return SEARCH_TERMS[name] ?? name;
}

export async function listGenres(deezer: DeezerFetch): Promise<Genre[]> {
  const genres = await deezerList<{ id: number; name: string; picture_medium?: string }>(deezer, "/genre");
  return genres
    .filter((genre) => genre.id !== ALL_GENRES_ID)
    .map((genre) => ({ id: genre.id, name: genre.name, artworkUrl: genre.picture_medium ?? null }));
}

function reasonFor(onChart: boolean, playlistHits: number, name: string, searchTerm: string): string {
  const parts: string[] = [];
  if (onChart) parts.push(`On Deezer's ${name} chart`);
  if (playlistHits === 1) parts.push(`one listener filed it under “${searchTerm}”`);
  if (playlistHits > 1) parts.push(`${playlistHits} listeners filed it under “${searchTerm}”`);
  const sentence = parts.join("; ");
  return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`;
}

/** Returns null when `genreId` isn't one of Deezer's genres. */
export async function buildGenrePlaylist(
  genreId: number,
  deezer: DeezerFetch,
  options: BuildOptions = {},
): Promise<VibePlaylist | null> {
  const genre = (await listGenres(deezer)).find((candidate) => candidate.id === genreId);
  if (!genre) return null;

  // The chart failing to load still leaves the listener playlists, and the other way round.
  const [{ searched: searchTerm, loadedCount, tally }, chart] = await Promise.all([
    evidenceForTuning(genreSearchTerm(genre.name), deezer, options.tuning).catch(() => ({
      searched: genreSearchTerm(genre.name),
      loadedCount: 0,
      tally: new Map() as PlaylistEvidence["tally"],
    })),
    deezerList<DeezerTrack>(deezer, `/chart/${genre.id}/tracks?limit=${CHART_LENGTH}`).catch(() => []),
  ]);

  const chartKeys = new Set<string>();
  for (const track of chart) {
    if (track.readable === false) continue;
    const key = songKey(track);
    chartKeys.add(key);
    const entry = tally.get(key);
    if (entry) {
      entry.hits += 1;
      entry.evidence += 1;
    } else {
      tally.set(key, { track, hits: 1, evidence: 1, sources: [] });
    }
  }

  const candidates: Candidate[] = [...tally].map(([key, entry]) => {
    const onChart = chartKeys.has(key);
    return { ...entry, reason: reasonFor(onChart, entry.hits - (onChart ? 1 : 0), genre.name, searchTerm) };
  });

  const sources = [
    loadedCount === 1 ? "1 listener playlist" : `${loadedCount} listener playlists`,
    ...(chart.length > 0 ? [`the ${genre.name} chart`] : []),
  ];
  return {
    vibe: genre.name,
    // The chart counts too, so Tune it leaving none of its songs is blamed on the settings.
    sourcePlaylistCount: loadedCount + (chart.length > 0 ? 1 : 0),
    basedOn: sources.join(" + "),
    ...(await pickTracks(candidates, deezer, options)),
  };
}
