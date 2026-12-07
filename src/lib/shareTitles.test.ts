import { describe, expect, it, vi } from "vitest";
import type { DeezerFetch } from "./deezer";
import { artistsLinkName, feelingNote, genreLinkName, songsLinkName } from "./shareTitles";

const deezer: DeezerFetch = async (path) => {
  if (path === "/track/3135556") return { title: "Nightcall", artist: { name: "Kavinsky" } };
  if (path === "/artist/860") return { name: "Frank Ocean" };
  if (path === "/genre") return { data: [{ id: 0, name: "All" }, { id: 152, name: "Rock" }] };
  return { error: { message: "no data" } };
};

describe("songsLinkName", () => {
  it("names a shared songs link after its first song", async () => {
    expect(await songsLinkName("3135556", undefined, deezer)).toBe("Songs like Nightcall");
    expect(await songsLinkName("3135556,1,2", undefined, deezer)).toBe("Songs like Nightcall + 2 more");
  });

  it("mentions the vibe the playlist leans toward", async () => {
    expect(await songsLinkName("3135556", "sad", deezer)).toBe("Songs like Nightcall, but “sad”");
  });

  it("is null for bad links or songs Deezer doesn't know", async () => {
    expect(await songsLinkName("abc", undefined, deezer)).toBeNull();
    expect(await songsLinkName(undefined, undefined, deezer)).toBeNull();
    expect(await songsLinkName("999", undefined, deezer)).toBeNull();
  });

  it("gives up when Deezer fails or is too slow", async () => {
    const failing: DeezerFetch = async () => {
      throw new Error("offline");
    };
    expect(await songsLinkName("3135556", undefined, failing)).toBeNull();

    vi.useFakeTimers();
    try {
      const name = songsLinkName("3135556", undefined, () => new Promise(() => {}));
      await vi.advanceTimersByTimeAsync(3000);
      expect(await name).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("artistsLinkName", () => {
  it("names a shared artists link after its first artist", async () => {
    expect(await artistsLinkName("860,5", undefined, deezer)).toBe("Artists like Frank Ocean + 1 more");
  });
});

describe("genreLinkName", () => {
  it("names a shared genre link after the genre", async () => {
    expect(await genreLinkName("152", deezer)).toBe("Rock playlist");
  });

  it("is null for genres Deezer doesn't list", async () => {
    expect(await genreLinkName("0", deezer)).toBeNull();
    expect(await genreLinkName("77", deezer)).toBeNull();
    expect(await genreLinkName("rock", deezer)).toBeNull();
  });
});

describe("feelingNote", () => {
  it("names a link's feeling, and ignores anything else", () => {
    expect(feelingNote("calm")).toBe(" (Calm)");
    expect(feelingNote(["danceable", "sad"])).toBe(" (Danceable)");
    expect(feelingNote("angry")).toBe("");
    expect(feelingNote(undefined)).toBe("");
  });
});
