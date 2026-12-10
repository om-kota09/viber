// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DownloadCsv from "./DownloadCsv";

const songs = [
  { title: "No Surprises", artist: "Radiohead", album: "OK Computer" },
  { title: "Dreams", artist: "Fleetwood Mac", album: "Rumours" },
];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Catches the file the button hands the browser: its name and its text. */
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

/** The file's text, byte order mark kept (jsdom's Blob has no text() or arrayBuffer()). */
function readBytes(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new TextDecoder("utf-8", { ignoreBOM: true }).decode(reader.result as ArrayBuffer));
    reader.readAsArrayBuffer(blob);
  });
}

describe("DownloadCsv", () => {
  it("downloads the songs shown as a CSV named after the playlist", async () => {
    const caught = catchDownload();
    render(<DownloadCsv title="rainy sunday" songs={songs} />);

    fireEvent.click(screen.getByRole("button", { name: "⬇ Download CSV" }));

    expect(caught.name).toBe("rainy-sunday-viber.csv");
    expect(caught.blob?.type).toBe("text/csv;charset=utf-8");
    const text = await readBytes(caught.blob!);
    // Starts with a byte order mark, so Excel reads it as UTF-8.
    expect(text).toBe("\uFEFFTitle,Artist,Album\r\nNo Surprises,Radiohead,OK Computer\r\nDreams,Fleetwood Mac,Rumours\r\n");
    expect(screen.getByRole("button", { name: "✓ CSV downloaded" })).toBeTruthy();
  });

  it("offers the download again once the songs change", () => {
    catchDownload();
    const { rerender } = render(<DownloadCsv title="rainy sunday" songs={songs} />);
    fireEvent.click(screen.getByRole("button", { name: "⬇ Download CSV" }));

    rerender(<DownloadCsv title="rainy sunday" songs={songs.slice(1)} />);

    expect(screen.getByRole("button", { name: "⬇ Download CSV" })).toBeTruthy();
  });

  it("says so, instead of claiming it downloaded, when the browser can't make the file", () => {
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(<DownloadCsv title="rainy sunday" songs={songs} />);

    fireEvent.click(screen.getByRole("button", { name: "⬇ Download CSV" }));

    expect(screen.getByRole("alert").textContent).toContain("Couldn't download here");
    expect(screen.queryByRole("button", { name: "✓ CSV downloaded" })).toBeNull();
  });
});
