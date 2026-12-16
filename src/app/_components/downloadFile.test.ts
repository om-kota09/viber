// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadFile } from "./downloadFile";

afterEach(() => {
  vi.restoreAllMocks();
});

/** Catches the file handed to the download link, and the name it's saved under. */
function watchDownloads() {
  const files: Blob[] = [];
  const names: string[] = [];
  URL.createObjectURL = vi.fn((file: Blob) => {
    files.push(file);
    return "blob:saved";
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download);
  });
  return { files, names };
}

describe("downloadFile", () => {
  it("saves text as a file of the type given", () => {
    const { files, names } = watchDownloads();

    downloadFile("songs-viber.csv", "a,b", "text/csv");

    expect(names).toEqual(["songs-viber.csv"]);
    expect(files[0].type).toBe("text/csv");
    expect(files[0].size).toBe(3);
  });

  it("saves a file that's already made, like Share as image's picture, as it is", () => {
    const { files, names } = watchDownloads();
    const picture = new Blob(["png"], { type: "image/png" });

    downloadFile("viber-late-night-drive.png", picture);

    expect(names).toEqual(["viber-late-night-drive.png"]);
    expect(files[0]).toBe(picture);
  });
});
