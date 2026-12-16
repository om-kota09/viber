// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { RecommendedTrack, VibePlaylist } from "@/lib/recommend";
import { installMemoryStorage } from "@/test/memoryStorage";
import PlaylistResults from "./PlaylistResults";
import SongList from "./SongList";

afterEach(cleanup);

function song(id: number, title: string, extra: Partial<RecommendedTrack> = {}): RecommendedTrack {
  return {
    id,
    title,
    artist: `Artist ${id}`,
    album: "Album",
    artworkUrl: null,
    previewUrl: null,
    deezerUrl: `https://www.deezer.com/track/${id}`,
    durationSeconds: 200,
    explicit: false,
    playlistHits: 5,
    fitScore: 0.97,
    fitLabel: "Strong fit",
    reason: "5 different listeners filed this under “late night drive”.",
    sourcePlaylists: [{ id: 11, title: "late night drive" }],
    ...extra,
  };
}

const lateNightDrive: VibePlaylist = {
  vibe: "late night drive",
  sourcePlaylistCount: 15,
  basedOn: "15 listener playlists",
  tracks: [song(1, "Starboy", { explicit: true }), song(2, "Kids", { fitScore: 0.6, fitLabel: "Good fit" })],
  reserve: [],
  tuned: false,
};

function showPlaylist() {
  installMemoryStorage();
  render(<PlaylistResults status={{ kind: "done", playlist: lateNightDrive }} onChange={() => {}} emptyMessage={() => ""} />);
}

const moreFor = (title: string) => screen.getByRole("button", { name: `More for ${title}` });

describe("a song row's More", () => {
  it("opens the song's other actions right under it, and a second tap closes them", () => {
    showPlaylist();
    const more = moreFor("Kids");
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: /^Trash/ })).toBeNull();

    fireEvent.click(more);

    expect(more.getAttribute("aria-expanded")).toBe("true");
    const panel = screen.getByRole("group", { name: "More for Kids" });
    expect(more.getAttribute("aria-controls")).toBe(panel.id);
    // It opens inside the song's own row, not over the page.
    expect(panel.closest("li")).toBe(more.closest("li"));
    for (const name of ["Swap for another Kids", "Trash Kids", "Pin Kids"]) {
      expect(within(panel).getByRole("button", { name })).toBeTruthy();
    }
    expect(within(panel).getByRole("link", { name: "More like this Kids" })).toBeTruthy();
    expect(within(panel).getByRole("heading", { name: "Open in" })).toBeTruthy();
    expect(within(panel).getByRole("link", { name: /^Find Kids by Artist 2 on Spotify/ })).toBeTruthy();
    expect(within(panel).getByRole("heading", { name: "Found in" })).toBeTruthy();
    expect(within(panel).getByRole("link", { name: "“late night drive”" })).toBeTruthy();

    fireEvent.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("group", { name: "More for Kids" })).toBeNull();
  });

  it("closes with Escape and puts focus back on More", () => {
    showPlaylist();
    fireEvent.click(moreFor("Kids"));
    const trash = screen.getByRole("button", { name: "Trash Kids" });
    trash.focus();

    fireEvent.keyDown(trash, { key: "Escape" });

    expect(screen.queryByRole("group", { name: "More for Kids" })).toBeNull();
    expect(document.activeElement).toBe(moreFor("Kids"));
    expect(moreFor("Kids").getAttribute("aria-expanded")).toBe("false");
  });

  it("puts the open panel next in Tab order after More, before the row's play button", () => {
    showPlaylist();
    fireEvent.click(moreFor("Kids"));
    const row = moreFor("Kids").closest("li")!;
    const tabOrder = Array.from(row.querySelectorAll<HTMLElement>("a[href], button"));

    const afterMore = tabOrder[tabOrder.indexOf(moreFor("Kids")) + 1];
    expect(afterMore).toBe(screen.getByRole("button", { name: "Swap for another Kids" }));
    expect(tabOrder.at(-1)).toBe(screen.getByRole("button", { name: "No preview available for Kids" }));
  });

  it("shows the whole reason in the panel, for phones where the row cuts it short", () => {
    showPlaylist();
    fireEvent.click(moreFor("Kids"));
    const panel = screen.getByRole("group", { name: "More for Kids" });

    expect(panel.textContent).toContain("5 different listeners filed this under “late night drive”.");
  });

  it("keeps one panel open at a time", () => {
    showPlaylist();
    fireEvent.click(moreFor("Starboy"));
    fireEvent.click(moreFor("Kids"));

    expect(screen.getAllByRole("group", { name: /^More for/ })).toHaveLength(1);
    expect(moreFor("Starboy").getAttribute("aria-expanded")).toBe("false");
    expect(moreFor("Kids").getAttribute("aria-expanded")).toBe("true");
  });

  it("marks a pinned song before its title, and the Pin button says Pinned", () => {
    showPlaylist();
    fireEvent.click(moreFor("Kids"));
    fireEvent.click(screen.getByRole("button", { name: "Pin Kids" }));

    const row = moreFor("Kids").closest("li")!;
    expect(within(row).getByTitle("Pinned")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pinned Kids" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(moreFor("Starboy").closest("li")!).queryByTitle("Pinned")).toBeNull();
  });
});

