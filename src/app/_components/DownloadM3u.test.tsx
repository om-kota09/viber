// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DownloadM3u from "./DownloadM3u";

const songs = [
  { id: 3135556, title: "No Surprises", artist: "Radiohead", durationSeconds: 229 },
  { id: 916424, title: "Dreams", artist: "Fleetwood Mac", durationSeconds: 257 },
];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Catches the file the button hands the browser: its name and its contents. */
function catchDownload() {
  const caught: { name?: string; blob?: Blob } = {};
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    caught.blob = blob as Blob;
    return "blob:test";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    caught.name = this.download;
  });
  return caught;
}

function readText(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.readAsText(blob);
  });
}

describe("DownloadM3u", () => {
  it("downloads the songs shown as an M3U playlist named after the playlist", async () => {
    const caught = catchDownload();
    render(<DownloadM3u title="rainy sunday" songs={songs} />);

    fireEvent.click(screen.getByRole("button", { name: "⬇ Download M3U" }));

    expect(caught.name).toBe("rainy-sunday-viber.m3u8");
    expect(caught.blob?.type).toBe("audio/x-mpegurl;charset=utf-8");
    expect(await readText(caught.blob!)).toBe(
      "#EXTM3U\n#PLAYLIST:rainy sunday\n#EXTINF:229,Radiohead - No Surprises\nhttps://www.deezer.com/track/3135556\n" +
        "#EXTINF:257,Fleetwood Mac - Dreams\nhttps://www.deezer.com/track/916424\n",
    );
    expect(screen.getByRole("button", { name: "✓ M3U downloaded" })).toBeTruthy();
  });

  it("says so when the browser can't make the file", () => {
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(<DownloadM3u title="rainy sunday" songs={songs} />);

    fireEvent.click(screen.getByRole("button", { name: "⬇ Download M3U" }));

    expect(screen.getByRole("alert").textContent).toContain("Couldn't download here");
  });
});
