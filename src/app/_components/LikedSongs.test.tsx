// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMemoryStorage } from "@/test/memoryStorage";
import DislikedSongs from "./DislikedSongs";
import LikedSongs from "./LikedSongs";

// The empty page's Surprise me goes through Next's router.
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

function song(id: number, title: string) {
  return {
    id,
    title,
    artist: "Pixies",
    album: "Doolittle",
    artworkUrl: null,
    previewUrl: null,
    deezerUrl: `https://www.deezer.com/track/${id}`,
    durationSeconds: 180,
    explicit: false,
  };
}

const songs = [song(1, "Debaser"), song(2, "Hey"), song(3, "Gouge Away")];

/** Stores the three songs as voted `vote` (newest first: Debaser, Hey, Gouge Away). */
function storeVotes(vote: "like" | "dislike") {
  const storage = installMemoryStorage();
  const at = vote === "like" ? "likedAt" : "dislikedAt";
  const details = Object.fromEntries(songs.map((s, index) => [s.id, { ...s, [at]: 100 - index }]));
  storage.setItem(vote === "like" ? "voober.liked" : "voober.disliked", JSON.stringify(details));
  storage.setItem("voober.votes", JSON.stringify(Object.fromEntries(songs.map((s) => [s.id, vote]))));
}

/** Clicks a button that takes a vote back, and lets the vote's save finish. */
async function takeBack(button: HTMLElement) {
  await act(async () => {
    fireEvent.click(button);
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Liked songs", () => {
  it("keeps keyboard focus on the next song's Unlike, then on Undo once none are left", async () => {
    storeVotes("like");
    render(<LikedSongs />);
    const unlikes = () => screen.getAllByRole("button", { name: /^Unlike/ });

    await takeBack(unlikes()[1]); // Hey
    expect(screen.queryByText("Hey")).toBeNull();
    expect(document.activeElement).toBe(unlikes()[1]); // now Gouge Away's

    await takeBack(unlikes()[1]); // Gouge Away, the last in the list
    expect(document.activeElement).toBe(unlikes()[0]); // Debaser's

    await takeBack(unlikes()[0]);
    expect(screen.getByText(/^No liked songs yet/)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Undo" }));
    // An empty page offers a way to make a first playlist.
    expect(screen.getByRole("button", { name: "Surprise me" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Describe a vibe" }).getAttribute("href")).toBe("/vibe");
  });

  it("Unlike then Undo puts the song back in Liked songs, with focus on its Unlike", async () => {
    storeVotes("like");
    render(<LikedSongs />);

    await takeBack(screen.getByRole("button", { name: "Unlike Hey" }));
    expect(screen.queryByText("Hey")).toBeNull();
    expect(screen.getByText("Removed “Hey” from Liked songs.")).toBeTruthy();

    await takeBack(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getAllByText("Hey").length).toBeGreaterThan(0);
    expect(JSON.parse(localStorage.getItem("voober.votes")!)[2]).toBe("like");
    expect(screen.getByText("Put “Hey” back in Liked songs.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Unlike Hey" }));
  });
});

describe("Songs you disliked", () => {
  it("keeps keyboard focus on the next Undo, then on the section's heading", async () => {
    storeVotes("dislike");
    render(<DislikedSongs />);
    const undos = () => screen.getAllByRole("button", { name: "↩ Undo dislike" });

    await takeBack(undos()[0]); // Debaser
    expect(document.activeElement).toBe(undos()[0]); // now Hey's

    await takeBack(undos()[0]);
    await takeBack(undos()[0]);
    expect(document.activeElement?.textContent).toBe("Songs you disliked");
  });
});

describe("Liked songs search", () => {
  it("puts focus back in the search box after Show all", () => {
    storeVotes("like");
    render(<LikedSongs />);
    fireEvent.change(screen.getByLabelText("Search your liked songs"), { target: { value: "zzz" } });
    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(screen.getAllByRole("button", { name: /^Unlike/ })).toHaveLength(3);
    expect(document.activeElement).toBe(screen.getByLabelText("Search your liked songs"));
  });
});
