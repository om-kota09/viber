"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { titleWithFeeling } from "@/lib/feelings";
import { leaveOutDisliked, type VibePlaylist } from "@/lib/recommend";
import { applyRefinement, withinBlockLimit } from "@/lib/refine";
import { tuneToTaste } from "@/lib/taste";
import { describeTuningChange } from "@/lib/tuneChange";
import { linkWithTuning, MAX_BLOCKED_ARTISTS, NO_TUNING, tuningFromLink, tuningParams, type Tuning } from "@/lib/tune";
import { track } from "./analytics";
import { dislikedSongIds, tasteArtists } from "./library";
import { understandRefinement } from "./understandRefine";

/** How long Tune it waits after the last change before remaking the playlist, so a few quick taps make one request. */
const TUNE_PAUSE_MS = 600;

export type PlaylistStatus =
  | { kind: "idle" }
  | { kind: "loading"; label: string }
  /** `retryable`: the connection or the server failed, so the same request may work if tried again. */
  | { kind: "error"; message: string; retryable?: boolean }
  /**
   * `link`: the page address that makes this playlist, with its tuning, on pages that have one.
   * `pending`: Tune it or Refine it is remaking it, and it stays on screen until the new one comes.
   * `pendingError`: that remake failed, so this playlist is still the one its tuning made.
   */
  | {
      kind: "done";
      playlist: VibePlaylist;
      link?: string;
      pending?: { label: string };
      pendingError?: { message: string; retryable?: boolean };
    };

type ShownPlaylist = Extract<PlaylistStatus, { kind: "done" }>;

/** What Refine it's Undo brings back: the playlist from before, as it was, with its settings. */
interface BeforeRefine {
  tuning: Tuning;
  playlist: VibePlaylist;
  link?: string;
}

/**
 * Puts the playlist's link in the address bar (where the page's own search may not have landed
 * yet), so Copy link and bookmarks carry its tuning, and keeps the tab's title naming the same
 * feeling as a link to this page would ("(Calm)").
 */
function showLink(link: string, tuning: Tuning) {
  if (link !== window.location.pathname + window.location.search) {
    window.history.replaceState(null, "", link + window.location.hash);
  }
  const title = titleWithFeeling(document.title, tuning.feeling);
  if (title !== document.title) document.title = title;
}

/**
 * Loads playlists from /api/playlist, with the page's "Tune it" settings, and tracks their state.
 * Pages whose address makes the playlist pass the tuning their link carried as `linkedTuning`;
 * their address then keeps the current tuning, so Copy link and bookmarks share it too.
 */
