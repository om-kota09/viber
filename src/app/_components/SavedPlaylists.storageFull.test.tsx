// @vitest-environment jsdom
// Its own file: once storage refuses a write, the saved-playlists store stays in memory for the visit.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { installMemoryStorage } from "@/test/memoryStorage";
import type { SavedPlaylist } from "./library";
import SavedPlaylists from "./SavedPlaylists";

const roadTrip: SavedPlaylist = {
  id: "road-trip",
  title: "road trip",
  basedOn: "15 listener playlists",
  songs: [],
  savedAt: 0,
  updatedAt: 0,
};

afterEach(cleanup);

describe("SavedPlaylists when storage is nearly full", () => {
  it("says a longer name it couldn't keep lasts this visit only", () => {
    // Like a full localStorage (checked in Edge): a write no bigger than what's there fits, a bigger one doesn't.
    const storage = installMemoryStorage();
    storage.setItem("voober.saved", JSON.stringify({ [roadTrip.id]: roadTrip }));
    const fits = storage.setItem;
    storage.setItem = (key, value) => {
      if (value.length > (storage.getItem(key) ?? "").length) {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      }
      fits(key, value);
    };
    render(<SavedPlaylists />);

    fireEvent.click(screen.getByRole("button", { name: "Rename road trip" }));
    fireEvent.change(screen.getByLabelText("New name for this playlist"), {
      target: { value: "road trip with the whole crew this summer" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(JSON.parse(storage.getItem("voober.saved")!)[roadTrip.id].title).toBe("road trip");
    expect(
      screen.getByText(/^Renamed to “road trip with the whole crew this summer” for this visit only\./),
    ).toBeTruthy();
  });
});
