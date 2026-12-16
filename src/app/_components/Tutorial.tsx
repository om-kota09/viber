"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  canGoBack,
  FIRST_PLAYLIST_STEP,
  hasFinishedTutorial,
  isSharedPlaylistLink,
  rememberTutorialFinished,
  TUTORIAL_REPLAY_EVENT,
  TUTORIAL_STEPS,
  tutorialStep,
  type TutorialAction,
  type TutorialState,
} from "@/lib/tutorial";
import styles from "../ui.module.css";
import { useHasHydrated } from "./library";
import { useFocusAfterRender } from "./useFocusAfterRender";

/** Room left around the lit button, so its outline isn't clipped. */
const HOLE_PADDING = 6;
/** The gap between the lit button and the caption card. */
const CARD_GAP = 12;

/** What Tab can reach inside a lit area, on steps where the visitor uses it. */
const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary";

/**
 * Set once the tour or its offer has shown in this tab, so a shared link doesn't offer the tour
 * mid-tour, or again on every playlist: with storage blocked, nothing else remembers it.
 */
let tourShownThisVisit = false;

type Box = { top: number; left: number; width: number; height: number };

/** The box around every element marked data-tour={name}, or null while none are on screen. */
function findTarget(name: string): Box | null {
  const boxes = [...document.querySelectorAll(`[data-tour="${name}"]`)]
    .map((element) => element.getBoundingClientRect())
    .filter((box) => box.width > 0 && box.height > 0);
  if (boxes.length === 0) return null;
  const top = Math.min(...boxes.map((box) => box.top)) - HOLE_PADDING;
  const left = Math.min(...boxes.map((box) => box.left)) - HOLE_PADDING;
  const bottom = Math.max(...boxes.map((box) => box.bottom)) + HOLE_PADDING;
  const right = Math.max(...boxes.map((box) => box.right)) + HOLE_PADDING;
  return { top, left, width: right - left, height: bottom - top };
}

/** The controls inside (or making up) every element marked data-tour={name}, in page order. */
function focusablesIn(name: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)].flatMap((element) =>
    element.matches(FOCUSABLE) ? [element] : [...element.querySelectorAll<HTMLElement>(FOCUSABLE)],
  );
}

function sameBox(a: Box | null, b: Box | null | undefined): boolean {
  return a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);
}

/**
 * The first-visit tutorial: dims the page, lights up one real button (or the home page's vibe
 * box) at a time with a caption, and blocks everything else until the visitor finishes or skips.
 */
