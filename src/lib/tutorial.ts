// The first-visit tutorial: an overlay that lights up one real button at a time and says what it
// does. It starts on the home page, has the visitor make a playlist, then walks through it.

// Kept from the app's earlier name, VooBer, so people who saw the tutorial don't see it again.
const TUTORIAL_KEY = "voober.tutorial";

export type TutorialStepInfo = {
  /** Where the step's button is: the home page, or any page showing a finished playlist. */
  page: "home" | "playlist";
  /** The data-tour name of the element to light up, or null for a card in the middle of the screen. */
  target: string | null;
  title: string;
  text: string;
  /** True when the visitor must tap the lit button to go on, instead of pressing Next. */
  waitForTap: boolean;
};

export const TUTORIAL_STEPS: TutorialStepInfo[] = [
  {
    page: "home",
    target: "surprise",
    title: "Make your first playlist",
    text: "Tap 🎲 Surprise me and Viber picks a mood and makes a playlist of real songs for it.",
    waitForTap: true,
  },
  {
    page: "playlist",
    target: "fit",
    title: "The fit score",
    text: "Each song says how sure Viber is that it fits the vibe. More listeners filing it under this mood means a higher fit.",
    waitForTap: false,
  },
  {
    page: "playlist",
    target: "play",
    title: "Listen",
    text: "▶ Play all plays a 30-second preview of every song in order. 🔀 Shuffle plays them in a random order.",
    waitForTap: false,
  },
  {
    page: "playlist",
    target: "votes",
    title: "Teach it your taste",
    text: "👍 Like saves a song to Liked songs. 👎 Dislike keeps it out of your next playlists. 🗑 Trash swaps it for a new song and counts as a dislike. ↻ Redo just swaps it.",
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
    target: "save",
    title: "Keep it",
    text: "Tap 💾 Save playlist to keep this playlist. You'll find it under Saved.",
    waitForTap: true,
  },
  {
    page: "playlist",
    target: "nav",
    title: "Everything else",
    text: "Make a playlist from a mood you type, songs, artists or a genre, or tap a ready-made one in Explore. Liked songs and Saved playlists keep your music.",
    waitForTap: false,
  },
  {
    page: "playlist",
    target: null,
    title: "You're all set",
    text: "Tap any song's ▶ to hear it. Want this tour again? Tap Replay the tutorial at the bottom of any page.",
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

/**
 * Which step a first visit starts the tutorial at: the first step on the home page, the first
 * playlist step on a shared playlist link (its playlist is already being made, so there's
 * nothing to tap), and null anywhere else, where there's nothing for it to point at.
 */
export function tutorialStartStep(pathname: string, search: string): number | null {
  if (pathname === "/") return 0;
  const linkSetting = SHARED_PLAYLIST_LINKS[pathname];
  if (!linkSetting || !new URLSearchParams(search).get(linkSetting)?.trim()) return null;
  return TUTORIAL_STEPS.findIndex((step) => step.page === "playlist");
}

export type TutorialState = { step: number; finished: boolean };
/** "restart" goes back to the first step, for when the playlist it asked for couldn't be made. */
export type TutorialAction = "next" | "back" | "tapped" | "skip" | "restart";

/**
 * Back only goes to an earlier step whose button is still on screen (not back to the home page),
 * and never to one that asked for a tap: that button has already done its job (Save turns into
 * a greyed-out “✓ Saved”), so tapping it again could leave the visitor stuck.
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

/** The event Replay the tutorial sends, so the tutorial starts again without a reload. */
export const TUTORIAL_REPLAY_EVENT = "voober:replay-tutorial";

/** Remembers that this browser finished or skipped the tutorial, so it doesn't show again. */
export function rememberTutorialFinished(storage: () => Pick<Storage, "setItem">): void {
  try {
    storage().setItem(TUTORIAL_KEY, "done");
  } catch {
    // Storage blocked: the tutorial ends for now and may show again next visit.
  }
}
