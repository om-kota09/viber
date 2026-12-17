import { after } from "next/server";
import { dayKey } from "@/lib/analytics";
import { analyticsStore } from "@/lib/analyticsStore";
import { fetchDeezer } from "@/lib/deezer";
import { readFeedback } from "@/lib/feedbackStore";
import { reccoBeatsLookup } from "@/lib/feelings";
import { buildGenrePlaylist } from "@/lib/genres";
import { requestDeclinesTracking, serverTimingHeader, startLatencyTrace } from "@/lib/latency";
import { buildVibePlaylist, validateVibe } from "@/lib/recommend";
import { buildArtistPlaylist, buildSeedPlaylist, MAX_SEEDS, parseIdList, PicksNotFoundError } from "@/lib/seeds";
import { parseTuning } from "@/lib/tune";

/**
 * Builds a playlist from a typed vibe (?vibe=...), picked songs (?seeds=1,2),
 * artists (?artists=1,2) or a genre (?genre=165), narrowed by any "Tune it"
 * settings (see parseTuning). With songs or artists, ?vibe= leans the playlist
 * toward that vibe ("like these, but make it summer").
 *
 * Every build is timed by stage (see latency.ts): the answer carries a
 * Server-Timing header, and finished playlists' timings are kept for /stats
 * unless the browser sends Global Privacy Control or Do Not Track.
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
  const trace = startLatencyTrace();
  const deezer = trace.deezer(fetchDeezer);
  const options = async () => ({
    feedback: await trace.time("votes", readFeedback),
    tuning,
    vibe: leanVibe || undefined,
    feelLookup: trace.features(reccoBeatsLookup),
  });
  let build: () => ReturnType<typeof buildVibePlaylist>;

  if (genreText !== null) {
    const genreId = Number(genreText);
    if (!Number.isInteger(genreId) || genreId <= 0) {
      return Response.json({ error: "Pick a genre from the list." }, { status: 400 });
    }
    build = async () => {
      const playlist = await buildGenrePlaylist(genreId, deezer, await options());
      if (!playlist) throw new UnknownGenreError();
      return playlist;
    };
  } else if (artistText !== null) {
    const artistIds = parseIdList(artistText);
    if (!artistIds) {
      return Response.json({ error: `Pick between 1 and ${MAX_SEEDS} artists.` }, { status: 400 });
    }
    build = async () => buildArtistPlaylist(artistIds, deezer, await options());
  } else if (seedText !== null) {
    const seedIds = parseIdList(seedText);
    if (!seedIds) {
      return Response.json({ error: `Pick between 1 and ${MAX_SEEDS} songs.` }, { status: 400 });
    }
    build = async () => buildSeedPlaylist(seedIds, deezer, await options());
  } else {
    const vibe = params.get("vibe") ?? "";
    const problem = validateVibe(vibe);
    if (problem) {
      return Response.json({ error: problem }, { status: 400 });
    }
    build = async () => buildVibePlaylist(vibe, deezer, await options());
  }

  const response = await answer(build);
  const sample = trace.finish();
  response.headers.set("Server-Timing", serverTimingHeader(sample));
  // Only finished playlists are kept: a failed one mostly times how long Deezer took to give up.
  if (response.ok && !requestDeclinesTracking(request.headers)) {
    // Kept after the answer is sent, so the visitor never waits for it.
    after(() =>
      analyticsStore.recordLatency(sample, dayKey(new Date())).catch((error: unknown) => {
        console.error("Keeping playlist timings failed:", error instanceof Error ? error.message : error);
      }),
    );
  }
  return response;
}

/** Builds the playlist, or the error a visitor should see. */
async function answer(build: () => ReturnType<typeof buildVibePlaylist>): Promise<Response> {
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
