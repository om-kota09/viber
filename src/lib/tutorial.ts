// The first-visit tutorial: an overlay that lights up one real button at a time and says what it
// does. It starts on the home page, has the visitor make a playlist, then walks through it. A
// shared playlist link offers it instead of starting it, so the friend sees the songs first.

// Kept from the app's earlier name, VooBer, so people who saw the tutorial don't see it again.
const TUTORIAL_KEY = "voober.tutorial";

export type TutorialStepInfo = {
  /** Where the step's button is: the home page, or any page showing a finished playlist. */
  page: "home" | "playlist";
  /** The data-tour name of the element (or area) to light up. */
  target: string;
  title: string;
  text: string;
  /**
   * True when the visitor goes on by using what's lit (tapping a button or link in it, or sending
   * its form) instead of pressing Next.
   */
  waitForTap: boolean;
};

export const TUTORIAL_STEPS: TutorialStepInfo[] = [
  {
    page: "home",
    target: "start",
    title: "Make your first playlist",
    text: "Type how you want to feel and press Make playlist, or tap Surprise me.",
    waitForTap: true,
  },
  {
    page: "playlist",
    target: "fit",
    title: "The fit score",
    text: "Each song says how sure Viber is that it fits the vibe. More listeners filing it under this vibe means a higher fit.",
    waitForTap: false,
  },
  {
    page: "playlist",
    target: "play",
    title: "Listen",
    text: "Tap Play all to hear it. Shuffle plays the songs in a random order.",
    waitForTap: true,
  },
  {
    page: "playlist",
    target: "votes",
    title: "Teach it your taste",
    text: "Like and Dislike teach Viber your taste. More holds Swap for another, Trash and Pin.",
    waitForTap: false,
  },
  {
    page: "playlist",
    target: "tune",
    title: "Change it",
    text: "Tune it sets the era, well-known hits or deep cuts, the feel (upbeat, calm…), genres to skip and clean lyrics. Refine it, under the playlist buttons, does the same in your own words, like “no rap, calmer”.",
    waitForTap: false,
  },
  {
    page: "playlist",
    target: "keep",
    title: "Keep it or share it",
    text: "Save keeps it under Saved. Share copies a link or the song list, or sends it to a music app.",
    waitForTap: false,
  },
  {
    page: "playlist",
    target: "nav",
    title: "You're all set",
    text: "The menu makes playlists from a vibe you type, songs, artists or a genre, or a ready-made one in Explore. Liked songs and Saved playlists keep your music. Replay the tutorial is at the bottom of any page.",
    waitForTap: false,
  },
];

/** The link setting each playlist page reads its playlist from, so a shared link makes it at once. */
const SHARED_PLAYLIST_LINKS: Record<string, string> = {
  "/vibe": "v",
  "/songs": "seeds",
  "/artists": "artists",
  "/genres": "genre",
};

/** True on a playlist page whose link names its playlist, like a link a friend shared. */
export function isSharedPlaylistLink(pathname: string, search: string): boolean {
  const linkSetting = SHARED_PLAYLIST_LINKS[pathname];
  return Boolean(linkSetting && new URLSearchParams(search).get(linkSetting)?.trim());
}

/** The first step on a playlist, where the tour starts when a shared link's offer is taken. */
export const FIRST_PLAYLIST_STEP = TUTORIAL_STEPS.findIndex((step) => step.page === "playlist");

export type TutorialState = { step: number; finished: boolean };
/** "restart" goes back to the first step, for when the playlist it asked for couldn't be made. */
export type TutorialAction = "next" | "back" | "tapped" | "skip" | "restart";

/**
 * Back only goes to an earlier step whose button is still on screen (not back to the home page),
 * and never to one that asked for a tap: that button has already done its job (tapping Play all
 * again would stop the music it started).
 */
export function canGoBack(step: number): boolean {
  if (step === 0) return false;
  const previous = TUTORIAL_STEPS[step - 1];
  return previous.page === TUTORIAL_STEPS[step].page && !previous.waitForTap;
}

/** Where the tutorial goes after the visitor presses Next, Back or Skip, or taps the lit button. */
export function tutorialStep(state: TutorialState, action: TutorialAction): TutorialState {
  if (state.finished) return state;
  const current = TUTORIAL_STEPS[state.step];
  const forward = () =>
    state.step + 1 < TUTORIAL_STEPS.length ? { step: state.step + 1, finished: false } : { ...state, finished: true };
  switch (action) {
    case "skip":
      return { ...state, finished: true };
    case "restart":
      return { step: 0, finished: false };
    case "back":
      return canGoBack(state.step) ? { step: state.step - 1, finished: false } : state;
    case "next":
      return current.waitForTap ? state : forward();
    case "tapped":
      return current.waitForTap ? forward() : state;
  }
}

// Each helper takes a function that returns the storage, called inside its try: when site data is
// blocked, Chrome and Edge throw on reading `window.localStorage` itself, not only on its methods.

/** True once this browser has finished or skipped the tutorial. Blocked storage counts as a first visit. */
export function hasFinishedTutorial(storage: () => Pick<Storage, "getItem">): boolean {
  try {
    return storage().getItem(TUTORIAL_KEY) !== null;
  } catch {
    return false;
  }
}

/** Forgets that this browser finished the tutorial, so it starts again (Replay the tutorial). */
export function forgetTutorialFinished(storage: () => Pick<Storage, "removeItem">): void {
  try {
    storage().removeItem(TUTORIAL_KEY);
  } catch {
    // Storage blocked: it already counts as a first visit.
  }
}

/**
 * The event Replay the tutorial sends, so the tutorial starts again without a reload. A shared
 * link's offer sends it too, with the step to start at as its detail.
 */
export const TUTORIAL_REPLAY_EVENT = "voober:replay-tutorial";

/** Remembers that this browser finished or skipped the tutorial, so it doesn't show again. */
export function rememberTutorialFinished(storage: () => Pick<Storage, "setItem">): void {
  try {
    storage().setItem(TUTORIAL_KEY, "done");
  } catch {
    // Storage blocked: the tutorial ends for now and may show again next visit.
  }
}
