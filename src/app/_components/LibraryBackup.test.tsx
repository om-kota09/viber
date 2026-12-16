// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import LibraryBackup from "./LibraryBackup";

const likedSong = {
  id: 1,
  title: "No Surprises",
  artist: "Radiohead",
  album: "OK Computer",
  artworkUrl: null,
  previewUrl: null,
  deezerUrl: "https://www.deezer.com/track/1",
  durationSeconds: 229,
  explicit: false,
  likedAt: 100,
};

const backupText = JSON.stringify({
  app: "viber-library",
  version: 1,
  votes: { 1: "like" },
  liked: { 1: likedSong },
  disliked: {},
  saved: {
    abc: { id: "abc", title: "rainy sunday", basedOn: "a vibe", songs: [likedSong], savedAt: 1, updatedAt: 2 },
  },
  recent: [],
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function restore(name: string, text: string) {
  const input = screen.getByLabelText("Backup file to restore") as HTMLInputElement;
  await act(async () => fireEvent.change(input, { target: { files: [new File([text], name)] } }));
}

describe("LibraryBackup", () => {
  it("restores a backup into an empty browser and says what it added", async () => {
    render(<LibraryBackup />);

    await restore("viber-library-2026-12-08.json", backupText);

    await screen.findByText("Added 1 liked song and 1 saved playlist.");
    expect(JSON.parse(localStorage.getItem("voober.liked")!)[1].title).toBe("No Surprises");
    expect(JSON.parse(localStorage.getItem("voober.saved")!).abc.title).toBe("rainy sunday");
    expect(JSON.parse(localStorage.getItem("voober.votes")!)).toEqual({ 1: "like" });
  });

  it("says a second restore of the same file added nothing", async () => {
    render(<LibraryBackup />);
    await restore("backup.json", backupText);
    await screen.findByText(/^Added/);

    await restore("backup.json", backupText);

    await screen.findByText("Everything in that backup was already here.");
  });

  it("changes nothing when the file isn't a Viber backup", async () => {
    render(<LibraryBackup />);

    await restore("songs.csv", "Title,Artist\r\nDreams,Fleetwood Mac");

    await screen.findByText(/“songs.csv” isn't a Viber backup, so nothing changed/);
    expect(localStorage.getItem("voober.liked")).toBeNull();
  });

  it("downloads a backup another browser can restore", async () => {
    localStorage.setItem("voober.liked", JSON.stringify({ 1: likedSong }));
    localStorage.setItem("voober.votes", JSON.stringify({ 1: "like" }));
    let file: Blob | undefined;
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
      file = blob as Blob;
      return "blob:test";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<LibraryBackup />);

    fireEvent.click(screen.getByRole("button", { name: "Download backup" }));

    expect(screen.getByText(/^Downloaded viber-library-\d{4}-\d{2}-\d{2}\.json with 1 liked song\./)).toBeTruthy();
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(file!);
    });

    localStorage.clear();
    await restore("backup.json", text);
    await waitFor(() => expect(JSON.parse(localStorage.getItem("voober.liked") ?? "{}")[1]?.title).toBe("No Surprises"));
  });

  it("with nothing to back up, only offers to restore a file", () => {
    render(<LibraryBackup />);

    expect(screen.getByText("Have a backup file? Restore it")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Download backup" })).toBeNull();
    expect(screen.getByRole("button", { name: "Restore from a backup" })).toBeTruthy();
  });
});

describe("LibraryBackup before the page is running in the browser", () => {
  it("holds its place with an invisible stand-in, not wording that switches once the library is read", () => {
    const html = renderToString(<LibraryBackup />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("Restore it");
    expect(html).not.toContain("<details");
  });
});
