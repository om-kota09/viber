"use client";

import { useId, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import type { PlaylistCard } from "@/lib/playlistCard";
import { playlistImageName } from "@/lib/playlistFile";
import styles from "../ui.module.css";
import { track } from "./analytics";
import { downloadFile } from "./downloadFile";
import * as Icons from "./icons";

/** What Send to… hands the phone's share sheet, and what to do where it can't. */
export interface ShareSend {
  title: string;
  text: string;
  /** Left out where there's no link to share (saved playlists send their song list as text). */
  url?: string;
  /** Called when the share sheet fails for a reason other than being closed, e.g. Copy link. */
  onFallback: () => void;
}

const IMAGE_FAILED = "Couldn't make the image. Try again.";

/** Whether the browser has a share sheet to open. Only known in the browser, so false on the server. */
function useCanShare(): boolean {
  return useSyncExternalStore(
    noChanges,
    () => typeof navigator.share === "function",
    () => false,
  );
}

function noChanges() {
  return () => {};
}

/** True when the person closed the share sheet, which isn't an error worth a message. */
function wasClosed(error: unknown): boolean {
  // Checked by name: the share sheet rejects with a DOMException, which isn't an Error everywhere.
  return typeof error === "object" && error !== null && "name" in error && error.name === "AbortError";
}

/**
 * "Share & export": keeps the sharing buttons (Send to…, Share as image, Copy link, Copy song
 * list, Export, CSV, M3U) out of the main row until asked for. They open in the page under the
 * row, not as a pop-up, so they never cover songs on a phone, and stay open after a press so
 * "Copied" messages stay in view. `tourTarget` is the data-tour name the tutorial lights its
 * button up by. Its note line says how the last button went; pass `note` and `onNote` to share
 * it with the buttons given as children.
 */
export default function ShareMenu({
  children,
  tourTarget,
  send,
  card,
  note: sharedNote,
  onNote,
}: {
  children: ReactNode;
  tourTarget?: string;
  /** What Send to… shares, made when pressed; the button shows only where there's a share sheet. */
  send?: () => ShareSend;
  /** Makes Share as image's request from what's on screen; left out, there's no Share as image. */
  card?: () => PlaylistCard;
  note?: string;
  onNote?: (note: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [ownNote, setOwnNote] = useState("");
  const [makingImage, setMakingImage] = useState(false);
  const canShare = useCanShare();
  const panelId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const note = sharedNote ?? ownNote;
  const setNote = onNote ?? setOwnNote;

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !open) return;
    setOpen(false);
    toggleRef.current?.focus();
  }

  /** Opens the share sheet straight from the press (no waiting first, or browsers refuse it). */
  function sendTo(details: ShareSend) {
    const { onFallback, ...shared } = details;
    navigator.share(shared).then(
      () => track("share"),
      (error: unknown) => {
        if (!wasClosed(error)) onFallback();
      },
    );
  }

  /**
   * Has the server draw the playlist, then opens the share sheet with the picture on phones that
   * can share files, or saves it everywhere else (and where the share sheet refuses it).
   */
  async function shareImage(makeCard: () => PlaylistCard) {
    if (makingImage) return;
    setMakingImage(true);
    const request = makeCard();
    const name = playlistImageName(request.title);
    try {
      const response = await fetch("/api/card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      if (!response.ok) throw new Error(`The picture wasn't made (${response.status})`);
      const picture = await response.blob();
      const file = new File([picture], name, { type: "image/png" });
      const onPhone = window.matchMedia?.("(pointer: coarse)").matches;
      if (onPhone && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: request.title });
          track("export");
          setNote("");
          return;
        } catch (error) {
          if (wasClosed(error)) return;
          // Some phones refuse a share that didn't follow a tap closely enough; save it instead.
        }
      }
      downloadFile(name, picture);
      track("export");
      setNote(`Image saved as ${name}.`);
    } catch {
      setNote(IMAGE_FAILED);
    } finally {
      setMakingImage(false);
    }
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
          {send && canShare && (
            <button type="button" className={styles.secondaryButton} onClick={() => sendTo(send())}>
              <Icons.Send /> Send to…
            </button>
          )}
          {card && (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => shareImage(card)}
              // Marked unavailable while it works, not disabled, so it keeps keyboard focus.
              aria-disabled={makingImage || undefined}
              aria-busy={makingImage || undefined}
            >
              <Icons.Picture /> {makingImage ? "Making image…" : "Share as image"}
            </button>
          )}
          {children}
          <p className={styles.shareNote} aria-live="polite">
            {note}
          </p>
        </div>
      )}
    </>
  );
}
