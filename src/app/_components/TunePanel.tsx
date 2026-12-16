"use client";

import { useState, type FormEvent } from "react";
import { FEELING_LABELS, FEELINGS } from "@/lib/feelings";
import type { Genre } from "@/lib/genres";
import { DECADES, decadeLabel, MAX_BLOCKED_ARTISTS, type Mix, type Tuning } from "@/lib/tune";
import styles from "../ui.module.css";
import * as Icons from "./icons";
import { focusTarget, useFocusAfterRender } from "./useFocusAfterRender";

const MIX_CHOICES: { mix: Mix | null; label: string }[] = [
  { mix: null, label: "Any" },
  { mix: "hits", label: "Well-known hits" },
  { mix: "deep", label: "Deep cuts" },
];

type GenreList = { kind: "idle" | "loading" } | { kind: "error" } | { kind: "done"; genres: Genre[] };

function activeCount(tuning: Tuning): number {
  return (
    (tuning.decade !== null ? 1 : 0) +
    tuning.skipGenreIds.length +
    (tuning.onlyGenreId !== null ? 1 : 0) +
    tuning.blockedArtists.length +
    (tuning.cleanOnly ? 1 : 0) +
    (tuning.originalsOnly ? 1 : 0) +
    (tuning.mix !== null ? 1 : 0) +
    (tuning.feeling !== null ? 1 : 0)
  );
}