export function usePlaylist(linkedTuning?: Tuning) {
  const [status, setShownStatus] = useState<PlaylistStatus>({ kind: "idle" });
  // The same status, for requests to read when they start and finish, after renders they can't see.
  const statusRef = useRef(status);
  const setStatus = useCallback((next: PlaylistStatus) => {
    statusRef.current = next;
    setShownStatus(next);
  }, []);
  const [tuning, setShownTuning] = useState<Tuning>(linkedTuning ?? NO_TUNING);
  // The same tuning, for Refine it to read once its words are understood, after renders it can't see.
  const tuningRef = useRef(tuning);
  const setTuning = useCallback((next: Tuning) => {
    tuningRef.current = next;
    setShownTuning(next);
  }, []);
  // The settings the playlist on screen was made with, to go back to when a remake fails.
  const madeWith = useRef<Tuning>(tuning);
  const keepsLink = linkedTuning !== undefined;
  // What "Refine it" understood last time, shown above the refined playlist, with what its Undo
  // brings back.
  const [refineNote, setRefineNote] = useState<{ text: string; before: BeforeRefine | null }>({ text: "", before: null });
  // A remake that failed, with the settings it tried, for its Try again.
  const failedRemake = useRef<{ tuning: Tuning; change: string } | null>(null);
  // The last request, so "Refine it" can make the same playlist again with new settings.
  const lastRequest = useRef<{ query: string; label: string } | null>(null);
  // Only the newest request's answer counts, so a slow earlier one can't replace it.
  const latest = useRef(0);
  // Counts Refine it's requests and anything that makes one out of date (a new search, a Tune it
  // change, Undo), so words understood too late are dropped.
  const refineTicket = useRef(0);
  // A Tune it change waiting to remake the playlist (see changeTuning).
  const pendingTune = useRef<ReturnType<typeof setTimeout> | null>(null);

  function cancelPendingTune() {
    if (pendingTune.current) clearTimeout(pendingTune.current);
    pendingTune.current = null;
  }

  /**
   * `pagePath` is the page address this playlist belongs to, without tuning; when it's left out,
   * it's the address the page is at now (for refining the playlist already on screen). `change`
   * says what Tune it or Refine it changed ("90s"): then a playlist on screen stays there, playing,
   * until the new one comes, and stays as it was if that fails.
   */
  const fetchPlaylist = useCallback(
    async (query: string, label: string, withTuning: Tuning, pagePath?: string, change?: string) => {
      const mine = ++latest.current;
      // Worked out now: the page's own search may still be on its way into the address bar.
      const link = keepsLink
        ? linkWithTuning(pagePath ?? window.location.pathname + window.location.search, withTuning)
        : undefined;
      lastRequest.current = { query, label };
      const shown = statusRef.current;
      const remaking = change !== undefined && shown.kind === "done" && shown.playlist.tracks.length > 0;
      if (remaking) {
        setStatus({ kind: "done", playlist: shown.playlist, link: shown.link, pending: { label: `Updating with ${change}…` } });
      } else {
        setStatus({ kind: "loading", label });
      }

      function fail(message: string, retryable: boolean) {
        const now = statusRef.current;
        if (!remaking || now.kind !== "done") {
          setStatus({ kind: "error", message, retryable });
          return;
        }
        // The playlist on screen stays, with the settings and the link that made it.
        failedRemake.current = { tuning: withTuning, change: change ?? "" };
        // A newer Tune it change still waiting to remake it keeps the panel and the link it set.
        if (!pendingTune.current) {
          setTuning(madeWith.current);
          if (now.link) showLink(now.link, madeWith.current);
        }
        setRefineNote({ text: "", before: null });
        setStatus({
          kind: "done",
          playlist: now.playlist,
          link: now.link,
          pendingError: { message: `Couldn't apply ${change} right now. Your playlist is unchanged.`, retryable },
        });
      }

      try {
        const tuned = tuningParams(withTuning).toString();
        const response = await fetch(`/api/playlist?${query}${tuned ? `&${tuned}` : ""}`);
        // An answer that isn't Viber's own (a hosting error page) gets the general message below.
        const body = await response.json().catch(() => ({}));
        if (mine !== latest.current) return;
        if (!response.ok) {
          // A busy or failing server (or a rate limit) may answer next time; bad words won't.
          fail(body.error ?? "Something went wrong. Try again.", response.status >= 500 || response.status === 429);
          return;
        }
        // A page moving to `pagePath` has already sent the router there with this tuning; changing
        // the address under the router mid-navigation stops it updating the tab's title.
        if (link && pagePath === undefined) showLink(link, withTuning);
        // This listener's own dislikes and likes reorder it here, in their browser only.
        const yours = tuneToTaste(leaveOutDisliked(body as VibePlaylist, dislikedSongIds()), tasteArtists());
        madeWith.current = withTuning;
        setStatus({ kind: "done", playlist: yours, link });
        track("playlist");
      } catch {
        if (mine !== latest.current) return;
        fail("Couldn't reach Viber. Check your connection and try again.", true);
      }
    },
    [keepsLink, setStatus, setTuning],
  );

  /**
   * `query` is the API's query string, such as "vibe=..."; `label` describes the wait. `pagePath`
   * is the page address that makes this playlist ("/vibe?v=..."), when the page is moving to it.
   */
  const load = useCallback(
    (query: string, label: string, pagePath?: string) => {
      if (pendingTune.current) clearTimeout(pendingTune.current);
      pendingTune.current = null;
      refineTicket.current += 1;
      setRefineNote({ text: "", before: null });
      return fetchPlaylist(query, label, tuning, pagePath);
    },
    [fetchPlaylist, tuning],
  );

  /** The page address that makes a playlist, with the current tuning, for the page's own search to go to. */
  const tunedLink = useCallback((pagePath: string) => linkWithTuning(pagePath, tuning), [tuning]);

  /**
   * "Refine it": applies plain words like "no rap, only 2000s" and makes the same playlist again.
   * Claude reads the words when the server has it (see understandRefine.ts), and the note says so.
   */
  async function refine(text: string) {
    const ticket = ++refineTicket.current;
    const { refinement: understood, byClaude } = await understandRefinement(text);
    if (ticket !== refineTicket.current) return; // A newer search, change or refinement came first.
    const tuning = tuningRef.current;
    const status = statusRef.current;
    const refinement = withinBlockLimit(tuning, understood);
    const reader = byClaude ? " Understood by Claude." : "";
    const missed = refinement.notUnderstood.map((part) => `“${part}”`).join(", ");
    // Artists that didn't fit under the blocking limit, said plainly instead of claimed as applied.
    const tooMany = refinement.tooMany.map((name) => `“${name}”`).join(", ");
    const full = tooMany
      ? ` Can't block ${tooMany}: up to ${MAX_BLOCKED_ARTISTS} artists can be blocked. Unblock one in Tune it first.`
      : "";
    // "80s and 90s": Tune it holds one era, so the later one wins; say which was left out.
    const replaced = refinement.replaced.map((said) => `“${said}”`).join(", ");
    const oneAtATime = replaced
      ? ` Left out ${replaced}: Tune it keeps one era, genre, feeling and popularity at a time.`
      : "";
    if (refinement.understood.length === 0) {
      setRefineNote({
        before: null,
        text: full
          ? `${full.trim()}${missed ? ` Didn't understand ${missed}.` : ""}`
          : missed
            ? `Didn't understand ${missed}. Try things like “no rap”, “only 90s”, “deep cuts”, “calmer”, “clean” or “no Drake”.`
            : "Type how to change it, like “no rap, only 90s”.",
      });
      return;
    }
    cancelPendingTune();
    const nextTuning = applyRefinement(tuning, refinement);
    setTuning(nextTuning);
    // A playlist on screen can be brought back as it is, Trashes and all, without asking again.
    const shown = status.kind === "done" && !status.pending ? status : null;
    setRefineNote({
      text: `Applied: ${refinement.understood.join(", ")}.${oneAtATime}${full}${missed ? ` Didn't understand ${missed}.` : ""}${reader}`,
      before: shown && { tuning: madeWith.current, playlist: shown.playlist, link: shown.link },
    });
    if (lastRequest.current) {
      fetchPlaylist(
        lastRequest.current.query,
        "Refining the playlist…",
        nextTuning,
        undefined,
        refinement.understood.join(", "),
      );
    }
  }

  /** Refine it's Undo: puts back the playlist and settings from before, without a request. */
  function undoRefine(before: BeforeRefine) {
    cancelPendingTune();
    refineTicket.current += 1;
    latest.current += 1; // A remake still on its way is no longer wanted.
    madeWith.current = before.tuning;
    setTuning(before.tuning);
    if (before.link) showLink(before.link, before.tuning);
    setStatus({ kind: "done", playlist: before.playlist, link: before.link });
    setRefineNote({ text: "Brought back the playlist from before.", before: null });
  }

  /**
   * A change in the Tune it panel: remakes the playlist on screen with it, after a short pause, so
   * the change shows right away instead of waiting for the next search.
   */
  function changeTuning(nextTuning: Tuning) {
    refineTicket.current += 1;
    setTuning(nextTuning);
    setRefineNote({ text: "", before: null });
    cancelPendingTune();
    const request = lastRequest.current;
    if (!request) return;
    pendingTune.current = setTimeout(() => {
      pendingTune.current = null;
      fetchPlaylist(
        request.query,
        "Updating the playlist with your Tune it settings…",
        nextTuning,
        undefined,
        describeTuningChange(madeWith.current, nextTuning),
      );
    }, TUNE_PAUSE_MS);
  }

  /**
   * "Try again" after a failed request: asks for the same playlist, with the same settings, or
   * after a failed remake, with the settings it tried.
   */
  function retry() {
    const request = lastRequest.current;
    if (!request) return;
    const remake = failedRemake.current;
    if (status.kind === "done" && status.pendingError && remake) {
      setTuning(remake.tuning);
      fetchPlaylist(request.query, request.label, remake.tuning, undefined, remake.change);
      return;
    }
    fetchPlaylist(request.query, request.label, tuning);
  }

  function showError(message: string) {
    setStatus({ kind: "error", message });
  }

  /** A change made on screen (Trash, Add more…), which keeps the playlist's link and any remake under way. */
  function updatePlaylist(playlist: VibePlaylist) {
    const now = statusRef.current;
    const shown: ShownPlaylist | null = now.kind === "done" ? now : null;
    // A failed remake's message and Try again go: Try again would throw away this change.
    setStatus({ kind: "done", playlist, link: shown?.link, pending: shown?.pending });
  }

  const before = refineNote.before;
  return {
    status,
    load,
    refine,
    refineNote: refineNote.text,
    undoRefine: before ? () => undoRefine(before) : undefined,
    retry,
    showError,
    updatePlaylist,
    tuning,
    tunedLink,
    changeTuning,
    busy: status.kind === "loading",
    updating: status.kind === "done" && Boolean(status.pending),
  };
}

/** usePlaylist for a page whose address makes the playlist: starts with the link's tuning and keeps it there. */
export function useLinkedPlaylist() {
  return usePlaylist(tuningFromLink(useSearchParams()));
}
