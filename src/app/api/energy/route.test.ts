import { afterEach, describe, expect, it, vi } from "vitest";
import { clearFeelCache, clearIsrcCache } from "@/lib/feelings";
import { GET } from "./route";

const ask = (query: string) => GET(new Request(`http://localhost/api/energy${query}`));

describe("GET /api/energy", () => {
  it("turns away missing, bad or too many ids before asking anyone", async () => {
    for (const query of ["", "?ids=", "?ids=abc", "?ids=1,-2", "?ids=1.5", `?ids=${Array.from({ length: 61 }, (_, i) => i + 1).join(",")}`]) {
      const response = await ask(query);
      expect(response.status, query).toBe(400);
      expect((await response.json()).error).toContain("song ids");
    }
  });

  describe("with the codes the playlist already has", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      clearIsrcCache();
      clearFeelCache();
    });

    /** Records every outside request; ReccoBeats knows USABC2600001 and USABC2600002. */
    function stubServices() {
      const asked: string[] = [];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
          asked.push(url);
          if (url.includes("/track/")) return Response.json({ isrc: "USABC2600002" });
          return Response.json({
            content: [
              { isrc: "USABC2600001", energy: 0.8, valence: 0.5, danceability: 0.5, tempo: 120 },
              { isrc: "USABC2600002", energy: 0.2, valence: 0.9, danceability: 0.5 },
            ],
          });
        }),
      );
      return asked;
    }

    it("looks up on Deezer only the songs sent without a code", async () => {
      const asked = stubServices();
      const response = await ask("?ids=1,2&isrcs=USABC2600001,");
      expect(await response.json()).toEqual({
        energies: { 1: 0.8, 2: 0.2 },
        valences: { 1: 0.5, 2: 0.9 },
        tempos: { 1: 120 },
      });
      expect(asked.filter((url) => url.includes("/track/"))).toEqual([expect.stringMatching(/\/track\/2$/)]);
    });

    it("ignores codes that don't line up with the ids", async () => {
      const asked = stubServices();
      await ask("?ids=3,4&isrcs=USABC2600001");
      expect(asked.filter((url) => url.includes("/track/"))).toHaveLength(2);
    });
  });
});
