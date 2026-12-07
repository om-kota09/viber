// Likes and dislikes shared by everyone who uses VooBer.
//
// Each vote is counted against the song and, more weakly, against its artist,
// so liking one song also nudges up that artist's other songs. The boost is
// added to a song's playlist hits when ranking; it never changes the fit score.

export type Vote = "like" | "dislike";

export interface Tally {
  likes: number;
  dislikes: number;
}

export interface FeedbackTotals {
  songs: Record<string, Tally>;
  artists: Record<string, Tally>;
}

const SONG_WEIGHT = 1;
const ARTIST_WEIGHT = 0.25;
/** Caps how far votes can move a song, so a handful of clicks can't bury or crown it. */
const MAX_NET_VOTES = 3;

export function emptyFeedback(): FeedbackTotals {
  return { songs: {}, artists: {} };
}

export function artistKey(artist: string): string {
  return artist.trim().toLowerCase();
}

function adjust(tallies: Record<string, Tally>, key: string, vote: Vote, change: 1 | -1) {
  const tally = tallies[key] ?? { likes: 0, dislikes: 0 };
  const field = vote === "like" ? "likes" : "dislikes";
  tallies[key] = { ...tally, [field]: Math.max(0, tally[field] + change) };
}

/** Moves one listener's vote on a song from `from` to `to` (null means no vote). */
export function applyVote(
  totals: FeedbackTotals,
  trackId: number,
  artist: string,
  from: Vote | null,
  to: Vote | null,
): FeedbackTotals {
  const next: FeedbackTotals = { songs: { ...totals.songs }, artists: { ...totals.artists } };
  const songKey = String(trackId);
  const artistName = artistKey(artist);
  if (from) {
    adjust(next.songs, songKey, from, -1);
    adjust(next.artists, artistName, from, -1);
  }
  if (to) {
    adjust(next.songs, songKey, to, 1);
    adjust(next.artists, artistName, to, 1);
  }
  return next;
}

function net(tally: Tally | undefined): number {
  if (!tally) return 0;
  const difference = tally.likes - tally.dislikes;
  return Math.max(-MAX_NET_VOTES, Math.min(MAX_NET_VOTES, difference));
}

/** How many playlist hits a song gains (or loses) from everyone's votes. */
export function feedbackBoost(totals: FeedbackTotals, trackId: number, artist: string): number {
  return (
    SONG_WEIGHT * net(totals.songs[String(trackId)]) +
    ARTIST_WEIGHT * net(totals.artists[artistKey(artist)])
  );
}

export function isVote(value: unknown): value is Vote {
  return value === "like" || value === "dislike";
}
