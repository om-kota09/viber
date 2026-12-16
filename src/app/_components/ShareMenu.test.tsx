// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makePlaylistCard } from "@/lib/playlistCard";
import { downloadFile } from "./downloadFile";
import ShareMenu, { type ShareSend } from "./ShareMenu";

vi.mock("./downloadFile", () => ({ downloadFile: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.mocked(downloadFile).mockReset();
  for (const name of ["share", "canShare"] as const) delete (navigator as Partial<Navigator>)[name];
});

function renderMenu() {
  render(
    <ShareMenu>
      <button type="button">Copy link</button>
    </ShareMenu>,
  );
  return screen.getByRole("button", { name: /Share & export/ });
}

describe("ShareMenu", () => {
  it("hides the sharing buttons until it's pressed, then shows them under it", () => {
    const toggle = renderMenu();
    expect(screen.queryByRole("button", { name: "Copy link" })).toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(toggle);

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const panel = screen.getByRole("group", { name: "Share and export" });
    expect(toggle.getAttribute("aria-controls")).toBe(panel.id);
    expect(screen.getByRole("button", { name: "Copy link" })).toBeTruthy();
  });

  it("stays open after a button inside is used, so its message stays in view", () => {
    const toggle = renderMenu();
    fireEvent.click(toggle);

    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));

    expect(screen.getByRole("button", { name: "Copy link" })).toBeTruthy();
  });

  it("closes on a second press, or on Escape with focus back on the toggle", () => {
    const toggle = renderMenu();
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(screen.queryByRole("group")).toBeNull();

    fireEvent.click(toggle);
    const inside = screen.getByRole("button", { name: "Copy link" });
    inside.focus();
    fireEvent.keyDown(inside, { key: "Escape" });

    expect(screen.queryByRole("group")).toBeNull();
    expect(document.activeElement).toBe(toggle);
  });
});

/** Gives the browser a share sheet that answers as `share` does. */
function stubShareSheet(share: (data: ShareData) => Promise<void>, canShareFiles = false) {
  const shareSpy = vi.fn(share);
  Object.defineProperty(navigator, "share", { value: shareSpy, configurable: true });
  Object.defineProperty(navigator, "canShare", { value: vi.fn(() => canShareFiles), configurable: true });
  return shareSpy;
}

function abortError() {
  return new DOMException("Share canceled", "AbortError");
}

const LINK = "https://viberapp.vercel.app/vibe?v=late%20night%20drive";

function renderWithSend(onFallback = vi.fn()) {
  const send = (): ShareSend => ({
    title: "late night drive",
    text: "12 songs for “late night drive”, picked by Viber",
    url: LINK,
    onFallback,
  });
  render(
    <ShareMenu send={send}>
      <button type="button">Copy link</button>
    </ShareMenu>,
  );
  fireEvent.click(screen.getByRole("button", { name: /Share & export/ }));
  return onFallback;
}

describe("Send to…", () => {
  it("isn't offered where the browser has no share sheet", () => {
    renderWithSend();
    expect(screen.queryByRole("button", { name: "Send to…" })).toBeNull();
    expect(screen.getByRole("button", { name: "Copy link" })).toBeTruthy();
  });

  it("opens the share sheet with the playlist's title, a line about it and its link", async () => {
    const share = stubShareSheet(async () => {});
    renderWithSend();

    fireEvent.click(screen.getByRole("button", { name: "Send to…" }));

    expect(share).toHaveBeenCalledWith({
      title: "late night drive",
      text: "12 songs for “late night drive”, picked by Viber",
      url: LINK,
    });
  });

  it("says nothing when the share sheet is closed without sending", async () => {
    const share = stubShareSheet(() => Promise.reject(abortError()));
    const onFallback = renderWithSend();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send to…" })));

    expect(share).toHaveBeenCalled();
    expect(onFallback).not.toHaveBeenCalled();
    expect(screen.getByRole("group").textContent).not.toContain("Couldn");
  });

  it("copies the link instead when the share sheet fails", async () => {
    stubShareSheet(() => Promise.reject(new DOMException("Not allowed", "NotAllowedError")));
    const onFallback = renderWithSend();

    fireEvent.click(screen.getByRole("button", { name: "Send to…" }));

    await waitFor(() => expect(onFallback).toHaveBeenCalledOnce());
  });
});

describe("Share as image", () => {
  const card = () =>
    makePlaylistCard({
      title: "late night drive",
      songs: [{ title: "Starboy", artist: "The Weeknd", durationSeconds: 230, fitScore: 0.88 }],
    });

  let onPhone = false;
  beforeEach(() => {
    onPhone = false;
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(pointer: coarse)" && onPhone }));
  });

  function stubPicture(response: () => Promise<Response>) {
    const fetchSpy = vi.fn(response);
    vi.stubGlobal("fetch", fetchSpy);
    return fetchSpy;
  }

  const picture = () => Promise.resolve(new Response(new Blob(["png"], { type: "image/png" }), { status: 200 }));

  function renderWithCard() {
    render(
      <ShareMenu card={card}>
        <button type="button">Copy song list</button>
      </ShareMenu>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Share & export/ }));
    return screen.getByRole("button", { name: "Share as image" });
  }

  it("says it's working while the picture is made, then saves it on a computer", async () => {
    let finish: (response: Response) => void = () => {};
    const fetchSpy = stubPicture(() => new Promise((resolve) => (finish = resolve)));
    const button = renderWithCard();

    fireEvent.click(button);

    expect(button.textContent).toContain("Making image…");
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/card");
    expect(JSON.parse(String(init.body))).toMatchObject({ title: "late night drive", songs: [{ title: "Starboy", fit: 0.88 }] });

    await act(async () => finish(await picture()));

    await waitFor(() => expect(downloadFile).toHaveBeenCalledOnce());
    const [name, saved] = vi.mocked(downloadFile).mock.calls[0];
    expect(name).toBe("viber-late-night-drive.png");
    expect(saved).toBeInstanceOf(Blob);
    expect(screen.getByText("Image saved as viber-late-night-drive.png.")).toBeTruthy();
    expect(button.textContent).toContain("Share as image");
  });

  it("opens the share sheet with the picture on a phone that can share files", async () => {
    onPhone = true;
    stubPicture(picture);
    const share = stubShareSheet(async () => {}, true);
    const button = renderWithCard();

    fireEvent.click(button);

    await waitFor(() => expect(share).toHaveBeenCalledOnce());
    const shared = share.mock.calls[0][0];
    expect(shared.files?.[0]).toBeInstanceOf(File);
    expect(shared.files?.[0].name).toBe("viber-late-night-drive.png");
    expect(downloadFile).not.toHaveBeenCalled();
  });

  it("saves the picture on a phone whose share sheet can't take files", async () => {
    onPhone = true;
    stubPicture(picture);
    const share = stubShareSheet(async () => {}, false);

    fireEvent.click(renderWithCard());

    await waitFor(() => expect(downloadFile).toHaveBeenCalledOnce());
    expect(share).not.toHaveBeenCalled();
  });

  it("says so in the panel when the picture couldn't be made", async () => {
    stubPicture(() => Promise.resolve(new Response("{}", { status: 500 })));

    fireEvent.click(renderWithCard());

    expect(await screen.findByText("Couldn't make the image. Try again.")).toBeTruthy();
    expect(downloadFile).not.toHaveBeenCalled();
  });
});
