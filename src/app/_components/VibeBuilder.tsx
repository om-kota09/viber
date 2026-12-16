"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { MAX_VIBE_LENGTH } from "@/lib/recommend";
import { ACTIVITIES, composeVibe, FEELINGS, type HelperChoice } from "@/lib/vibeHelper";
import styles from "../ui.module.css";
import PlaylistResults from "./PlaylistResults";
import TunePanel from "./TunePanel";
import { useLinkedPlaylist } from "./usePlaylist";

const EXAMPLE_VIBES = ["late night drive", "rainy sunday morning", "gym hype", "chill study"];

export default function VibeBuilder() {
  // A link like /vibe?v=road%20trip (from Explore, or shared) starts with that vibe.
  const linkedVibe = useSearchParams().get("v")?.trim() ?? "";
  const router = useRouter();
  const [vibe, setVibe] = useState(linkedVibe);
  const [activity, setActivity] = useState<HelperChoice | null>(null);
  const [feeling, setFeeling] = useState<HelperChoice | null>(null);
  const playlist = useLinkedPlaylist();
  const lastLoaded = useRef<string | null>(null);

  // While a playlist loads, its buttons are marked unavailable (aria-disabled) rather than
  // disabled, so the one just pressed keeps keyboard focus; presses meanwhile are ignored.
  function findPlaylist(vibeText: string) {
    if (playlist.busy) return;
    const trimmed = vibeText.trim();
    if (!trimmed) {
      playlist.showError("Describe a vibe first, like “late night drive”.");
      return;
    }
    lastLoaded.current = trimmed;
    // Put the vibe in the address bar so the playlist can be shared or bookmarked.
    const link = playlist.tunedLink(`/vibe?v=${encodeURIComponent(trimmed)}`);
    router.replace(link, { scroll: false });
    playlist.load(`vibe=${encodeURIComponent(trimmed)}`, `Reading listener playlists for “${trimmed}”…`, link);
  }

  // Arriving from a link (or going back to one) loads its vibe; our own address-bar updates don't.
  const { load } = playlist;
  useEffect(() => {
    if (!linkedVibe || linkedVibe === lastLoaded.current) return;
    lastLoaded.current = linkedVibe;
    load(`vibe=${encodeURIComponent(linkedVibe)}`, `Reading listener playlists for “${linkedVibe}”…`);
  }, [linkedVibe, load]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    findPlaylist(vibe);
  }

  /** A tap in "Not sure what to type?" writes the vibe; with both picked, it makes the playlist. */
  function pickHelper(nextActivity: HelperChoice | null, nextFeeling: HelperChoice | null) {
    if (playlist.busy) return;
    setActivity(nextActivity);
    setFeeling(nextFeeling);
    const composed = composeVibe(nextActivity, nextFeeling);
    setVibe(composed);
    if (nextActivity && nextFeeling) findPlaylist(composed);
  }

  function pickExample(example: string) {
    if (playlist.busy) return;
    setVibe(example);
    findPlaylist(example);
  }

  return (
    <>
      <form className={styles.form} onSubmit={handleSubmit}>
        <label htmlFor="vibe" className={styles.label}>
          What&apos;s the vibe?
        </label>
        <div className={styles.inputRow}>
          <input
            id="vibe"
            className={styles.input}
            value={vibe}
            onChange={(event) => {
              // Typing your own words means the taps below no longer describe the box.
              setVibe(event.target.value);
              setActivity(null);
              setFeeling(null);
            }}
            maxLength={MAX_VIBE_LENGTH}
            placeholder="late night drive, nostalgic but still energetic"
            autoComplete="off"
          />
          <button type="submit" className={styles.button} aria-disabled={playlist.busy || undefined}>
            {playlist.busy ? "Finding songs…" : "Make playlist"}
          </button>
        </div>
        <div className={styles.examples}>
          <span className={styles.examplesLabel}>Try:</span>
          {EXAMPLE_VIBES.map((example) => (
            <button
              key={example}
              type="button"
              className={styles.chip}
              onClick={() => pickExample(example)}
              aria-disabled={playlist.busy || undefined}
            >
              {example}
            </button>
          ))}
        </div>
        <fieldset className={styles.helper}>
          <legend className={styles.helperLegend}>Not sure what to type? Tap what fits:</legend>
          <div className={styles.examples} role="group" aria-label="What are you doing?">
            <span className={styles.examplesLabel}>I&apos;m…</span>
            {ACTIVITIES.map((choice) => (
              <button
                key={choice.word}
                type="button"
                className={styles.chip}
                aria-pressed={activity === choice}
                onClick={() => pickHelper(activity === choice ? null : choice, feeling)}
                aria-disabled={playlist.busy || undefined}
              >
                {choice.label}
              </button>
            ))}
          </div>
          <div className={styles.examples} role="group" aria-label="How do you feel?">
            <span className={styles.examplesLabel}>Feeling…</span>
            {FEELINGS.map((choice) => (
              <button
                key={choice.word}
                type="button"
                className={styles.chip}
                aria-pressed={feeling === choice}
                onClick={() => pickHelper(activity, feeling === choice ? null : choice)}
                aria-disabled={playlist.busy || undefined}
              >
                {choice.label}
              </button>
            ))}
          </div>
        </fieldset>
      </form>
      {/* Outside the form above: the panel has its own form for blocking artists. */}
      <TunePanel tuning={playlist.tuning} onChange={playlist.changeTuning} updating={playlist.updating} />
      <PlaylistResults
        madeFrom="vibe"
        status={playlist.status}
        onChange={playlist.updatePlaylist}
        onRefine={playlist.refine}
        onRetry={playlist.retry}
        refineNote={playlist.refineNote}
        onRefineUndo={playlist.undoRefine}
        emptyMessage={(result) =>
          `No listener playlists matched “${result.vibe}”. Try fewer or more common words, like “chill evening” or “road trip”.`
        }
      />
    </>
  );
}
