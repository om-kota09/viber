import { isVote, type Vote } from "@/lib/feedback";
import { recordVote } from "@/lib/feedbackStore";
import { addressOf, visitorId, voteRateLimiter } from "@/lib/rateLimit";

const MAX_ARTIST_LENGTH = 200;

function asVoteOrNull(value: unknown): Vote | null | undefined {
  if (value === null) return null;
  return isVote(value) ? value : undefined;
}

export async function POST(request: Request) {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return Response.json({ error: "Send the vote as JSON." }, { status: 400 });
  }
  // Valid JSON can still be null, which can't be read as a vote (and used to crash the route).
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return Response.json({ error: "That vote didn't make sense." }, { status: 400 });
  }
  const body = parsed as Record<string, unknown>;

  const { trackId, artist } = body;
  const from = asVoteOrNull(body.from);
  const to = asVoteOrNull(body.to);
  const validTrack = typeof trackId === "number" && Number.isInteger(trackId) && trackId > 0;
  const validArtist =
    typeof artist === "string" && artist.trim().length > 0 && artist.length <= MAX_ARTIST_LENGTH;
  if (!validTrack || !validArtist || from === undefined || to === undefined || from === to) {
    return Response.json({ error: "That vote didn't make sense." }, { status: 400 });
  }

  if (!(await voteRateLimiter.allow(visitorId(addressOf(request))))) {
    return Response.json({ error: "You're voting very fast. Wait a minute and try again." }, { status: 429 });
  }

  try {
    await recordVote(trackId, artist, from, to);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Saving vote failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't save your vote. Try again." }, { status: 500 });
  }
}
