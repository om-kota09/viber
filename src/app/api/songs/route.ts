import { fetchDeezer, MAX_SEARCH_QUERY_LENGTH, searchSongs } from "@/lib/deezer";

export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (query.length === 0 || query.length > MAX_SEARCH_QUERY_LENGTH) {
    return Response.json(
      { error: `Type a song or artist (up to ${MAX_SEARCH_QUERY_LENGTH} characters).` },
      { status: 400 },
    );
  }

  try {
    return Response.json({ songs: await searchSongs(query, fetchDeezer) });
  } catch (error) {
    console.error("Song search failed:", error instanceof Error ? error.message : error);
    return Response.json(
      { error: "Couldn't reach the music catalogue. Wait a moment and try again." },
      { status: 502 },
    );
  }
}
