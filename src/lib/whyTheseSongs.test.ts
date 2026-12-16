import { describe, expect, it } from "vitest";
import { fitLabelFor, fitScoreFor, type RecommendedTrack, type VibePlaylist } from "./recommend";
import { whyTheseSongs } from "./whyTheseSongs";

/** A song found in `hits` listener playlists, scored the way Viber scores them. */
function song(id: number, hits: number): RecommendedTrack {
  const fitScore = fitScoreFor(hits);
  return {
    id,
    title: `Song ${id}`,
    artist: `Artist ${id}`,
    album: "Album",
    artworkUrl: null,
    previewUrl: null,
    deezerUrl: `https://www.deezer.com/track/${id}`,
    durationSeconds: 200,
    explicit: false,
    playlistHits: hits,
    fitScore,
    fitLabel: fitLabelFor(fitScore),
    reason: "",
  };
}

function playlist(tracks: RecommendedTrack[], extra: Partial<VibePlaylist> = {}): VibePlaylist {
  return {
    vibe: "late night drive",
    sourcePlaylistCount: 15,
    basedOn: "15 listener playlists",
    tracks,
    reserve: [],
    tuned: false,
    ...extra,
  };
}

const ranked = [song(1, 6), song(2, 3), song(3, 1)];

describe("whyTheseSongs", () => {
  it("explains where the songs came from, the most shared one, the mix of fits and the order", () => {
    const lines = whyTheseSongs(playlist(ranked));
    expect(lines[0]).toBe(
      "Viber looked through 15 listener playlists. A song's fit score goes up with every one of those it turns up in.",
    );
    expect(lines).toContain("The most shared, “Song 1” by Artist 1, turned up in 6 of them.");
    expect(lines.join(" ")).toMatch(/That gives (\d+ strong fits?, )?.*1 exploratory pick\./);
    expect(lines.at(-1)).toBe("They're listed best fit first.");
  });

  it("mentions only the steps that happened", () => {
    const plain = whyTheseSongs(playlist(ranked)).join(" ");
    for (const step of ["Tune it", "Feel", "disliked", "liked their artists", "instead"]) {
      expect(plain).not.toContain(step);
    }

    const shaped = whyTheseSongs(
      playlist(ranked, {
        tuned: true,
        feeling: "calm",
        leftOutDisliked: 2,
        tunedToTaste: 1,
        searchedInstead: "night drive",
      }),
    );
    expect(shaped[0]).toBe("Nothing was found for “late night drive”, so Viber looked for “night drive” instead.");
    expect(shaped).toContain("Your Tune it settings narrowed what could be picked.");
    expect(shaped.join(" ")).toContain("Feel: Calm kept the half");
    expect(shaped).toContain("2 songs you disliked or trashed before were left out.");
    expect(shaped).toContain("1 song moved up because you liked their artists.");
  });

  it("says when the songs aren't in fit order any more, and skips 'most shared' when nothing repeats", () => {
    const shuffled = [song(3, 1), song(1, 1), song(2, 1)];
    shuffled[0] = { ...shuffled[0], fitScore: 0.1 };
    const lines = whyTheseSongs(playlist(shuffled), { changedHere: true });
    expect(lines.at(-1)).toBe("They're not best fit first any more: the order changed since (a reorder, “make it build”, or a swap).");
    expect(lines.join(" ")).not.toContain("most shared");
  });

  it("doesn't claim a reorder or swap when the playlist came out of order, as after a Tune it change", () => {
    const fromServer = [song(3, 1), song(1, 1), song(2, 1)];
    fromServer[0] = { ...fromServer[0], fitScore: 0.1 };
    const lines = whyTheseSongs({ ...playlist(fromServer), tuned: true });
    expect(lines.at(-1)).toBe(
      "They're not strictly best fit first: listeners' votes, a mix of artists and your Tune it settings also shape the order.",
    );
  });

  it("says a feeling that couldn't be checked didn't change anything", () => {
    expect(whyTheseSongs(playlist(ranked, { feelingUnchecked: true }))).toContain(
      "The feeling you picked couldn't be checked, so it didn't change the songs.",
    );
  });
});
