"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import styles from "../ui.module.css";
import * as Icons from "./icons";

/**
 * "Share & export": keeps the sharing buttons (Copy link, Copy song list, Export, CSV, M3U) out of
 * the main row until asked for. They open in the page under the row, not as a pop-up, so they
 * never cover songs on a phone, and stay open after a press so "Copied" messages stay in view.
 * `tourTarget` is the data-tour name the tutorial lights its button up by.
 */
export default function ShareMenu({ children, tourTarget }: { children: ReactNode; tourTarget?: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !open) return;
    setOpen(false);
    toggleRef.current?.focus();
  }

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        className={styles.secondaryButton}
        aria-expanded={open}
        aria-controls={panelId}
        data-tour={tourTarget}
        onClick={() => setOpen(!open)}
        onKeyDown={closeOnEscape}
      >
        <Icons.Share /> Share<span className={styles.wideOnly}> &amp; export</span> <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div id={panelId} className={styles.shareMenu} role="group" aria-label="Share and export" onKeyDown={closeOnEscape}>
          {children}
        </div>
      )}
    </>
  );
}
