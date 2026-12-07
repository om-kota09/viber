import { fetchDeezer, MAX_SEARCH_QUERY_LENGTH, searchArtists } from "@/lib/deezer";

export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (query.length === 0 || query.length > MAX_SEARCH_QUERY_LENGTH) {
    return Response.json(
      { error: `Type an artist's name (up to ${MAX_SEARCH_QUERY_LENGTH} characters).` },
      { status: 400 },
    );
  }

  try {
    return Response.json({ artists: await searchArtists(query, fetchDeezer) });
  } catch (error) {
    console.error("Artist search failed:", error instanceof Error ? error.message : error);
    return Response.json(
      { error: "Couldn't reach the music catalogue. Wait a moment and try again." },
      { status: 502 },
    );
  }
}
