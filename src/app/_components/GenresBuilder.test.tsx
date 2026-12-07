// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import GenresBuilder from "./GenresBuilder";

// The page's router and address, as Next would give them.
const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }));
const address = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(address.search),
  usePathname: () => "/genres",
}));

const GENRES = [
  { id: 152, name: "Rock", artworkUrl: null },
  { id: 116, name: "Rap/Hip Hop", artworkUrl: null },
];

/** Answers the genre list and playlist requests, remembering the playlist ones. */
function fakeServer() {
  const playlistsAsked: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/genres")) return new Response(JSON.stringify({ genres: GENRES }));
      playlistsAsked.push(url);
      const playlist = { vibe: "Rock", sourcePlaylistCount: 3, basedOn: "3", tracks: [], reserve: [], tuned: false };
      return new Response(JSON.stringify(playlist));
    }),
  );
  return playlistsAsked;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("GenresBuilder from a shared link", () => {
  it("makes the linked genre's playlist", async () => {
    address.search = "genre=152";
    const asked = fakeServer();
    render(<GenresBuilder />);
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0]).toContain("genre=152");
    expect(screen.queryByText(/isn't on Deezer/)).toBeNull();
  });

  it("says so when the link's genre isn't one Deezer lists any more, instead of showing nothing", async () => {
    address.search = "genre=999";
    const asked = fakeServer();
    render(<GenresBuilder />);
    expect(await screen.findByText("The genre in that link isn't on Deezer any more. Pick one below.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rock" })).toBeTruthy();
    expect(asked).toHaveLength(0);
  });
});
