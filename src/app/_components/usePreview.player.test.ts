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
  preload = "";
  error = null;
  // Set when a prepared song is let go, which stops it loading.
  discarded = false;
  private listeners = new Map<string, (() => void)[]>();
  constructor(public src = "") {
    FakeAudio.made.push(this);
  }
  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }
  load() {
    this.discarded = this.src === "";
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
  /** Plays on to `seconds`, as the browser reports while a song plays. */
  playTo(seconds: number) {
    this.currentTime = seconds;
    this.fire("timeupdate");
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

describe("usePreview's Play all without gaps", () => {
  it("loads the next song 8 seconds before the end, and starts it on ended without asking for a link again", async () => {
    const songs = [fresh(1), stale(2), fresh(3)];
    const { result } = renderHook(() => usePreview());
    await act(async () => result.current.playAll(() => songs));
    const first = FakeAudio.made[0];

    act(() => first.playTo(15));
    expect(fetch).not.toHaveBeenCalled();
    act(() => first.playTo(22));
    act(() => first.playTo(22.25)); // Still once, however often the time moves on.
    expect(fetch).toHaveBeenCalledOnce();
    await act(async () => answerPreview());
    expect(FakeAudio.made).toHaveLength(2);
    const prepared = FakeAudio.made[1];
    expect(prepared.preload).toBe("auto");
    expect(prepared.src).toBe("https://cdn.example/new-2.mp3");
    expect(prepared.paused).toBe(true);

    act(() => first.fire("ended"));

    expect(prepared.paused).toBe(false);
    expect(result.current.playingId).toBe(2);
    expect(result.current.audio).toBe(prepared);
    expect(FakeAudio.made).toHaveLength(2);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("lets go of the song lined up next when it's trashed, and plays the new next one", async () => {
    let songs = [fresh(1), fresh(2), fresh(3)];
    const { result } = renderHook(() => usePreview());
    await act(async () => result.current.playAll(() => songs));
    const first = FakeAudio.made[0];
    await act(async () => first.playTo(23));
    const prepared = FakeAudio.made[1];
    expect(prepared.src).toBe("https://cdn.example/2.mp3");

    songs = [fresh(1), fresh(3)];
    act(() => result.current.skip(2));
    expect(prepared.discarded).toBe(true);
    expect(result.current.playingId).toBe(1);

    await act(async () => first.fire("ended"));
    expect(result.current.playingId).toBe(3);
    expect(prepared.paused).toBe(true);
    expect(FakeAudio.made.at(-1)?.src).toBe("https://cdn.example/3.mp3");
    expect(FakeAudio.made.at(-1)?.paused).toBe(false);
  });

  it("lets go of the song lined up next on Stop", async () => {
    const { result } = renderHook(() => usePreview());
    await act(async () => result.current.playAll(() => [fresh(1), fresh(2)]));
    await act(async () => FakeAudio.made[0].playTo(25));

    act(() => result.current.stop());

    expect(FakeAudio.made[1].discarded).toBe(true);
  });

  it("is loading until the song starts, and again while it waits for more", async () => {
    const { result } = renderHook(() => usePreview());
    await act(async () => result.current.toggle(fresh(1)));
    const player = FakeAudio.made[0];
    expect(result.current.loading).toBe(true);

    act(() => player.fire("playing"));
    expect(result.current.loading).toBe(false);
    act(() => player.fire("waiting"));
    expect(result.current.loading).toBe(true);
    act(() => player.fire("playing"));
    act(() => result.current.stop());
    expect(result.current.loading).toBe(false);
  });

  it("stops Play all cleanly when the browser refuses to play", async () => {
    const refuse = vi.spyOn(FakeAudio.prototype, "play").mockRejectedValue(new DOMException("No tap", "NotAllowedError"));
    const { result } = renderHook(() => usePreview());

    await act(async () => result.current.playAll(() => [fresh(1), fresh(2)]));

    expect(result.current.playingId).toBeNull();
    expect(result.current.playingAll).toBe(false);
    expect(FakeAudio.made).toHaveLength(1);
    refuse.mockRestore();
  });
});

describe("usePreview on the lock screen", () => {
  const handlers = new Map<string, MediaSessionActionHandler | null>();
  const setPositionState = vi.fn();
  let metadata: { artwork: MediaImage[] } | null = null;

  beforeEach(() => {
    handlers.clear();
    setPositionState.mockClear();
    vi.stubGlobal(
      "MediaMetadata",
      class {
        artwork: MediaImage[];
        constructor(init: { artwork: MediaImage[] }) {
          this.artwork = init.artwork;
        }
      },
    );
    Object.defineProperty(navigator, "mediaSession", {
      configurable: true,
      value: {
        set metadata(value: { artwork: MediaImage[] } | null) {
          metadata = value;
        },
        setActionHandler: (action: string, handler: MediaSessionActionHandler | null) => handlers.set(action, handler),
        setPositionState,
      },
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, "mediaSession");
  });

  it("moves through the song from the lock screen's progress bar, and keeps that bar in step", async () => {
    const { result } = renderHook(() => usePreview());
    await act(async () => result.current.toggle(fresh(1)));
    const player = FakeAudio.made[0];

    act(() => player.fire("loadedmetadata"));
    expect(setPositionState).toHaveBeenLastCalledWith({ duration: 30, position: 0, playbackRate: 1 });

    act(() => handlers.get("seekto")?.({ action: "seekto", seekTime: 12 }));
    expect(player.currentTime).toBe(12);
    expect(setPositionState).toHaveBeenLastCalledWith({ duration: 30, position: 12, playbackRate: 1 });

    setPositionState.mockClear();
    act(() => player.playTo(13));
    expect(setPositionState).not.toHaveBeenCalled(); // Only every few seconds while it plays.
    act(() => player.playTo(17.5));
    expect(setPositionState).toHaveBeenCalledOnce();
  });

  it("offers Deezer's 500px cover too, made from the 250px one the song has", async () => {
    const { result } = renderHook(() => usePreview());
    const cover = "https://cdn-images.dzcdn.net/images/cover/abc/250x250-000000-80-0-0.jpg";

    await act(async () => result.current.toggle({ ...fresh(1), artworkUrl: cover }));

    expect(metadata?.artwork.map((image) => image.sizes)).toEqual(["250x250", "500x500"]);
    expect(metadata?.artwork[1].src).toBe("https://cdn-images.dzcdn.net/images/cover/abc/500x500-000000-80-0-0.jpg");
  });

  it("clears its controls when playing stops", async () => {
    const { result } = renderHook(() => usePreview());
    await act(async () => result.current.toggle(fresh(1)));

    act(() => result.current.stop());

    expect(handlers.get("seekto")).toBeNull();
    expect(metadata).toBeNull();
  });
});
