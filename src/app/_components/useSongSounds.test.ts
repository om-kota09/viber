// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearSongSounds, measureSongs, useSongSounds, type SoundAnswer } from "./useSongSounds";

afterEach(() => {
  clearSongSounds();
  vi.unstubAllGlobals();
});

/** Answers /api/energy for whatever ids it's asked about, and records each request. */
function stubEnergy() {
  const asked: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      asked.push(url);
      const ids = new URL(url, "http://x").searchParams.get("ids")!.split(",");
      // Song 9 can't be measured.
      const known = ids.filter((id) => id !== "9");
      return Response.json({
        energies: Object.fromEntries(known.map((id) => [id, Number(id) / 10])),
        valences: Object.fromEntries(known.map((id) => [id, 0.5])),
        tempos: Object.fromEntries(known.map((id) => [id, 100 + Number(id)])),
      });
    }),
  );
  return asked;
}

describe("useSongSounds", () => {
  it("makes one request when two parts of the page ask about the same songs at once", async () => {
    const asked = stubEnergy();
    const songs = [{ id: 1 }, { id: 2 }];
    const first = renderHook(() => useSongSounds(songs));
    const second = renderHook(() => useSongSounds(songs));
    await waitFor(() => expect(first.result.current.status).toBe("done"));
    await waitFor(() => expect(second.result.current.status).toBe("done"));
    expect(asked).toEqual(["/api/energy?ids=1,2"]);
  });

  it("asks nothing for songs already measured, and shows them at once", async () => {
    const asked = stubEnergy();
    await measureSongs([{ id: 1 }, { id: 2 }, { id: 9 }]);
    const { result } = renderHook(() => useSongSounds([{ id: 9 }, { id: 2 }, { id: 1 }]));
    expect(result.current).toEqual({
      status: "done",
      sounds: new Map<number, SoundAnswer>([
        [9, "unmeasured"],
        [2, { energy: 0.2, valence: 0.5, tempo: 102 }],
        [1, { energy: 0.1, valence: 0.5, tempo: 101 }],
      ]),
    });
    expect(asked).toHaveLength(1);
  });

  it("still answers for every song when it has to forget older answers to make room", async () => {
    stubEnergy();
    const many = Array.from({ length: 4990 }, (_, index) => ({ id: 1000 + index }));
    await measureSongs(many);
    // 5 songs it remembers and 15 new ones go past the 5000 it keeps.
    const next = [...many.slice(0, 5), ...Array.from({ length: 15 }, (_, index) => ({ id: 100 + index }))];
    const answers = await measureSongs(next);
    expect(next.every((song) => answers.get(song.id) !== undefined)).toBe(true);
    expect(answers.get(1000)).toEqual({ energy: 100, valence: 0.5, tempo: 1100 });
  });

  it("sends the codes the songs carry and asks in batches of 60", async () => {
    const asked = stubEnergy();
    await measureSongs([{ id: 1, isrc: "USABC2600001" }, { id: 2 }]);
    expect(asked).toEqual(["/api/energy?ids=1,2&isrcs=USABC2600001,"]);
    await measureSongs(Array.from({ length: 65 }, (_, index) => ({ id: 100 + index })));
    expect(asked).toHaveLength(3);
  });

  it("says it failed, without remembering the failure, so a later look can try again", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "Busy." }, { status: 502 })));
    const { result } = renderHook(() => useSongSounds([{ id: 1 }]));
    await waitFor(() => expect(result.current.status).toBe("error"));
    await expect(measureSongs([{ id: 1 }])).rejects.toThrow("Busy.");
    stubEnergy();
    expect((await measureSongs([{ id: 1 }])).get(1)).toEqual({ energy: 0.1, valence: 0.5, tempo: 101 });
  });
});
