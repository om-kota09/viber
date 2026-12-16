// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EvidenceSource, RecommendedTrack, VibePlaylist } from "@/lib/recommend";
import WhyTheseSongs from "./WhyTheseSongs";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SOURCE_COUNT = 15;

function song(index: number): RecommendedTrack {
  // Song n is in the first 13 - n playlists (song 1 in 12, song 12 in 1), and in no others.
  const hits = 13 - index;
  return {
    id: index,
    title: `Song ${index}`,
    artist: `Artist ${index}`,
    album: "Album",
    artworkUrl: null,
    previewUrl: null,
    deezerUrl: `https://www.deezer.com/track/${index}`,
    durationSeconds: 200,
    explicit: false,
    playlistHits: hits,
    fitScore: 1 - 0.5 ** hits,
    fitLabel: "Strong fit",
    reason: `${hits} different listeners filed this under “late night drive”.`,
    sourceBits: 2 ** hits - 1,
  };
}

const sources: EvidenceSource[] = Array.from({ length: SOURCE_COUNT }, (_, index) => ({
  id: 900 + index,
  title: `late night drive ${index + 1}`,
  trackCount: 40 + index,
  weight: index < 10 ? "full" : "partial",
}));

const lateNightDrive: VibePlaylist = {
  vibe: "late night drive",
  sourcePlaylistCount: SOURCE_COUNT,
  basedOn: "15 listener playlists",
  tracks: Array.from({ length: 12 }, (_, index) => song(index + 1)),
  reserve: [],
  tuned: false,
  evidenceSources: sources,
  skippedCopies: 2,
};

/** Opens Why these songs?, whose list is built once the panel says it opened. */
async function openWhy(playlist: VibePlaylist) {
  render(<WhyTheseSongs playlist={playlist} />);
  fireEvent.click(screen.getByText("Why these songs?"));
  await screen.findByText(/Viber looked through/);
}

describe("Why these songs?'s evidence grid", () => {
  it("isn't built until the panel opens", async () => {
    render(<WhyTheseSongs playlist={lateNightDrive} />);
    expect(screen.queryByRole("table")).toBeNull();

    fireEvent.click(screen.getByText("Why these songs?"));
    expect(await screen.findByRole("table", { name: "Which listener playlists each song appears in" })).toBeTruthy();
  });

  it("has a row per song and a column per listener playlist, marking the playlists each song is in", async () => {
    await openWhy(lateNightDrive);
    const table = screen.getByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);

    expect(rows).toHaveLength(12);
    expect(within(table).getAllByRole("columnheader")).toHaveLength(SOURCE_COUNT + 1);
    for (const [index, row] of rows.entries()) {
      const track = lateNightDrive.tracks[index];
      expect(within(row).getByRole("rowheader").textContent).toBe(`${index + 1} ${track.title}`);
      const cells = within(row).getAllByRole("cell");
      expect(cells).toHaveLength(SOURCE_COUNT);
      expect(cells.filter((cell) => cell.textContent === "in")).toHaveLength(track.playlistHits);
      expect(cells.filter((cell) => cell.textContent === "not in")).toHaveLength(SOURCE_COUNT - track.playlistHits);
    }
  });

  it("numbers each playlist, linking it on Deezer and naming it for screen readers", async () => {
    await openWhy(lateNightDrive);
    const first = screen.getByRole("link", { name: "1 “late night drive 1” (opens on Deezer)" });
    expect(first.getAttribute("href")).toBe("https://www.deezer.com/playlist/900");
    expect(first.closest("th")!.getAttribute("title")).toBe("“late night drive 1” · 40 songs");
    const headerLinks = within(screen.getByRole("table")).getAllByRole("link");
    expect(headerLinks).toHaveLength(SOURCE_COUNT);
    expect(headerLinks.every((link) => link.getAttribute("href")!.startsWith("https://www.deezer.com/playlist/"))).toBe(true);
  });

  it("scrolls in its own labelled box, and says how much each kind of square counts and what was skipped", async () => {
    await openWhy(lateNightDrive);
    const box = screen.getByRole("region", { name: "Which listener playlists each song appears in" });
    expect(box.getAttribute("tabindex")).toBe("0");
    expect(screen.getByText(/Darker squares: the playlist's name has every word of the vibe/)).toBeTruthy();
    expect(screen.getByText("2 near-copies of other playlists were counted once.")).toBeTruthy();
  });

  it("shows a genre's chart as a column without a link", async () => {
    const chart: EvidenceSource = { id: 165, title: "Deezer's R&B chart", trackCount: 100, weight: "full", chart: true };
    await openWhy({ ...lateNightDrive, evidenceSources: [...sources, chart], skippedCopies: 0 });

    const table = screen.getByRole("table", { name: "Which listener playlists, and the chart, each song appears in" });
    expect(within(table).getByRole("columnheader", { name: "16 Deezer's R&B chart" })).toBeTruthy();
    expect(within(table).getAllByRole("link")).toHaveLength(SOURCE_COUNT);
    expect(screen.queryByText(/near-cop/)).toBeNull();
  });

  it("isn't shown for playlists made from songs or artists", async () => {
    await openWhy({ ...lateNightDrive, evidenceSources: undefined, skippedCopies: undefined });

    expect(screen.getByText(/Viber looked through 15 listener playlists/)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("Why these songs?'s evidence grid on a narrow screen", () => {
  it("says there are more columns past the edge, and fades that edge until scrolled to the end", async () => {
    // jsdom lays nothing out: the box is 300px wide and the grid 444px, reported once watched.
    let report = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          report = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    await openWhy(lateNightDrive);
    const box = screen.getByRole("region", { name: /Which listener playlists/ });
    Object.defineProperty(box, "clientWidth", { value: 300 });
    Object.defineProperty(box, "scrollWidth", { value: 444 });
    act(() => report());

    expect(screen.getByText("Scroll sideways to see all 15 columns.")).toBeTruthy();
    expect(box.hasAttribute("data-more-right")).toBe(true);
    box.scrollLeft = 144;
    act(() => {
      fireEvent.scroll(box);
    });
    expect(box.hasAttribute("data-more-right")).toBe(false);
  });

  it("says nothing more when every column fits", async () => {
    let report = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          report = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    await openWhy(lateNightDrive);
    const box = screen.getByRole("region", { name: /Which listener playlists/ });
    Object.defineProperty(box, "clientWidth", { value: 728 });
    Object.defineProperty(box, "scrollWidth", { value: 728 });
    act(() => report());

    expect(screen.queryByText(/Scroll sideways/)).toBeNull();
    expect(box.hasAttribute("data-more-right")).toBe(false);
  });
});
