import { describe, expect, it } from "vitest";
import {
  canGoBack,
  FIRST_PLAYLIST_STEP,
  forgetTutorialFinished,
  hasFinishedTutorial,
  isSharedPlaylistLink,
  rememberTutorialFinished,
  TUTORIAL_STEPS,
  tutorialStep,
  type TutorialState,
} from "./tutorial";

/** A stand-in for the browser's localStorage. */
function fakeStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

const start: TutorialState = { step: 0, finished: false };
const lastStep = TUTORIAL_STEPS.length - 1;

describe("tutorial steps", () => {
  it("starts on the home page with the visitor making a playlist from their own vibe, or Surprise me", () => {
    const first = TUTORIAL_STEPS[0];
    expect(first.page).toBe("home");
    expect(first.target).toBe("start");
    expect(first.waitForTap).toBe(true);
    expect(first.text).toContain("Make playlist");
    expect(first.text).toContain("Surprise me");
  });

  it("has the visitor tap Play all, so the music starts during the tour", () => {
    const listen = TUTORIAL_STEPS.find((step) => step.title === "Listen");
    expect(listen?.target).toBe("play");
    expect(listen?.waitForTap).toBe(true);
    expect(listen?.text).toContain("Tap Play all");
  });

  it("only points at Save, so the tour never saves a playlist the visitor didn't choose", () => {
    const keep = TUTORIAL_STEPS.find((step) => step.text.includes("Save"));
    expect(keep?.target).toBe("keep");
    expect(keep?.waitForTap).toBe(false);
    expect(TUTORIAL_STEPS.filter((step) => step.waitForTap).map((step) => step.target)).toEqual(["start", "play"]);
  });

  it("explains each main button, on the playlist it made", () => {
    const playlistSteps = TUTORIAL_STEPS.filter((step) => step.page === "playlist");
    const words = playlistSteps.map((step) => `${step.title} ${step.text}`).join(" ");
    for (const button of ["fit", "Play all", "Shuffle", "Like", "Dislike", "More", "Swap", "Trash", "Pin", "Tune it", "Refine it", "Save"]) {
      expect(words, button).toContain(button);
    }
  });

  it("shows the menu so visitors know every other page, without getting longer", () => {
    const menuStep = TUTORIAL_STEPS.find((step) => step.target === "nav");
    expect(menuStep).toBeDefined();
    for (const page of ["vibe", "songs", "artists", "genre", "Explore", "Liked songs", "Saved playlists"]) {
      expect(menuStep?.text, page).toContain(page);
    }
    expect(TUTORIAL_STEPS.length).toBeLessThanOrEqual(7);
  });

  it("tells visitors how to replay it", () => {
    expect(TUTORIAL_STEPS[lastStep].text).toContain("Replay the tutorial");
  });

  it("ends on the menu, the way to everything else", () => {
    expect(TUTORIAL_STEPS[lastStep].target).toBe("nav");
  });
});

describe("moving through the tutorial", () => {
  it("Next moves one step on a step that doesn't wait for a tap", () => {
    expect(tutorialStep({ step: 1, finished: false }, "next")).toEqual({ step: 2, finished: false });
  });

  it("Next does nothing on a step waiting for a tap", () => {
    expect(tutorialStep(start, "next")).toEqual(start);
  });

  it("tapping the lit button moves on", () => {
    expect(tutorialStep(start, "tapped")).toEqual({ step: 1, finished: false });
  });

  it("tapping on a Next step doesn't skip ahead", () => {
    expect(tutorialStep({ step: 1, finished: false }, "tapped")).toEqual({ step: 1, finished: false });
  });

  it("Back goes to the previous step on the same page, but not back to the home page", () => {
    expect(tutorialStep({ step: 2, finished: false }, "back")).toEqual({ step: 1, finished: false });
    expect(canGoBack(lastStep)).toBe(true);
    expect(canGoBack(1)).toBe(false);
    expect(tutorialStep({ step: 1, finished: false }, "back")).toEqual({ step: 1, finished: false });
    expect(canGoBack(0)).toBe(false);
  });

  it("Back never returns to a button already tapped (tapping Play all again would stop the music)", () => {
    for (let step = 1; step <= lastStep; step++) {
      if (TUTORIAL_STEPS[step - 1].waitForTap) expect(canGoBack(step), `step ${step + 1}`).toBe(false);
    }
  });

  it("Skip ends it from any step", () => {
    for (let step = 0; step <= lastStep; step++) {
      expect(tutorialStep({ step, finished: false }, "skip").finished).toBe(true);
    }
  });

  it("Try another goes back to the home page's first step when the playlist couldn't be made", () => {
    expect(tutorialStep({ step: 1, finished: false }, "restart")).toEqual(start);
  });

  it("Next on the last step finishes it", () => {
    expect(tutorialStep({ step: lastStep, finished: false }, "next").finished).toBe(true);
  });
});

describe("showing it once", () => {
  it("shows to someone who has never been here", () => {
    expect(hasFinishedTutorial(() => fakeStorage())).toBe(false);
  });

  it("stays gone after finishing or skipping, even after a reload", () => {
    const storage = fakeStorage();
    rememberTutorialFinished(() => storage);
    expect(hasFinishedTutorial(() => storage)).toBe(true);
  });

  it("Replay the tutorial makes it show again", () => {
    const storage = fakeStorage();
    rememberTutorialFinished(() => storage);
    forgetTutorialFinished(() => storage);
    expect(hasFinishedTutorial(() => storage)).toBe(false);
  });

  it("still works when the browser blocks storage", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(hasFinishedTutorial(() => blocked)).toBe(false);
    expect(() => rememberTutorialFinished(() => blocked)).not.toThrow();
    expect(() => forgetTutorialFinished(() => blocked)).not.toThrow();
  });

  it("still works when reading localStorage itself throws, as Chrome and Edge do with site data blocked", () => {
    // Before, the home page and shared playlist links showed "This page couldn't load" there.
    const denied = (): Storage => {
      throw new DOMException("Access is denied for this document.", "SecurityError");
    };
    expect(hasFinishedTutorial(denied)).toBe(false);
    expect(() => rememberTutorialFinished(denied)).not.toThrow();
    expect(() => forgetTutorialFinished(denied)).not.toThrow();
  });
});

describe("shared playlist links, which offer the tour instead of starting it", () => {
  it("knows every kind of shared playlist link", () => {
    expect(isSharedPlaylistLink("/vibe", "?v=rainy%20day")).toBe(true);
    expect(isSharedPlaylistLink("/songs", "?seeds=3135556,1109731&vibe=sad")).toBe(true);
    expect(isSharedPlaylistLink("/artists", "?artists=27")).toBe(true);
    expect(isSharedPlaylistLink("/genres", "?genre=152")).toBe(true);
  });

  it("doesn't count a playlist page with no playlist in its link, or other pages", () => {
    expect(isSharedPlaylistLink("/vibe", "")).toBe(false);
    expect(isSharedPlaylistLink("/vibe", "?v=%20%20")).toBe(false);
    expect(isSharedPlaylistLink("/songs", "?v=rainy")).toBe(false);
    for (const page of ["/", "/explore", "/liked", "/saved", "/how-it-works"]) {
      expect(isSharedPlaylistLink(page, "?v=rainy"), page).toBe(false);
    }
  });

  it("starts the offered tour at the fit score, on the playlist already there", () => {
    expect(TUTORIAL_STEPS[FIRST_PLAYLIST_STEP].target).toBe("fit");
  });
});
