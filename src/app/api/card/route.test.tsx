import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const send = (body: unknown) =>
  POST(new Request("http://localhost/api/card", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

const song = (index: number) => ({ title: `Song ${index}`, artist: `Artist ${index}`, fit: 0.9 - index * 0.05 });

const playlist = {
  title: "late night drive",
  songCount: 12,
  lengthSeconds: 3000,
  feeling: "calm",
  hue: 212,
  energy: [0.8, 0.7, 0.6, 0.9, null, 0.5, 0.4, 0.6, 0.3, 0.5, 0.2, 0.4],
  songs: Array.from({ length: 12 }, (_, index) => song(index)),
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("POST /api/card", () => {
  it("draws a playlist as a 1080×1350 PNG that isn't cached", async () => {
    const response = await send(playlist);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe("no-store");
    const png = new Uint8Array(await response.arrayBuffer());
    // A PNG's size sits in its header: width at bytes 16–19, height at 20–23.
    const view = new DataView(png.buffer);
    expect([png[1], png[2], png[3]]).toEqual([0x50, 0x4e, 0x47]);
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([1080, 1350]);
  });

  it("draws a saved playlist too, with no fits, Feel, energy or cover colour", async () => {
    const response = await send({ title: "Road trip", songCount: 2, lengthSeconds: 400, songs: [{ title: "A", artist: "B" }, { title: "C", artist: "D" }] });

    expect(response.status).toBe(200);
  });

  it("turns away 13 songs, a long title, a fit over 1, a link, or anything it doesn't know", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const bad = [
      { ...playlist, songCount: 13, songs: Array.from({ length: 13 }, (_, index) => song(index)), energy: undefined },
      { ...playlist, title: "x".repeat(121) },
      { ...playlist, songs: [{ ...song(0), fit: 1.5 }, ...playlist.songs.slice(1)] },
      { ...playlist, songs: [{ ...song(0), title: "https://example.com/win" }, ...playlist.songs.slice(1)] },
      { ...playlist, title: "see www.example.com" },
      { ...playlist, title: "javascript:alert(1)" },
      { ...playlist, songs: [{ ...song(0), artist: "mailto:x@y" }, ...playlist.songs.slice(1)] },
      { ...playlist, songs: [{ ...song(0), title: "evil.com/x" }, ...playlist.songs.slice(1)] },
      { ...playlist, songs: [{ ...song(0), artworkUrl: "a.jpg" }, ...playlist.songs.slice(1)] },
      { ...playlist, songs: [{ ...song(0), artist: "y".repeat(101) }, ...playlist.songs.slice(1)] },
      { ...playlist, energy: [1.2, ...playlist.energy.slice(1)] },
      { ...playlist, energy: playlist.energy.slice(1) },
      { ...playlist, hue: 400 },
      { ...playlist, feeling: "spooky" },
      { ...playlist, songs: [] },
      { ...playlist, title: "   " },
      "not json",
    ];
    for (const body of bad) {
      const response = await send(body);
      expect(response.status, JSON.stringify(body).slice(0, 120)).toBe(400);
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("turns away a body bigger than the limit before reading it", async () => {
    const request = new Request("http://localhost/api/card", {
      method: "POST",
      body: JSON.stringify(playlist),
      headers: { "content-length": "999999" },
    });
    const read = vi.spyOn(request, "text");
    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(read).not.toHaveBeenCalled();
  });
});