/** "Tune it": optional decade, popularity, feeling, skipped genres, blocked artists, clean-only and originals-only settings. */
export default function TunePanel({
  tuning,
  onChange,
  hideGenreId,
  offerOnlyGenre = true,
  updating = false,
}: {
  tuning: Tuning;
  onChange: (tuning: Tuning) => void;
  /** A genre not worth offering to skip (the one the Genres page is building). */
  hideGenreId?: number | null;
  /** Whether to offer keeping just one genre (pointless on the Genres page, which already does). */
  offerOnlyGenre?: boolean;
  /** Whether the playlist on screen is being remade with these settings. */
  updating?: boolean;
}) {
  const [genres, setGenres] = useState<GenreList>({ kind: "idle" });
  const [artistDraft, setArtistDraft] = useState("");
  const count = activeCount(tuning);
  const focusAfterRender = useFocusAfterRender();

  // The genre list is only needed once someone opens the panel; reopening it after a failed
  // load tries again.
  async function loadGenres() {
    if (genres.kind !== "idle" && genres.kind !== "error") return;
    setGenres({ kind: "loading" });
    try {
      const response = await fetch("/api/genres");
      if (!response.ok) throw new Error();
      setGenres({ kind: "done", genres: (await response.json()).genres });
    } catch {
      setGenres({ kind: "error" });
    }
  }

  function toggleGenre(id: number) {
    const skip = tuning.skipGenreIds.includes(id)
      ? tuning.skipGenreIds.filter((skipped) => skipped !== id)
      : [...tuning.skipGenreIds, id];
    onChange({ ...tuning, skipGenreIds: skip });
  }

  /** Unblocks one artist. Its chip goes away: focus the next one (or the last), or the name box. */
  function unblockArtist(name: string) {
    const index = tuning.blockedArtists.indexOf(name);
    onChange({ ...tuning, blockedArtists: tuning.blockedArtists.filter((blocked) => blocked !== name) });
    focusAfterRender(() => {
      const chips = [...document.querySelectorAll<HTMLElement>("[data-unblock]")];
      return chips[Math.min(index, chips.length - 1)] ?? focusTarget("artist-to-block");
    });
  }

  function blockArtist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = artistDraft.trim();
    const already = tuning.blockedArtists.some((blocked) => blocked.toLowerCase() === name.toLowerCase());
    if (!name || already || tuning.blockedArtists.length >= MAX_BLOCKED_ARTISTS) return;
    onChange({ ...tuning, blockedArtists: [...tuning.blockedArtists, name] });
    setArtistDraft("");
  }

  return (
    <details
      className={styles.tune}
      onToggle={(event) => {
        if (event.currentTarget.open) loadGenres();
      }}
    >
      <summary className={styles.tuneSummary} data-tour="tune">
        Tune it
        {tuning.feeling !== null && ` · Feel: ${FEELING_LABELS[tuning.feeling]}`}
        {count > 0 && ` · ${count} setting${count === 1 ? "" : "s"} on`}
        {updating && " · Updating…"}
        {/* What's inside, while nothing is set (phones leave it out to keep the line short). */}
        {tuning.feeling === null && count === 0 && !updating && (
          <span className={`${styles.tuneHint} ${styles.wideOnly}`}>era, feel, hits or deep cuts, clean</span>
        )}
      </summary>

      <div className={styles.tuneBody}>
        <fieldset className={styles.tuneGroup}>
          <legend className={styles.tuneLegend}>Era</legend>
          <div className={styles.examples}>
            {[null, ...DECADES].map((decade) => (
              <button
                key={decade ?? "any"}
                type="button"
                className={styles.chip}
                aria-pressed={tuning.decade === decade}
                onClick={() => onChange({ ...tuning, decade })}
              >
                {decade === null ? "Any era" : decadeLabel(decade)}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className={styles.tuneGroup}>
          <legend className={styles.tuneLegend}>Popularity</legend>
          <div className={styles.examples}>
            {MIX_CHOICES.map(({ mix, label }) => (
              <button
                key={label}
                type="button"
                className={styles.chip}
                aria-pressed={tuning.mix === mix}
                onClick={() => onChange({ ...tuning, mix })}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className={styles.tuneGroup}>
          <legend className={styles.tuneLegend}>Feel</legend>
          <div className={styles.examples}>
            {[null, ...FEELINGS].map((feeling) => (
              <button
                key={feeling ?? "any"}
                type="button"
                className={styles.chip}
                aria-pressed={tuning.feeling === feeling}
                onClick={() => onChange({ ...tuning, feeling })}
              >
                {feeling === null ? "Any" : FEELING_LABELS[feeling]}
              </button>
            ))}
          </div>
        </fieldset>

        {offerOnlyGenre && (
          <div className={styles.tuneGroup}>
            <label htmlFor="only-genre" className={styles.tuneLegend}>
              Only one genre
            </label>
            <select
              id="only-genre"
              className={styles.input}
              value={tuning.onlyGenreId ?? ""}
              disabled={genres.kind !== "done"}
              onChange={(event) =>
                onChange({ ...tuning, onlyGenreId: event.target.value ? Number(event.target.value) : null })
              }
            >
              <option value="">
                {genres.kind === "done"
                  ? "Any genre"
                  : genres.kind === "error"
                    ? "Couldn't load genres"
                    : "Loading genres…"}
              </option>
              {genres.kind === "done" &&
                genres.genres.map((genre) => (
                  <option key={genre.id} value={genre.id}>
                    {genre.name}
                  </option>
                ))}
            </select>
          </div>
        )}

        <fieldset className={styles.tuneGroup}>
          <legend className={styles.tuneLegend}>Skip genres</legend>
          {(genres.kind === "idle" || genres.kind === "loading") && (
            <p className={styles.notice}>Loading genres…</p>
          )}
          {genres.kind === "error" && (
            <p className={styles.error}>Couldn&apos;t load genres. Close and reopen Tune it to try again.</p>
          )}
          {genres.kind === "done" && (
            <div className={styles.examples}>
              {genres.genres
                .filter((genre) => genre.id !== hideGenreId)
                .map((genre) => (
                  <button
                    key={genre.id}
                    type="button"
                    className={`${styles.chip} ${styles.skipChip}`}
                    aria-pressed={tuning.skipGenreIds.includes(genre.id)}
                    onClick={() => toggleGenre(genre.id)}
                  >
                    <span className={styles.srOnly}>Skip </span>
                    {tuning.skipGenreIds.includes(genre.id) && <Icons.Cross />}
                    {genre.name}
                  </button>
                ))}
            </div>
          )}
        </fieldset>

        <fieldset className={styles.tuneGroup}>
          <legend className={styles.tuneLegend}>Block artists</legend>
          <form className={styles.inputRow} onSubmit={blockArtist}>
            <input
              className={styles.input}
              value={artistDraft}
              onChange={(event) => setArtistDraft(event.target.value)}
              maxLength={100}
              placeholder="An artist you're tired of"
              aria-label="Artist to block"
              data-focus="artist-to-block"
              autoComplete="off"
            />
            <button
              type="submit"
              className={styles.secondaryButton}
              // Marked unavailable when the list is full, not disabled, so it keeps keyboard focus
              // after blocking the last one there's room for; blockArtist ignores presses then.
              aria-disabled={tuning.blockedArtists.length >= MAX_BLOCKED_ARTISTS || undefined}
            >
              Block
            </button>
          </form>
          {tuning.blockedArtists.length >= MAX_BLOCKED_ARTISTS && (
            <p className={styles.tuneNote}>
              That&apos;s the most Viber can block ({MAX_BLOCKED_ARTISTS}). Unblock one to add another.
            </p>
          )}
          {tuning.blockedArtists.length > 0 && (
            <div className={styles.picks}>
              {tuning.blockedArtists.map((name) => (
                <button
                  key={name}
                  type="button"
                  className={styles.chip}
                  data-unblock
                  onClick={() => unblockArtist(name)}
                  aria-label={`Unblock ${name}`}
                  title="Unblock"
                >
                  {name} <Icons.Close />
                </button>
              ))}
            </div>
          )}
        </fieldset>

        <label className={styles.checkRow}>
          <input
            type="checkbox"
            checked={tuning.cleanOnly}
            onChange={(event) => onChange({ ...tuning, cleanOnly: event.target.checked })}
          />
          Clean lyrics only (leave out songs marked explicit)
        </label>

        <label className={styles.checkRow}>
          <input
            type="checkbox"
            checked={tuning.originalsOnly}
            onChange={(event) => onChange({ ...tuning, originalsOnly: event.target.checked })}
          />
          Originals only (leave out remixes, live, sped-up and slowed versions)
        </label>

        <p className={styles.tuneNote}>
          Changes remake the playlist on screen right away. Era, one genre and skipped genres check
          each song&apos;s album, so they take a few extra seconds. A classic on a later compilation
          counts as the compilation&apos;s year. Feel keeps the half of the songs that sound most that
          way (how each song sounds comes from ReccoBeats); on Songs, Artists and Genres it takes a
          second or two longer. Clean lyrics only goes by Deezer&apos;s explicit tag: songs Deezer
          hasn&apos;t rated stay in, so a few with strong language can slip through. Originals only reads song titles, so a
          version named only by its album can too.
        </p>
      </div>
    </details>
  );
}
