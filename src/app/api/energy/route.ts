import { fetchDeezer } from "@/lib/deezer";
import { ENERGY_LOOKUP_LIMIT, soundsFor } from "@/lib/feelings";

/**
 * How energetic each song is and its tempo (?ids=1,2,3, Deezer song ids), as
 * { energies: { "1": 0.42, … }, tempos: { "1": 128, … } }, for ordering a playlist from calm to
 * energetic or matching a running pace. Songs that couldn't be measured are left out.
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
    const sounds = [...(await soundsFor(ids, fetchDeezer))];
    return Response.json({
      energies: Object.fromEntries(sounds.map(([id, sound]) => [id, sound.energy])),
      tempos: Object.fromEntries(sounds.flatMap(([id, sound]) => (sound.tempo ? [[id, sound.tempo]] : []))),
    });
  } catch (error) {
    console.error("Energy lookup failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't check how these songs sound right now. Try again in a minute." }, { status: 502 });
  }
}
