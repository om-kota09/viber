// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { VibePlaylist } from "@/lib/recommend";
import WhyTheseSongs from "./WhyTheseSongs";

const playlist: VibePlaylist = {
  vibe: "late night drive",
  sourcePlaylistCount: 15,
  basedOn: "15 listener playlists",
  tracks: [],
  reserve: [],
  tuned: true,
};

describe("WhyTheseSongs", () => {
  afterEach(cleanup);

  it("starts closed and opens to say how the playlist was made", async () => {
    const { container } = render(<WhyTheseSongs playlist={playlist} />);
    const panel = container.querySelector("details")!;
    expect(panel.open).toBe(false);

    expect(screen.queryByRole("list")).toBeNull();

    fireEvent.click(screen.getByText("Why these songs?"));

    expect(panel.open).toBe(true);
    expect(await screen.findByText(/Viber looked through 15 listener playlists\./)).toBeTruthy();
    expect(screen.getByText("Your Tune it settings narrowed what could be picked.")).toBeTruthy();
  });
});
