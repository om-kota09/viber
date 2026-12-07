"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  canGoBack,
  hasFinishedTutorial,
  rememberTutorialFinished,
  TUTORIAL_REPLAY_EVENT,
  TUTORIAL_STEPS,
  tutorialStartStep,
  tutorialStep,
  type TutorialAction,
  type TutorialState,
} from "@/lib/tutorial";
import styles from "../ui.module.css";
import { useHasHydrated } from "./library";

/** Room left around the lit button, so its outline isn't clipped. */
const HOLE_PADDING = 6;
/** The gap between the lit button and the caption card. */
const CARD_GAP = 12;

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

function sameBox(a: Box | null, b: Box | null | undefined): boolean {
  return a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);
}

/**
 * The first-visit tutorial: dims the page, lights up one real button at a time with a caption,
 * and blocks everything else until the visitor finishes or presses Skip.
 */
export default function Tutorial() {
  const hydrated = useHasHydrated();
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<TutorialState | null>(null);
  // The step this visitor started at: a shared playlist link skips making one, so the count
  // ("Step 1 of 7") starts there rather than at a step they never saw.
  const [firstStep, setFirstStep] = useState(0);
  // Where the lit button is, and which step found it, so a new step never shows an old box.
  // problem is the page's message when it couldn't make a playlist to point at.
  const [target, setTarget] = useState<{ step: number; box: Box | null; problem: string | null } | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  // It starts the first time this browser visits: on the home page, or on a shared playlist link.
  const startStep = hydrated && state === null ? tutorialStartStep(pathname, window.location.search) : null;
  if (startStep !== null && !hasFinishedTutorial(() => window.localStorage)) {
    setState({ step: startStep, finished: false });
    setFirstStep(startStep);
  }

  // Replay the tutorial (in the footer) starts it again from the first step.
  useEffect(() => {
    const replay = () => {
      setState({ step: 0, finished: false });
      setFirstStep(0);
    };
    window.addEventListener(TUTORIAL_REPLAY_EVENT, replay);
    return () => window.removeEventListener(TUTORIAL_REPLAY_EVENT, replay);
  }, []);

  const active = state !== null && !state.finished;
  const step = active ? TUTORIAL_STEPS[state.step] : null;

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

  // A tap on the lit button moves on, on steps that wait for one.
  const waitForTap = step?.waitForTap ?? false;
  useEffect(() => {
    if (!targetName || !waitForTap) return;
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest(`[data-tour="${targetName}"]`)) go("tapped");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [targetName, waitForTap, go]);

  // Keyboard users stay inside the tutorial too: Tab moves between the lit button (when it's
  // the one to tap) and the card's buttons, and Escape skips.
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
        ...(waitForTap && targetName ? [...document.querySelectorAll<HTMLElement>(`[data-tour="${targetName}"]`)] : []),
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
  // last step pointed at, or on Play all (Surprise me on the home page) when that wasn't a button.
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
    for (const name of [closingTarget.current, "play", "surprise"]) {
      const control = name ? document.querySelector<HTMLElement>(`[data-tour="${name}"]:is(button, a, summary)`) : null;
      if (control) {
        control.focus({ preventScroll: true });
        return;
      }
    }
  }, [active, targetName]);

  if (!active || !step || !state) return null;

  const lit = step.target !== null && target?.step === state.step ? target.box : null;
  const waiting = step.target !== null && lit === null;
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
          {/* The lit button itself only takes taps when the step asks for one. */}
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
        {!waiting && step.waitForTap && <p className={styles.tutorialHint}>Tap the lit button to go on.</p>}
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
            {!step.waitForTap && !waiting && (
              <button type="button" className={styles.button} onClick={() => go("next")}>
                {state.step === TUTORIAL_STEPS.length - 1 ? "Start listening" : "Next"}
              </button>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