describe("a song row's words", () => {
  it("reads the fit as its label then the percentage, and shows the reason", () => {
    showPlaylist();
    const starboy = moreFor("Starboy").closest("li")!;
    const fit = within(starboy).getByTitle("Strong fit");
    expect(fit.textContent).toBe("Fit: strong, 97%");
    expect(within(moreFor("Kids").closest("li")!).getByTitle("Good fit").textContent).toBe("Fit: good, 60%");
    expect(within(starboy).getByText(/5 different listeners filed this/)).toBeTruthy();
  });

  it("names an explicit song's link with “, explicit”, not a stray E", () => {
    showPlaylist();
    const names: string[] = [];
    screen.getByRole("link", {
      name: (name) => {
        if (name.startsWith("Starboy")) names.push(name);
        return name.startsWith("Starboy");
      },
    });
    // jsdom doesn't know <bdi> is inline, so it may read a space after the title; browsers don't.
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/^Starboy ?, explicit \(opens on Deezer\)$/);
    expect(names[0]).not.toMatch(/E$/);
    expect(screen.getByRole("link", { name: "Kids (opens on Deezer)" })).toBeTruthy();
  });

  it("numbers every song and keeps each row to five stops for Tab", () => {
    showPlaylist();
    const row = moreFor("Kids").closest("li")!;
    expect(row.textContent).toMatch(/^2/);
    expect(row.querySelectorAll("a[href], button")).toHaveLength(5);
    expect(within(row).getByRole("link", { name: "Kids (opens on Deezer)" })).toBeTruthy();
    for (const name of ["Like Kids", "Dislike Kids", "More for Kids", "No preview available for Kids"]) {
      expect(within(row).getByRole("button", { name })).toBeTruthy();
    }
  });
});

describe("rows on Liked and Saved", () => {
  it("show the page's own buttons, no Dislike, and only More like this and Open in under More", () => {
    installMemoryStorage();
    render(
      <SongList
        songs={[song(3, "Debaser")]}
        actions={(each) => (
          <button type="button">
            Unlike<span> {each.title}</span>
          </button>
        )}
      />,
    );
    expect(screen.getByRole("button", { name: "Unlike Debaser" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Dislike/ })).toBeNull();

    fireEvent.click(moreFor("Debaser"));
    const panel = screen.getByRole("group", { name: "More for Debaser" });
    expect(within(panel).queryAllByRole("button")).toHaveLength(0);
    expect(within(panel).getByRole("link", { name: "More like this Debaser" })).toBeTruthy();
    expect(within(panel).getByRole("heading", { name: "Open in" })).toBeTruthy();
    expect(within(panel).queryByRole("heading", { name: "Found in" })).toBeNull();
  });
});

describe("Skip to end of playlist", () => {
  it("jumps keyboard focus past the songs, to where Add more and the messages are", () => {
    installMemoryStorage();
    const withSpare = { ...lateNightDrive, reserve: [song(3, "Spare")] };
    render(<PlaylistResults status={{ kind: "done", playlist: withSpare }} onChange={() => {}} emptyMessage={() => ""} />);
    const skip = screen.getByRole("link", { name: "Skip to end of playlist" });
    // It comes before the songs, so it's reached first.
    expect(skip.compareDocumentPosition(screen.getByRole("list")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(skip);

    const end = document.activeElement as HTMLElement;
    expect(within(end).getByRole("button", { name: "＋ Add 1 more song" })).toBeTruthy();
  });
});
