import { connection } from "next/server";
import { fetchDeezer } from "@/lib/deezer";
import { listGenres } from "@/lib/genres";

export async function GET() {
  // Always ask Deezer live; otherwise Next.js tries to build this list once at build time.
  await connection();
  try {
    return Response.json({ genres: await listGenres(fetchDeezer) });
  } catch (error) {
    console.error("Genre list failed:", error instanceof Error ? error.message : error);
    return Response.json(
      { error: "Couldn't reach the music catalogue. Wait a moment and try again." },
      { status: 502 },
    );
  }
}
