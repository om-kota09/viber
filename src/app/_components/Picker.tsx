"use client";

import Image from "next/image";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { MAX_SEARCH_QUERY_LENGTH } from "@/lib/deezer";
import { MAX_SEEDS } from "@/lib/seeds";
import styles from "../ui.module.css";
import * as Icons from "./icons";
import { focusTarget, useFocusAfterRender } from "./useFocusAfterRender";

/** How a search result is shown and picked. */
export interface PickerItem {
  id: number;
  name: string;
  detail: string;
  artworkUrl: string | null;
}

type SearchStatus =
  | { kind: "idle" }
  | { kind: "searching" }
  | { kind: "error"; message: string }
  | { kind: "done"; query: string; items: PickerItem[] };

/**
 * Search (songs or artists), pick up to MAX_SEEDS results, then ask for a
 * playlist like them.
 */
export default function Picker({
  question,
  placeholder,
  noun,
  search,
  busy,
  onMakePlaylist,
  children,
}: {
  question: string;
  placeholder: string;
  /** Plural, lowercase: "songs" or "artists". */
  noun: string;
  search: (query: string) => Promise<PickerItem[]>;
  busy: boolean;
  onMakePlaylist: (picks: PickerItem[]) => void;
  /** Shown just above the Make playlist button (the Tune it panel). */
  children?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<SearchStatus>({ kind: "idle" });
  const [picks, setPicks] = useState<PickerItem[]>([]);
  const full = picks.length >= MAX_SEEDS;
  // Only the newest search's answer counts, so a slow earlier one can't replace its results.
  const latestSearch = useRef(0);
  const focusAfterRender = useFocusAfterRender();

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Searching again while a search is on its way is fine (say, after fixing a typo): the
    // newest search's answer is the one shown.
    const trimmed = query.trim();
    if (!trimmed) {
      // A search still on its way is for words no longer in the box, so its answer is dropped.
      latestSearch.current++;
      setStatus({ kind: "error", message: "Type something to search for." });
      return;
    }
    const mine = ++latestSearch.current;
    setStatus({ kind: "searching" });
    try {
      const items = await search(trimmed);
      if (mine === latestSearch.current) setStatus({ kind: "done", query: trimmed, items });
    } catch (error) {
      if (mine !== latestSearch.current) return;
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "Something went wrong. Try again.",
      });
    }
  }

  function addPick(item: PickerItem) {
    if (full || picks.some((pick) => pick.id === item.id)) return;
    setPicks([...picks, item]);
  }

  function removePick(item: PickerItem) {
    const index = picks.findIndex((pick) => pick.id === item.id);
    setPicks(picks.filter((pick) => pick.id !== item.id));
    // The chip goes with its button: focus the next chip (or the last one), or the search box.
    focusAfterRender(() => {
      const chips = [...document.querySelectorAll<HTMLElement>("[data-pick-chip]")];
      return chips[Math.min(index, chips.length - 1)] ?? focusTarget("picker-search");
    });
  }

  return (
    <div className={styles.form}>
      <form onSubmit={handleSearch}>
        <label htmlFor="picker-search" className={styles.label}>
          {question}
        </label>
        <div className={styles.inputRow}>
          <input
            id="picker-search"
            data-focus="picker-search"
            className={styles.input}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={MAX_SEARCH_QUERY_LENGTH}
            placeholder={placeholder}
            autoComplete="off"
          />
          <button type="submit" className={styles.secondaryButton}>
            {status.kind === "searching" ? "Searching…" : "Search"}
          </button>
        </div>
      </form>

      <div aria-live="polite">
        {status.kind === "error" && <p className={styles.error}>{status.message}</p>}
        {status.kind === "done" && status.items.length === 0 && (
          <p className={styles.notice}>Nothing found for “{status.query}”. Check the spelling.</p>
        )}
      </div>
      {status.kind === "done" && status.items.length > 0 && (
        <ul className={styles.songResults} aria-label={`Results for “${status.query}”`}>
          {status.items.map((item) => {
            const picked = picks.some((pick) => pick.id === item.id);
            return (
              <li key={item.id} className={styles.songResult}>
                {item.artworkUrl ? (
                  <Image src={item.artworkUrl} alt="" width={40} height={40} className={styles.songArt} />
                ) : (
                  <span className={styles.songArt} aria-hidden="true" />
                )}
                <span className={styles.songName}>
                  <strong>{item.name}</strong>
                  <span>{item.detail}</span>
                </span>
                <button
                  type="button"
                  className={styles.action}
                  onClick={() => addPick(item)}
                  // Marked unavailable, not disabled, so the button just pressed keeps keyboard
                  // focus as it turns into "Added"; addPick ignores presses meanwhile.
                  aria-disabled={picked || full || undefined}
                  aria-label={picked ? `${item.name} added` : `Add ${item.name}`}
                >
                  {picked ? "✓ Added" : "+ Add"}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className={styles.picks}>
        <span className={styles.examplesLabel}>
          {picks.length === 0
            ? `Your ${noun} (up to ${MAX_SEEDS}): none yet. Search and press + Add.`
            : `Your ${noun} (${picks.length} of ${MAX_SEEDS}):`}
        </span>
        {picks.map((pick) => (
          <button
            key={pick.id}
            type="button"
            className={styles.chip}
            data-pick-chip
            onClick={() => removePick(pick)}
            aria-label={`Remove ${pick.name}`}
            title="Remove"
          >
            {pick.name} <Icons.Close />
          </button>
        ))}
      </div>

      {children}

      <button
        type="button"
        className={styles.button}
        onClick={() => {
          if (!busy) onMakePlaylist(picks);
        }}
        disabled={picks.length === 0}
        aria-disabled={busy || undefined}
      >
        {busy ? "Finding songs…" : "Make playlist"}
      </button>
    </div>
  );
}

/** Calls one of Viber's search routes and returns its list, or throws its error message. */
export async function searchViber<T>(path: string, query: string, key: string): Promise<T[]> {
  let response: Response;
  try {
    response = await fetch(`${path}?q=${encodeURIComponent(query)}`);
  } catch {
    throw new Error("Couldn't reach Viber. Check your connection and try again.");
  }
  // An answer that isn't Viber's own (a hosting error page) gets the general message.
  const body = (await response.json().catch(() => ({}))) as { error?: string } & Record<string, unknown>;
  if (!response.ok) throw new Error(body.error ?? "Something went wrong. Try again.");
  return body[key] as T[];
}
