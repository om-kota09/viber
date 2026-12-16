import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";
import { coverTint } from "./coverTint";
import {
  CARD_FIELD_LIMIT,
  CARD_TITLE_LIMIT,
  cardColors,
  cardSummary,
  hslToHex,
  hueOfTint,
  makePlaylistCard,
  parsePlaylistCard,
} from "./playlistCard";

const song = (index: number) => ({ title: `Song ${index}`, artist: `Artist ${index}`, durationSeconds: 250, fitScore: 0.5 });

describe("makePlaylistCard", () => {
  it("sends the first 12 songs with their fit, and counts and times the whole playlist", () => {
    const card = makePlaylistCard({ title: "late night drive", songs: Array.from({ length: 20 }, (_, i) => song(i)), feeling: "calm" });

    expect(card.songs).toHaveLength(12);
    expect(card.songs[0]).toEqual({ title: "Song 0", artist: "Artist 0", fit: 0.5 });
    expect(cardSummary(card)).toBe("20 songs · 1 hr 23 min · Feel: Calm");
  });

  it("shortens long names to fit, so the server accepts them", () => {
    const long = { ...song(0), title: "t".repeat(300), artist: "a".repeat(300) };
    const card = makePlaylistCard({ title: "v".repeat(300), songs: [long] });

    expect(card.title).toHaveLength(CARD_TITLE_LIMIT);
    expect(card.title.endsWith("…")).toBe(true);
    expect(card.songs[0].title).toHaveLength(CARD_FIELD_LIMIT);
    expect(parsePlaylistCard(JSON.parse(JSON.stringify(card)))).toEqual(card);
  });

  it("breaks up names that read as web addresses, and fills in blank ones, so the server still draws the picture", () => {
    const card = makePlaylistCard({
      title: "songs like www.radio.com",
      songs: [
        { ...song(0), title: "Live at http://www.club.net/live", artist: "DJ mailto:me" },
        { ...song(1), title: "   ", artist: "Band.io" },
        { ...song(2), title: "Mr. Brightside", artist: "The Killers" },
      ],
    });

    expect(card.title).toBe("songs like www radio com");
    expect(card.songs[0]).toEqual({ title: "Live at http www club net/live", artist: "DJ mailto me", fit: 0.5 });
    expect(card.songs[1]).toEqual({ title: "Untitled", artist: "Band io", fit: 0.5 });
    expect(card.songs[2]).toEqual({ title: "Mr. Brightside", artist: "The Killers", fit: 0.5 });
    expect(parsePlaylistCard(JSON.parse(JSON.stringify(card)))).toEqual(card);
  });

  it("doesn't take a colon or a dot in an ordinary name for a web address", () => {
    const names = ["Data: The Remix", "Pt. 2", "St. Elsewhere", "Love.Me.Do", "Re: Stacks"];
    const card = makePlaylistCard({ title: "x", songs: names.map((title) => ({ ...song(0), title })) });

    expect(card.songs.map((entry) => entry.title)).toEqual(names);
  });

  it("sends the energy line only when enough songs were measured to draw one", () => {
    const songs = Array.from({ length: 5 }, (_, i) => song(i));

    expect(makePlaylistCard({ title: "x", songs, energy: [0.1, 0.5, 0.9, 0.4, null] }).energy).toEqual([0.1, 0.5, 0.9, 0.4, null]);
    expect(makePlaylistCard({ title: "x", songs, energy: [0.1, null, null, 0.4, null] }).energy).toBeUndefined();
  });

  it("leaves out the fit for saved playlists, and the colour without a tint", () => {
    const card = makePlaylistCard({ title: "Saved", songs: [{ title: "A", artist: "B", durationSeconds: 60 }], hue: null });

    expect(card.songs[0]).toEqual({ title: "A", artist: "B" });
    expect(card).not.toHaveProperty("hue");
    expect(cardSummary(card)).toBe("1 song · 1 min");
  });
});

describe("the picture's colours", () => {
  it("reads the hue back out of a cover tint", () => {
    const red = [200, 30, 30, 255];
    expect(hueOfTint(coverTint(red))).toBe(0);
    expect(hueOfTint("hsl(212 60% 50%)")).toBe(212);
    expect(hueOfTint(null)).toBeNull();
  });

  it("converts HSL to hex", () => {
    expect(hslToHex(0, 100, 50)).toBe("#ff0000");
    expect(hslToHex(120, 100, 25)).toBe("#008000");
    expect(hslToHex(0, 0, 100)).toBe("#ffffff");
  });

  it("keeps white words readable on the background at every cover hue", () => {
    for (let hue = 0; hue <= 360; hue += 5) {
      for (const color of cardColors(hue)) {
        expect(contrastRatio("#ffffff", color), `hue ${hue}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
