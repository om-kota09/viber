// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import type { RecommendedTrack, VibePlaylist } from "@/lib/recommend";
import { tuneToTaste } from "@/lib/taste";
import PlaylistResults from "./PlaylistResults";

afterEach(cleanup);

function song(id: number, artist: string): RecommendedTrack {
  return {
    id,
    title: `Song ${id}`,
    artist,
    album: "Album",
    artworkUrl: null,
    previewUrl: null,
    deezerUrl: `https://www.deezer.com/track/${id}`,
    durationSeconds: 200,
    explicit: false,
    playlistHits: 1,
    fitScore: 0.5,
    fitLabel: "Exploratory pick",
    reason: "Found in a listener playlist",
  };
}

const rainySunday: VibePlaylist = {
  vibe: "rainy sunday",
  sourcePlaylistCount: 15,
  basedOn: "15 listener playlists",
  tracks: [song(1, "Agnes Obel"), song(2, "Oasis"), song(3, "Juniore"), song(4, "Disiz"), song(5, "Radiohead")],
  reserve: [],
  tuned: false,
};

/** The page around PlaylistResults: it keeps whatever playlist the results hand back. */
function Page({ start }: { start: VibePlaylist }) {
  const [playlist, setPlaylist] = useState(start);
  return (
    <PlaylistResults status={{ kind: "done", playlist }} onChange={setPlaylist} emptyMessage={() => ""} />
  );
}

/** The artist at the start of each song's "artist · album · length" line, in order. */
const artists = () =>
  screen.getAllByText(/^(Agnes Obel|Oasis|Juniore|Disiz|Radiohead)$/, { selector: "bdi" }).map((name) => name.textContent);

describe("PlaylistResults tuned to your likes", () => {
  it("says which songs moved up, and Turn off puts the usual order back and is remembered", () => {
    localStorage.setItem("voober.liked", JSON.stringify({ 9: { ...song(9, "Radiohead"), likedAt: 1 } }));
    render(<Page start={tuneToTaste(rainySunday, new Set(["radiohead"]))} />);

    expect(screen.getByText(/Tuned to your likes: 1 song moved up/)).toBeTruthy();
    expect(screen.getByText("Moved up: you've liked Radiohead")).toBeTruthy();
    expect(artists()[1]).toBe("Radiohead");

    fireEvent.click(screen.getByRole("button", { name: "Turn off" }));

    expect(artists()).toEqual(["Agnes Obel", "Oasis", "Juniore", "Disiz", "Radiohead"]);
    expect(screen.queryByText(/Moved up/)).toBeNull();
    expect(localStorage.getItem("voober.taste-off")).toBe("true");
    // Focus stays on the switch, now offering to turn it back on.
    expect(document.activeElement?.textContent?.trim()).toBe("Tune to your likes");

    fireEvent.click(screen.getByRole("button", { name: "Tune to your likes" }));

    expect(artists()[1]).toBe("Radiohead");
    expect(localStorage.getItem("voober.taste-off")).toBe("false");
  });

  it("shows nothing about likes on a playlist none of your liked artists are in", () => {
    render(<Page start={rainySunday} />);
    expect(screen.queryByText(/your likes/)).toBeNull();
  });
});
