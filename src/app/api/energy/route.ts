import { fetchDeezer } from "@/lib/deezer";
import { ENERGY_LOOKUP_LIMIT, isIsrc, soundsFor } from "@/lib/feelings";

/**
 * How energetic and how happy each song sounds, and its tempo (?ids=1,2,3, Deezer song ids), as
 * { energies: { "1": 0.42, … }, valences: { "1": 0.7, … }, tempos: { "1": 128, … } }, for the
 * playlist's energy shape, ordering it from calm to energetic or matching a running pace. Songs
 * that couldn't be measured are left out.
 * ?isrcs=USABC2600001,,GBXYZ2600002 can give the codes the playlist already has, in the same
 * order as the ids (blank where unknown), so those songs aren't looked up on Deezer again.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const text = params.get("ids") ?? "";
  const ids = text.split(",").map(Number);
  if (!text || ids.length > ENERGY_LOOKUP_LIMIT || ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
    return Response.json(
      { error: `Send between 1 and ${ENERGY_LOOKUP_LIMIT} song ids, separated by commas.` },
      { status: 400 },
    );
  }
  try {
    const known = knownIsrcs(ids, params.get("isrcs"));
    const sounds = [...(await soundsFor(ids, fetchDeezer, undefined, { known }))];
    return Response.json({
      energies: Object.fromEntries(sounds.map(([id, sound]) => [id, sound.energy])),
      valences: Object.fromEntries(sounds.map(([id, sound]) => [id, sound.valence])),
      tempos: Object.fromEntries(sounds.flatMap(([id, sound]) => (sound.tempo ? [[id, sound.tempo]] : []))),
    });
  } catch (error) {
    console.error("Energy lookup failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't check how these songs sound right now. Try again in a minute." }, { status: 502 });
  }
}

/** The ISRCs sent alongside the ids, by id; ignored unless there's one entry per id. */
function knownIsrcs(ids: number[], text: string | null): Map<number, string> {
  const known = new Map<number, string>();
  const isrcs = text?.split(",") ?? [];
  if (isrcs.length !== ids.length) return known;
  ids.forEach((id, index) => {
    if (isIsrc(isrcs[index])) known.set(id, isrcs[index]);
  });
  return known;
}