export default function Tutorial() {
  const hydrated = useHasHydrated();
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<TutorialState | null>(null);
  // The step this visitor started at: the tour a shared link offers skips making a playlist, so
  // the count ("Step 1 of 6") starts there rather than at a step they never saw.
  const [firstStep, setFirstStep] = useState(0);
  // Where the lit button is, and which step found it, so a new step never shows an old box.
  // problem is the page's message when it couldn't make a playlist to point at.
  const [target, setTarget] = useState<{ step: number; box: Box | null; problem: string | null } | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  // It starts by itself the first time this browser visits the home page.
  // Not after a shared link's offer was shown this visit, even when storage couldn't remember it.
  if (
    hydrated &&
    state === null &&
    pathname === "/" &&
    !tourShownThisVisit &&
    !hasFinishedTutorial(() => window.localStorage)
  ) {
    setState({ step: 0, finished: false });
  }

  // Replay the tutorial (in the footer) starts it again from the first step; a shared link's
  // offer starts it at the playlist it's on.
  useEffect(() => {
    const replay = (event: Event) => {
      const startStep = event instanceof CustomEvent && typeof event.detail === "number" ? event.detail : 0;
      setState({ step: startStep, finished: false });
      setFirstStep(startStep);
    };
    window.addEventListener(TUTORIAL_REPLAY_EVENT, replay);
    return () => window.removeEventListener(TUTORIAL_REPLAY_EVENT, replay);
  }, []);

  const active = state !== null && !state.finished;
  const step = active ? TUTORIAL_STEPS[state.step] : null;

  useEffect(() => {
    if (active) tourShownThisVisit = true;
  }, [active]);

  const go = useCallback((action: TutorialAction) => {
    setState((current) => {
      if (!current) return current;
      const next = tutorialStep(current, action);
      if (next.finished) rememberTutorialFinished(() => window.localStorage);
      return next;
    });
  }, []);

  // Follow the lit button as the page loads, scrolls and resizes.
  const targetName = step?.target ?? null;
  const stepNumber = state?.step;
  useEffect(() => {
    if (!targetName || stepNumber === undefined) return;
    let frame = 0;
    let scrolled = false;
    let last: Box | null | undefined;
    let lastProblem: string | null = null;
    const follow = () => {
      const box = findTarget(targetName);
      // Bring it into view once, when it first shows up for this step.
      if (box && !scrolled) {
        scrolled = true;
        document.querySelector(`[data-tour="${targetName}"]`)?.scrollIntoView({ block: "center" });
      }
      const problem = box ? null : (document.querySelector("[data-tour-problem]")?.textContent ?? null);
      if (!sameBox(box, last) || problem !== lastProblem) {
        last = box;
        lastProblem = problem;
        setTarget({ step: stepNumber, box, problem });
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [targetName, stepNumber]);

  // On steps that wait for it, using what's lit moves on: a tap on a button or link in it, or
  // sending its form. Clicks and typing in the vibe box itself don't.
  const waitForTap = step?.waitForTap ?? false;
  useEffect(() => {
    if (!targetName || !waitForTap) return;
    const lit = `[data-tour="${targetName}"]`;
    const onClick = (event: MouseEvent) => {
      const control = event.target instanceof Element ? event.target.closest("a, button") : null;
      if (!control?.closest(lit)) return;
      // A form's own button goes on when the form is sent, so a box the browser refuses as
      // empty doesn't move the tutorial on with no playlist coming.
      if (control instanceof HTMLButtonElement && control.type === "submit" && control.form) return;
      go("tapped");
    };
    const onSubmit = (event: SubmitEvent) => {
      if (event.target instanceof Element && event.target.closest(lit)) go("tapped");
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
    };
  }, [targetName, waitForTap, go]);

  // Keyboard users stay inside the tutorial too: Tab moves between the lit controls (when
  // they're the ones to use) and the card's buttons, and Escape skips.
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        go("skip");
        return;
      }
      if (event.key !== "Tab") return;
      const allowed = [
        ...(waitForTap && targetName ? focusablesIn(targetName) : []),
        ...(cardRef.current ? [...cardRef.current.querySelectorAll<HTMLElement>("button")] : []),
      ];
      if (allowed.length === 0) return;
      event.preventDefault();
      const at = allowed.indexOf(document.activeElement as HTMLElement);
      const next = at === -1 ? 0 : (at + (event.shiftKey ? allowed.length - 1 : 1)) % allowed.length;
      allowed[next].focus();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [active, waitForTap, targetName, go]);

  // Each new step moves focus to its card, so screen readers read it out.
  useEffect(() => {
    if (active) cardRef.current?.focus();
  }, [active, stepNumber]);

  // When the tutorial closes, its card (and focus with it) goes away: put focus on the button the
  // last step pointed at, or on Play all (the vibe box on the home page) when that wasn't a button.
  const closingTarget = useRef<string | null>(null);
  const wasActive = useRef(false);
  useEffect(() => {
    if (active) {
      wasActive.current = true;
      closingTarget.current = targetName;
      return;
    }
    if (!wasActive.current) return;
    wasActive.current = false;
    const candidates = [
      ...(closingTarget.current ? [`[data-tour="${closingTarget.current}"]:is(button, a, summary)`] : []),
      '[data-tour="play"]:is(button)',
      '[data-tour="start"] input',
    ];
    for (const selector of candidates) {
      const control = document.querySelector<HTMLElement>(selector);
      if (control) {
        // Brought to the middle of the screen, where it's clear of the now-playing bar the tour's
        // Listen step may have started, since the last step may have scrolled it far away.
        control.scrollIntoView({ block: "center" });
        control.focus({ preventScroll: true });
        return;
      }
    }
  }, [active, targetName]);

  if (!active || !step || !state) return null;

  const lit = target?.step === state.step ? target.box : null;
  const waiting = lit === null;
  // A step waiting for a tap on buttons that are all turned off (Play all with no previews) gets
  // a Next instead, so Skip tutorial isn't the only way on.
  const stuck = step.waitForTap && !waiting && focusablesIn(step.target).length === 0;
  const problem = waiting && target?.step === state.step ? target.problem : null;
  const width = typeof window === "undefined" ? 0 : window.innerWidth;
  const height = typeof window === "undefined" ? 0 : window.innerHeight;
  const dimmed = `${styles.tutorialBlock} ${styles.tutorialDim}`;

  // The card sits under the lit button, or over it when there's more room above.
  let cardPlace: CSSProperties | undefined;
  if (lit) {
    const below = height - (lit.top + lit.height) >= lit.top;
    const cardWidth = Math.min(360, width - 32);
    const left = Math.min(Math.max(lit.left + lit.width / 2 - cardWidth / 2, 16), width - 16 - cardWidth);
    cardPlace = below
      ? { top: lit.top + lit.height + CARD_GAP, left, width: cardWidth }
      : { bottom: height - lit.top + CARD_GAP, left, width: cardWidth };
  }

  return (
    <div className={styles.tutorial}>
      {lit ? (
        <>
          {/* Four panels around the lit button dim the page and block clicks everywhere else. */}
          <div className={dimmed} style={{ top: 0, left: 0, right: 0, height: Math.max(lit.top, 0) }} />
          <div className={dimmed} style={{ top: lit.top + lit.height, left: 0, right: 0, bottom: 0 }} />
          <div className={dimmed} style={{ top: lit.top, left: 0, width: Math.max(lit.left, 0), height: lit.height }} />
          <div className={dimmed} style={{ top: lit.top, left: lit.left + lit.width, right: 0, height: lit.height }} />
          {/* What's lit only takes taps and typing when the step asks the visitor to use it. */}
          <div
            className={styles.tutorialSpotlight}
            style={{ top: lit.top, left: lit.left, width: lit.width, height: lit.height, pointerEvents: step.waitForTap ? "none" : "auto" }}
          />
        </>
      ) : (
        <div className={dimmed} style={{ inset: 0 }} />
      )}
      <div
        ref={cardRef}
        className={`${styles.tutorialCard} ${lit ? "" : styles.tutorialCardCentered}`}
        style={cardPlace}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-title"
        aria-describedby="tutorial-text"
        tabIndex={-1}
      >
        <p className={styles.tutorialCount}>
          Step {state.step - firstStep + 1} of {TUTORIAL_STEPS.length - firstStep}
        </p>
        <h2 id="tutorial-title" className={styles.tutorialTitle}>
          {problem
            ? "Couldn't make that playlist"
            : waiting
              ? step.page === "playlist"
                ? "Making your playlist…"
                : "One moment…"
              : step.title}
        </h2>
        <p id="tutorial-text" className={styles.tutorialText}>
          {problem
            ? `${problem} Tap Try another for a different mood.`
            : waiting
              ? "The tutorial carries on as soon as it's ready."
              : step.text}
        </p>
        <div className={styles.tutorialActions}>
          {state.step < TUTORIAL_STEPS.length - 1 && (
            <button type="button" className={styles.linkButton} onClick={() => go("skip")}>
              Skip tutorial
            </button>
          )}
          <span className={styles.tutorialNav}>
            {canGoBack(state.step) && (
              <button type="button" className={styles.secondaryButton} onClick={() => go("back")}>
                Back
              </button>
            )}
            {problem && (
              <button
                type="button"
                className={styles.button}
                onClick={() => {
                  go("restart");
                  setFirstStep(0);
                  router.push("/");
                }}
              >
                Try another
              </button>
            )}
            {(!step.waitForTap || stuck) && !waiting && (
              <button type="button" className={styles.button} onClick={() => go(stuck ? "tapped" : "next")}>
                {state.step === TUTORIAL_STEPS.length - 1 ? "Done" : "Next"}
              </button>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Above a shared playlist, for a first visit: one line offering the tour, instead of dimming the
 * songs a friend sent before they've been seen. Showing it once counts as seeing the tutorial.
 */
export function TutorialOffer() {
  const hydrated = useHasHydrated();
  const pathname = usePathname();
  const focusAfterRender = useFocusAfterRender();
  const [shown, setShown] = useState<boolean | null>(null);

  if (hydrated && shown === null) {
    setShown(
      !tourShownThisVisit &&
        isSharedPlaylistLink(pathname, window.location.search) &&
        !hasFinishedTutorial(() => window.localStorage),
    );
  }

  useEffect(() => {
    if (!shown) return;
    tourShownThisVisit = true;
    rememberTutorialFinished(() => window.localStorage);
  }, [shown]);

  if (!shown) return null;
  return (
    <p className={styles.tourOffer}>
      <span className={styles.tourOfferText}>
        New to Viber? Take the <span className={styles.noBreak}>1-minute</span> tour.
      </span>
      <span className={styles.tourOfferActions}>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => {
            setShown(false);
            // The tour's card takes focus as it opens.
            window.dispatchEvent(new CustomEvent(TUTORIAL_REPLAY_EVENT, { detail: FIRST_PLAYLIST_STEP }));
          }}
        >
          Start
        </button>
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => {
            setShown(false);
            // The line goes away with its buttons; keep keyboard users at the playlist.
            focusAfterRender(() => document.querySelector<HTMLElement>('[data-tour="play"]'));
          }}
        >
          Close
        </button>
      </span>
    </p>
  );
}
