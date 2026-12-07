import { fetchDeezer, freshPreview } from "@/lib/deezer";

/** A fresh 30-second preview link for a song (?id=123), since Deezer's expire after 15 minutes. */
export async function GET(request: Request) {
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return Response.json({ error: "That song id isn't valid." }, { status: 400 });
  }
  try {
    return Response.json({ previewUrl: await freshPreview(id, fetchDeezer) });
  } catch (error) {
    console.error("Preview refresh failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't reach the music catalogue. Try again." }, { status: 502 });
  }
}
