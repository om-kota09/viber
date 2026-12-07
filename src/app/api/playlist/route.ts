import { fetchDeezer } from "@/lib/deezer";
import { readFeedback } from "@/lib/feedbackStore";
import { buildGenrePlaylist } from "@/lib/genres";
import { buildVibePlaylist, validateVibe } from "@/lib/recommend";
import { buildArtistPlaylist, buildSeedPlaylist, MAX_SEEDS, parseIdList, PicksNotFoundError } from "@/lib/seeds";
import { parseTuning } from "@/lib/tune";

/**
 * Builds a playlist from a typed vibe (?vibe=...), picked songs (?seeds=1,2),
 * artists (?artists=1,2) or a genre (?genre=165), narrowed by any "Tune it"
 * settings (see parseTuning). With songs or artists, ?vibe= leans the playlist
 * toward that vibe ("like these, but make it summer").
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const seedText = params.get("seeds");
  const artistText = params.get("artists");
  const genreText = params.get("genre");
  const tuning = parseTuning(params);
  if (typeof tuning === "string") {
    return Response.json({ error: tuning }, { status: 400 });
  }
  // Only songs and artists combine with a vibe; on its own, ?vibe= is the whole request.
  const leanVibe = seedText !== null || artistText !== null ? (params.get("vibe")?.trim() ?? "") : "";
  if (leanVibe) {
    const problem = validateVibe(leanVibe);
    if (problem) return Response.json({ error: problem }, { status: 400 });
  }
  const options = async () => ({ feedback: await readFeedback(), tuning, vibe: leanVibe || undefined });
  let build: () => ReturnType<typeof buildVibePlaylist>;

  if (genreText !== null) {
    const genreId = Number(genreText);
    if (!Number.isInteger(genreId) || genreId <= 0) {
      return Response.json({ error: "Pick a genre from the list." }, { status: 400 });
    }
    build = async () => {
      const playlist = await buildGenrePlaylist(genreId, fetchDeezer, await options());
      if (!playlist) throw new UnknownGenreError();
      return playlist;
    };
  } else if (artistText !== null) {
    const artistIds = parseIdList(artistText);
    if (!artistIds) {
      return Response.json({ error: `Pick between 1 and ${MAX_SEEDS} artists.` }, { status: 400 });
    }
    build = async () => buildArtistPlaylist(artistIds, fetchDeezer, await options());
  } else if (seedText !== null) {
    const seedIds = parseIdList(seedText);
    if (!seedIds) {
      return Response.json({ error: `Pick between 1 and ${MAX_SEEDS} songs.` }, { status: 400 });
    }
    build = async () => buildSeedPlaylist(seedIds, fetchDeezer, await options());
  } else {
    const vibe = params.get("vibe") ?? "";
    const problem = validateVibe(vibe);
    if (problem) {
      return Response.json({ error: problem }, { status: 400 });
    }
    build = async () => buildVibePlaylist(vibe, fetchDeezer, await options());
  }

  try {
    return Response.json(await build());
  } catch (error) {
    if (error instanceof UnknownGenreError) {
      return Response.json({ error: "That genre isn't on Deezer. Pick one from the list." }, { status: 404 });
    }
    if (error instanceof PicksNotFoundError) {
      return Response.json({ error: error.message }, { status: 404 });
    }
    console.error("Playlist build failed:", error instanceof Error ? error.message : error);
    return Response.json(
      { error: "Couldn't reach the music catalogue. Wait a moment and try again." },
      { status: 502 },
    );
  }
}

class UnknownGenreError extends Error {}
