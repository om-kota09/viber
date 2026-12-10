import { fetchDeezer } from "@/lib/deezer";
import { ENERGY_LOOKUP_LIMIT, energiesFor } from "@/lib/feelings";

/**
 * How energetic each song is (?ids=1,2,3, Deezer song ids), as { energies: { "1": 0.42, … } },
 * for ordering a playlist from calm to energetic or back. Songs that couldn't be measured are
 * left out of the answer.
 */
export async function GET(request: Request) {
  const text = new URL(request.url).searchParams.get("ids") ?? "";
  const ids = text.split(",").map(Number);
  if (!text || ids.length > ENERGY_LOOKUP_LIMIT || ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
    return Response.json(
      { error: `Send between 1 and ${ENERGY_LOOKUP_LIMIT} song ids, separated by commas.` },
      { status: 400 },
    );
  }
  try {
    const energies = await energiesFor(ids, fetchDeezer);
    return Response.json({ energies: Object.fromEntries(energies) });
  } catch (error) {
    console.error("Energy lookup failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't check how these songs sound right now. Try again in a minute." }, { status: 502 });
  }
}
