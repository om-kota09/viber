// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePreview, type PreviewSong } from "./usePreview";

/** Stands in for the browser's audio: plays at once, and can be told a song ended. */
class FakeAudio {
  static made: FakeAudio[] = [];
  paused = true;
  currentTime = 0;
  duration = 30;
  private listeners = new Map<string, (() => void)[]>();
  constructor(public src: string) {
    FakeAudio.made.push(this);
  }
  addEventListener(name: string, listener: () => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener]);
  }
  removeEventListener() {}
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  fire(name: string) {
    for (const listener of this.listeners.get(name) ?? []) listener();
  }
}

const fresh = (id: number): PreviewSong => ({ id, previewUrl: `https://cdn.example/${id}.mp3` });
// A link that expired long ago, so the player asks /api/preview for a new one first.
const stale = (id: number): PreviewSong => ({ id, previewUrl: `https://cdn.example/${id}.mp3?hdnea=exp=1000~acl=x` });

let answerPreview: () => void;

beforeEach(() => {
  FakeAudio.made = [];
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (url: string) =>
        new Promise<Response>((resolve) => {
          answerPreview = () => resolve(Response.json({ previewUrl: `https://cdn.example/new-${url.split("=")[1]}.mp3` }));
        }),
    ),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("usePreview while the next song's link loads", () => {
  it("doesn't pause or carry on from the old song, and plays the new one unpaused", async () => {
    const songs = [fresh(1), stale(2), fresh(3)];
    const { result } = renderHook(() => usePreview());
    await act(async () => result.current.playAll(() => songs));
    const first = FakeAudio.made[0];
    expect(first.paused).toBe(false);

    act(() => result.current.next()); // Song 2 needs a new link, which hasn't come yet.
    expect(result.current.playingId).toBe(2);
    expect(result.current.audio).toBeNull();

    act(() => result.current.pauseResume()); // Nothing to pause yet.
    act(() => first.fire("ended")); // The old song's end mustn't jump to song 3.
    expect(result.current.paused).toBe(false);
    expect(first.paused).toBe(true);
    expect(FakeAudio.made).toHaveLength(1);

    await act(async () => answerPreview());
    expect(FakeAudio.made).toHaveLength(2);
    expect(FakeAudio.made[1].src).toBe("https://cdn.example/new-2.mp3");
    expect(FakeAudio.made[1].paused).toBe(false);
    expect(result.current.playingId).toBe(2);
    expect(result.current.paused).toBe(false);
  });
});

describe("two lists with their own player on one page", () => {
  it("starting one stops the other, so only one preview plays", async () => {
    const liked = renderHook(() => usePreview());
    const madeFromLikes = renderHook(() => usePreview());

    await act(async () => liked.result.current.toggle(fresh(1)));
    await act(async () => madeFromLikes.result.current.toggle(fresh(7)));

    expect(FakeAudio.made[0].paused).toBe(true);
    expect(liked.result.current.playingId).toBeNull();
    expect(madeFromLikes.result.current.playingId).toBe(7);
    expect(FakeAudio.made[1].paused).toBe(false);
  });
});
