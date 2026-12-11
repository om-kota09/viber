// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ExportToMusicApp from "./ExportToMusicApp";

const songs = [
  { title: "No Surprises", artist: "Radiohead" },
  { title: "Dreams (2004 Remaster)", artist: "Fleetwood Mac" },
];

function stubClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

async function pressExport() {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "🎵 Export to a music app" })));
}

afterEach(cleanup);

describe("ExportToMusicApp", () => {
  it("copies the songs as TuneMyMusic reads them and links to its page for each app", async () => {
    let copied = "";
    stubClipboard(async (text) => void (copied = text));
    render(<ExportToMusicApp songs={songs} />);

    await pressExport();

    expect(copied).toBe("Radiohead - No Surprises\nFleetwood Mac - Dreams");
    expect(screen.getByText(/^Copied 2 songs\. Paste them on TuneMyMusic/)).toBeTruthy();
    const spotify = screen.getByRole("link", { name: "Paste them on TuneMyMusic for Spotify (opens a new tab)" });
    expect(spotify.getAttribute("href")).toBe("https://www.tunemymusic.com/transfer/freetext-to-spotify");
    expect(spotify.getAttribute("target")).toBe("_blank");
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });

  it("shows the songs to copy by hand when the browser won't copy, instead of claiming it did", async () => {
    stubClipboard(async () => {
      throw new DOMException("denied", "NotAllowedError");
    });
    render(<ExportToMusicApp songs={songs} />);

    await pressExport();

    expect(screen.queryByText(/^Copied/)).toBeNull();
    expect(screen.getByText(/^Couldn't copy automatically\./)).toBeTruthy();
    const box = screen.getByRole("textbox", { name: "Songs to copy" }) as HTMLTextAreaElement;
    expect(box.value).toBe("Radiohead - No Surprises\nFleetwood Mac - Dreams");
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });

  it("drops the message once the songs change, since what was copied is out of date", async () => {
    stubClipboard(async () => {});
    const { rerender } = render(<ExportToMusicApp songs={songs} />);
    await pressExport();

    rerender(<ExportToMusicApp songs={songs.slice(1)} />);

    expect(screen.queryByText(/^Copied/)).toBeNull();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("announces the message each time, in a live area that's there before the first press", async () => {
    stubClipboard(async () => {});
    const { container } = render(<ExportToMusicApp songs={songs} />);
    const live = container.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toBe("");

    await pressExport();
    const first = screen.getByText(/^Copied 2 songs/);
    expect(live?.contains(first)).toBe(true);

    await pressExport();
    // Drawn afresh, so a screen reader reads it again even though the words are the same.
    expect(screen.getByText(/^Copied 2 songs/)).not.toBe(first);
  });
});
