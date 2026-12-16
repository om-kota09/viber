"use client";

import { useCallback, useEffect, useId, useRef, useState, type FocusEvent } from "react";
import styles from "../ui.module.css";
import * as Icons from "./icons";

/** How long a message stays up, unless the pointer or keyboard focus is on it. */
export const TOAST_MS = 8000;

/** While it's in use, how often to check whether it still is. */
const IN_USE_CHECK_MS = 500;

/** How long it stays after the pointer or focus leaves it, once its 8 seconds are up. */
const AFTER_USE_MS = 3000;

/** Sent when a toast shows a new message, so a toast elsewhere on the page gives way to it. */
const SHOWN_EVENT = "viber:toast-shown";

/** One message about the last action, with its Undo when it can be undone. */
export type Toast = { id: number; text: string; undo: (() => void) | null };

/**
 * The latest message for an ActionToast. `show` replaces whatever was showing (and its Undo), so
 * only the newest action can be undone; `clear` takes it away.
 */
export function useToast() {
  const [toast, setToast] = useState<Toast | null>(null);
  // Counts every message, so a new one never takes the id (and the time left) of one cleared just before it.
  const lastId = useRef(0);
  const show = useCallback((text: string, undo: (() => void) | null = null) => {
    lastId.current += 1;
    const id = lastId.current;
    setToast({ id, text, undo });
  }, []);
  const clear = useCallback(() => setToast(null), []);
  return { toast, show, clear };
}

/** Whether Ctrl+Z or Cmd+Z there should be left to the browser, to undo typing. */
function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;
}

/**
 * The last action's message in a bar at the bottom of the screen, where it can be seen and undone
 * without scrolling to the end of a long list. It stays 8 seconds, longer while pointed at or
 * focused, and a new message takes its place (here or in another toast on the page). Its text is the page's one polite live region for
 * these messages. While it offers Undo, Ctrl+Z (Cmd+Z on a Mac) presses it, except while typing.
 * `name` marks its buttons for useFocusAfterRender: `<name>-undo` and `<name>-dismiss`.
 * `reserveSpace` adds room for it where it's rendered, for a list that ends the page, so its last
 * song and the buttons under it can be scrolled clear of the message.
 */
export default function ActionToast({
  toast,
  onDismiss,
  name,
  reserveSpace = false,
}: {
  toast: Toast | null;
  onDismiss: () => void;
  name: string;
  reserveSpace?: boolean;
}) {
  const ownId = useId();
  const spacerRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // Where keyboard focus came from, to go back to after Dismiss.
  const cameFromRef = useRef<HTMLElement | null>(null);
  // Read by the timer and the other toasts' messages, which shouldn't restart on every render.
  const dismissRef = useRef(onDismiss);
  const undoRef = useRef(toast?.undo ?? null);
  useEffect(() => {
    dismissRef.current = onDismiss;
    undoRef.current = toast?.undo ?? null;
  });

  const id = toast?.id ?? 0;
  const hasUndo = Boolean(toast?.undo);

  // A new message takes the place of another toast's...
  useEffect(() => {
    if (id) window.dispatchEvent(new CustomEvent(SHOWN_EVENT, { detail: ownId }));
  }, [id, ownId]);

  useEffect(() => {
    function giveWay(event: Event) {
      if ((event as CustomEvent<string>).detail !== ownId) dismissRef.current();
    }
    window.addEventListener(SHOWN_EVENT, giveWay);
    return () => window.removeEventListener(SHOWN_EVENT, giveWay);
  }, [ownId]);

  // ...and goes after 8 seconds. While the pointer or keyboard focus is on it, it waits, then
  // stays a few seconds more. Checked on the page itself, since a focused Undo can vanish without
  // a blur event.
  useEffect(() => {
    if (!id) return;
    let timer: ReturnType<typeof setTimeout>;
    let wasInUse = false;
    function expireUnlessInUse() {
      const box = boxRef.current;
      const inUse = !!box && (box.contains(document.activeElement) || box.matches(":hover"));
      if (inUse) {
        wasInUse = true;
        timer = setTimeout(expireUnlessInUse, IN_USE_CHECK_MS);
      } else if (wasInUse) {
        wasInUse = false;
        timer = setTimeout(expireUnlessInUse, AFTER_USE_MS);
      } else {
        dismissRef.current();
      }
    }
    timer = setTimeout(expireUnlessInUse, TOAST_MS);
    return () => clearTimeout(timer);
  }, [id]);

  useEffect(() => {
    if (!hasUndo) return;
    function undoOnShortcut(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "z" || !(event.ctrlKey || event.metaKey)) return;
      if (event.shiftKey || event.altKey || typingIn(event.target)) return;
      event.preventDefault();
      undoRef.current?.();
    }
    document.addEventListener("keydown", undoOnShortcut);
    return () => document.removeEventListener("keydown", undoOnShortcut);
  }, [hasUndo]);

  // The spacer in the page keeps the bar from covering the end of the list: as tall as the bar.
  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      spacerRef.current?.style.setProperty("height", `calc(${box.offsetHeight}px + var(--space-2))`);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  function rememberWhereFocusCameFrom(event: FocusEvent) {
    if (!boxRef.current?.contains(event.relatedTarget as Node | null)) {
      cameFromRef.current = event.relatedTarget as HTMLElement | null;
    }
  }

  function dismiss() {
    onDismiss();
    // Dismiss goes with the message; put focus back where it was before it.
    const cameFrom = cameFromRef.current;
    if (cameFrom?.isConnected) cameFrom.focus();
  }

  return (
    <>
      {toast && reserveSpace && <div ref={spacerRef} className={styles.toastSpacer} aria-hidden="true" />}
      <div className={styles.toastDock}>
        <div
          ref={boxRef}
          className={toast ? styles.toast : undefined}
          onFocus={rememberWhereFocusCameFrom}
        >
          {/* Kept on the page while empty, so a screen reader hears each new message. */}
          <p className={styles.toastText} aria-live="polite">
            {toast?.text}
          </p>
          {toast?.undo && (
            <button
              type="button"
              className={styles.toastUndo}
              onClick={toast.undo}
              aria-keyshortcuts="Control+Z Meta+Z"
              data-focus={`${name}-undo`}
            >
              Undo
            </button>
          )}
          {toast && (
            <button
              type="button"
              className={styles.toastDismiss}
              onClick={dismiss}
              aria-label="Dismiss"
              data-focus={`${name}-dismiss`}
            >
              <Icons.Close />
            </button>
          )}
        </div>
      </div>
    </>
  );
}
