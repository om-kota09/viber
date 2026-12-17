"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "../ui.module.css";
import * as Icons from "./icons";
import { sendSignInLink, signInLinkProblem, signOut, useAccount } from "./accountSync";

/** Where the nav's "Sign in to sync" goes: this panel, on the Liked page. */
export const SYNC_PANEL_HREF = "/liked#sync";

/** Sent by the nav's link, so a panel already on the page opens (a #hash change alone may not say). */
export const OPEN_SYNC_EVENT = "viber:open-sync";

type Form = { step: "email" } | { step: "sending" } | { step: "sent"; email: string };

/**
 * "Sign in to sync", on Liked and Saved: an emailed link (no password) that keeps liked songs,
 * dislikes and saved playlists in an account as well as this browser. Shows nothing at all when
 * this deployment hasn't set sync up.
 */
export default function SyncPanel() {
  const account = useAccount();
  const [form, setForm] = useState<Form>({ step: "email" });
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  // Arriving from the nav's link (…#sync), or back from an expired link: open it and bring it into view.
  const ready = account.status === "signedOut" || account.status === "signedIn";
  useEffect(() => {
    if (!ready) return;
    const problem = signInLinkProblem();
    if (window.location.hash !== "#sync" && !problem) return;
    // Opening it here, after the account is known, so the panel isn't there to open before.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(true);
    if (problem) setError(problem);
    detailsRef.current?.scrollIntoView({ block: "center" });
  }, [ready]);

  useEffect(() => {
    function openHere() {
      setOpen(true);
      detailsRef.current?.scrollIntoView({ block: "center" });
    }
    window.addEventListener(OPEN_SYNC_EVENT, openHere);
    return () => window.removeEventListener(OPEN_SYNC_EVENT, openHere);
  }, []);

  if (!ready) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNote("");
    setForm({ step: "sending" });
    const problem = await sendSignInLink(email);
    if (problem) {
      setForm({ step: "email" });
      setError(problem);
      emailRef.current?.focus();
      return;
    }
    setForm({ step: "sent", email: email.trim() });
  }

  async function leave() {
    await signOut();
    setForm({ step: "email" });
    setNote("Signed out. Your likes and saved playlists are still in this browser.");
  }

  const signedIn = account.status === "signedIn";
  return (
    <details
      id="sync"
      ref={detailsRef}
      className={styles.tune}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className={styles.tuneSummary}>
        <Icons.Link /> {signedIn ? "Synced to your account" : "Sign in to sync"}
      </summary>
      <div className={styles.tuneBody}>
        {signedIn ? (
          <>
            <p className={styles.tuneNote}>
              Signed in as <strong>{account.email}</strong>. Your likes, dislikes and saved playlists are kept in
              this browser and in your account, so they follow you to any device you sign in on.
            </p>
            <div className={styles.playlistActions}>
              <button type="button" className={styles.secondaryButton} onClick={() => void leave()}>
                Sign out
              </button>
            </div>
          </>
        ) : form.step === "sent" ? (
          <>
            <p className={styles.tuneNote} role="status">
              <strong>Check your email.</strong> We sent a sign-in link to {form.email}. Open it on this device to
              finish signing in. It can take a minute to arrive; check spam if it doesn&apos;t.
            </p>
            <div className={styles.playlistActions}>
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => {
                  setForm({ step: "email" });
                  setError("");
                }}
              >
                Use a different email
              </button>
            </div>
          </>
        ) : (
          <>
            <p className={styles.tuneNote}>
              Optional. Signed out, your library stays in this browser only. Sign in with your email (no password:
              we email you a link) to keep your likes, dislikes and saved playlists on every device. What&apos;s in
              this browser now is added to your account.
            </p>
            <label className={styles.label} htmlFor="sync-email">
              Email
            </label>
            <form className={styles.renameForm} onSubmit={(event) => void submit(event)} noValidate>
              <input
                id="sync-email"
                ref={emailRef}
                className={styles.input}
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "sync-error" : undefined}
                value={email}
                maxLength={254}
                onChange={(event) => setEmail(event.target.value)}
                disabled={form.step === "sending"}
              />
              <button
                type="submit"
                className={styles.secondaryButton}
                disabled={form.step === "sending"}
                aria-busy={form.step === "sending"}
              >
                <Icons.Send /> {form.step === "sending" ? "Sending…" : "Send sign-in link"}
              </button>
            </form>
          </>
        )}
        {error && (
          <p id="sync-error" className={styles.error} role="alert">
            {error}
          </p>
        )}
        <p className={styles.feedbackMessage} aria-live="polite">
          {note}
        </p>
      </div>
    </details>
  );
}
